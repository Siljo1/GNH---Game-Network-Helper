//! Isolated OpenKeeper profile; experimental mixed transport.
use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "openkeeper";
pub const SPEC: GameSpec = GameSpec { id: GameId::OpenKeeper, profile: PROFILE, policy: GamePolicy::GENERIC };

/// Drain both pipes even after the diagnostic limit, so Java can keep writing.
pub fn diagnostics(stream:impl std::io::Read+Send+'static,app:tauri::AppHandle) {
    use std::io::BufRead;
    std::thread::spawn(move || {
        let mut count=0;
        let mut frames=0u8;
        for result in std::io::BufReader::new(stream).split(b'\n') {
            let Ok(bytes)=result else {break};
            if count>=100 {continue}
            let text=String::from_utf8_lossy(&bytes);
            let line=text.trim();
            let lower=line.to_ascii_lowercase();
            if lower.starts_with("* al") && lower.contains("extensions:") {continue}
            if ["password","secret","token","picked up","java_tool_options","authorization"].iter().any(|s|lower.contains(*s)) {continue}
            if lower.contains("exception") || lower.contains("caused by") { frames=18; }
            let frame=frames>0 && lower.starts_with("at ");
            if frame {frames-=1;}
            if frame || ["room is full","severe","exception","error","failed","caused by","disconnect","lobby","bind failed","connection closed"].iter().any(|s|lower.contains(*s)) {
                crate::emit_bridge_simple(&app,"status",format!("OpenKeeper Java: {}",line.chars().take(400).collect::<String>()));
                count+=1;
            }
        }
    });
}

pub fn room_ready(table:&str)->bool {
    let mut owners=std::collections::HashMap::<u32,u8>::new();
    for row in table.lines() {
        let fields:Vec<_>=row.split_whitespace().collect();
        if fields.len()<4 {continue}
        let Ok(pid)=fields.last().unwrap().parse::<u32>() else {continue};
        if pid==0 || pid==std::process::id() {continue}
        let Ok(addr)=fields[1].parse::<std::net::SocketAddr>() else {continue};
        if !addr.ip().is_unspecified() && !addr.ip().is_loopback() {continue}
        let flag=match (fields[0],addr.port()) {
            ("TCP",port @ 7575..=7578) if fields[2].ends_with(":0")=>1u8<<(port-7575),
            ("UDP",7575)=>16,
            _=>continue,
        };
        let mask=owners.entry(pid).or_default();
        *mask|=flag;
        if *mask==31 {return true}
    }
    false
}

#[cfg(test)]
mod tests {
    #[test]
    fn one_server_must_own_all_five_sockets() {
        let rows="TCP 0.0.0.0:7575 0.0.0.0:0 LISTENING 7788123\nTCP 0.0.0.0:7576 0.0.0.0:0 LISTENING 7788123\nTCP 0.0.0.0:7577 0.0.0.0:0 LISTENING 7788123\nTCP 0.0.0.0:7578 0.0.0.0:0 LISTENING 7788123\nUDP 0.0.0.0:7575 *:* 7788123";
        assert!(super::room_ready(rows));
        assert!(super::room_ready(&rows.replace("0.0.0.0","[::]")));
        assert!(!super::room_ready(&rows.replace(":7578",":7577")));
        assert!(!super::room_ready(&rows.replace("*:* 7788123","*:* 88888")));
        assert!(!super::room_ready(&rows.replace("7576","7575")));
    }
}

