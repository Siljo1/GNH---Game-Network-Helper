//! HOST/JOIN validate a user-installed patch; only the explicit UI command edits DLLs.
use std::{fs, path::{Path, PathBuf}};

const MARKER: &str = ".gnh_ggc2_join.launch";

fn contains(bytes: &[u8], needle: &[u8]) -> bool {
    bytes.windows(needle.len()).any(|part| part == needle)
}

fn patched_module(root: &Path) -> Result<Option<PathBuf>, String> {
    let mut pending = vec![root.join("BepInEx/plugins")];
    let env_name: Vec<u8> = "GNH_GGC2_JOIN".encode_utf16().flat_map(u16::to_le_bytes).collect();
    let mut visited = 0;
    while let Some(dir) = pending.pop() {
        if !dir.is_dir() { continue; }
        for item in fs::read_dir(&dir).map_err(|e| e.to_string())? {
            let item = item.map_err(|e| e.to_string())?;
            let kind = item.file_type().map_err(|e| e.to_string())?;
            visited += 1;
            if visited > 1024 { return Err("GGC2 plugins folder has too many entries.".into()); }
            if kind.is_symlink() { continue; }
            if kind.is_dir() { pending.push(item.path()); continue; }
            let path = item.path();
            if !kind.is_file() || !path.extension().is_some_and(|s| s.eq_ignore_ascii_case("dll")) { continue; }
            if item.metadata().map_err(|e| e.to_string())?.len() > 64*1024*1024 { continue; }
            let bytes = fs::read(&path).map_err(|e| e.to_string())?;
            if contains(&bytes, b"GGC2Route06319") && contains(&bytes, &env_name) { return Ok(Some(path)); }
        }
    }
    Ok(None)
}

pub fn prepare_launch(game_executable: &str, role: &str) -> Result<String, String> {
    let game = Path::new(game_executable.trim());
    if !game.is_file() || !game.file_name().is_some_and(|s| s.eq_ignore_ascii_case("ggc2.exe")) {
        return Err("Select the installed ggc2.exe before starting this profile.".into());
    }
    let root = game.parent().ok_or("GGC2 executable has no folder.")?;
    let marker = root.join(MARKER);
    // Clear stale one-launch state before any validation failure or HOST launch.
    match fs::remove_file(&marker) {
        Ok(()) => {}, Err(e) if e.kind() == std::io::ErrorKind::NotFound => {},
        Err(e) => return Err(format!("Cannot clear GGC2 launch state: {e}")),
    }
    if role.eq_ignore_ascii_case("host") {
        return Ok("GGC2 HOST keeps native behavior. No DLL was modified.".into());
    }
    let module = patched_module(root)?.ok_or("GGC2 JOIN needs the launch-aware LAN module patch. Stop this session, close the game, then click Patch LAN module in Game info. Host/Join never patches DLLs automatically.")?;
    fs::write(marker, b"GNH JOIN launch\r\n").map_err(|e| e.to_string())?;
    Ok(format!("GGC2 existing LAN patch validated: {}. JOIN launch routing armed; DLL unchanged.", module.display()))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn unpatched_join_is_rejected_and_roles_never_modify_module_bytes() {
        let root = std::env::temp_dir().join(format!("gnh-ggc2-manual-{}", std::process::id()));
        fs::create_dir_all(root.join("BepInEx/plugins/nested")).unwrap();
        let exe = root.join("ggc2.exe"); fs::write(&exe, []).unwrap();
        let dll = root.join("BepInEx/plugins/nested/LanModule.dll");
        fs::write(&dll, b"original module").unwrap();
        fs::write(root.join(MARKER), b"stale").unwrap();
        assert!(prepare_launch(exe.to_str().unwrap(), "join").unwrap_err().contains("Patch LAN module"));
        assert!(!root.join(MARKER).exists());
        assert_eq!(fs::read(&dll).unwrap(), b"original module");
        let mut bytes = b"MZ...GGC2Route06319...".to_vec();
        bytes.extend("GNH_GGC2_JOIN".encode_utf16().flat_map(u16::to_le_bytes));
        fs::write(&dll, &bytes).unwrap();
        prepare_launch(exe.to_str().unwrap(), "join").unwrap();
        assert!(root.join(MARKER).is_file());
        prepare_launch(exe.to_str().unwrap(), "host").unwrap();
        assert!(!root.join(MARKER).exists());
        assert_eq!(fs::read(&dll).unwrap(), bytes);
        fs::remove_dir_all(root).unwrap();
    }
}