/// Install only the embedded GNH launcher. Never execute, rewrite or remove the input script.
#[cfg(any(windows, test))]
pub fn select_launcher(path: &std::path::Path, image: &[u8]) -> Result<String, String> {
    use std::{fs, io::Write};
    if !path.is_absolute() || !path.is_file() {
        return Err("Select the installed bin/OpenKeeper.bat first.".into());
    }
    let name = path.file_name().unwrap_or_default();
    let bat = path.with_file_name("OpenKeeper.bat");
    if name.eq_ignore_ascii_case("OpenKeeper-GNH.exe") {
        if !bat.is_file() { return Err("Original OpenKeeper.bat is missing.".into()); }
        return Ok(bat.to_string_lossy().into_owned());
    }
    if !name.eq_ignore_ascii_case("OpenKeeper.bat") {
        return Err("Select OpenKeeper.bat to create the EXE.".into());
    }
    let home = path.parent().and_then(|p| p.parent()).ok_or("Missing OpenKeeper directory.")?;
    if !home.join("lib").join("OpenKeeper.jar").is_file() {
        return Err("Missing lib/OpenKeeper.jar next to the bin folder.".into());
    }
    let script = fs::read_to_string(path).map_err(|e| format!("Cannot read OpenKeeper.bat: {e}"))?;
    let expected = include_str!("../../../openkeeper_classpath.txt").lines()
        .map(|file| format!(r"%APP_HOME%\lib\{file}")).collect::<Vec<_>>().join(";");
    if !script.lines().any(|line| line.trim().strip_prefix("set CLASSPATH=") == Some(expected.as_str()))
        || !script.contains("toniarts.openkeeper.Main") {
        return Err("OpenKeeper.bat uses a different game build. Keep the BAT selected.".into());
    }
    let dest = path.with_file_name("OpenKeeper-GNH.exe");
    match fs::OpenOptions::new().create_new(true).write(true).open(&dest) {
        Ok(mut file) => {
            if let Err(e) = file.write_all(image).and_then(|_| file.sync_all()) {
                drop(file);
                let _ = fs::remove_file(&dest);
                return Err(format!("Could not save OpenKeeper-GNH.exe: {e}"));
            }
        }
        Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => {
            let metadata = fs::symlink_metadata(&dest).map_err(|e| e.to_string())?;
            if !metadata.is_file() || metadata.len() != image.len() as u64
                || fs::read(&dest).map_err(|e| e.to_string())?.as_slice() != image {
                return Err("A different OpenKeeper-GNH.exe already exists. Move it aside first.".into());
            }
        }
        Err(e) => return Err(format!("Cannot create OpenKeeper-GNH.exe: {e}")),
    }
    Ok(dest.to_string_lossy().into_owned())
}

#[test]
fn launcher_selection_preserves_the_script_and_other_files() {
    use std::{fs, path::PathBuf};
    let root = std::env::temp_dir().join(format!("GNH keeper test {}", std::process::id()));
    fs::create_dir(&root).unwrap();
    let bin = root.join("bin");
    fs::create_dir(&bin).unwrap();
    fs::create_dir(root.join("lib")).unwrap();
    fs::write(root.join("lib/OpenKeeper.jar"), b"test").unwrap();
    let bat = bin.join("OpenKeeper.bat");
    let exe = bin.join("OpenKeeper-GNH.exe");
    fs::write(&bat, b"wrong version").unwrap();
    assert!(select_launcher(&bat, b"image").is_err());
    assert!(!exe.exists());
    let libs = include_str!("../../../openkeeper_classpath.txt").lines()
        .map(|file| format!(r"%APP_HOME%\lib\{file}")).collect::<Vec<_>>().join(";");
    let original = format!("set CLASSPATH={libs}\r\ntoniarts.openkeeper.Main\r\n");
    fs::write(&bat, &original).unwrap();
    for _ in 0..2 {
        assert_eq!(PathBuf::from(select_launcher(&bat, b"image").unwrap()), exe);
        assert_eq!(PathBuf::from(select_launcher(&exe, b"image").unwrap()), bat);
    }
    assert!(select_launcher(&bat, b"other").is_err());
    assert_eq!(fs::read(&exe).unwrap().as_slice(), b"image");
    assert_eq!(fs::read_to_string(&bat).unwrap(), original);
    fs::remove_dir_all(&root).unwrap();
}
