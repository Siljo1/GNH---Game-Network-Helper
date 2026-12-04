//! Minecraft Java server launch preparation. No shell or batch file is used.
use std::{collections::HashSet, fs, io::Write, path::{Path, PathBuf}, process::Command};

pub const MIN_JAVA: u32 = 25; // The supplied Minecraft 26.3 server's version.json.

pub fn java_major(text: &str) -> Option<u32> {
    for line in text.lines() {
        let line = line.trim();
        if !(line.starts_with("openjdk ") || line.starts_with("java version ") || line.starts_with("java ")) { continue; }
        let version = line.split_whitespace().find(|part| part.trim_matches('"').starts_with(|c: char| c.is_ascii_digit()))?.trim_matches('"');
        let mut parts = version.split(|c: char| !c.is_ascii_digit());
        let first: u32 = parts.next()?.parse().ok()?;
        return if first == 1 { parts.next()?.parse().ok() } else { Some(first) };
    }
    None
}

fn installed_java(jar: &Path) -> Vec<PathBuf> {
    let root = jar.parent().unwrap_or_else(|| Path::new("."));
    let exe = if cfg!(windows) { "java.exe" } else { "java" };
    let mut result = vec![root.join("runtime/bin").join(exe), root.join("java/bin").join(exe), root.join("jre/bin").join(exe)];
    if let Some(home) = std::env::var_os("JAVA_HOME") { result.push(PathBuf::from(home).join("bin").join(exe)); }
    if let Some(programs) = std::env::var_os("ProgramFiles") {
        for vendor in ["Java", "Eclipse Adoptium", "Microsoft", "BellSoft", "Zulu"] {
            if let Ok(entries) = fs::read_dir(PathBuf::from(&programs).join(vendor)) {
                let mut dirs: Vec<_> = entries.filter_map(Result::ok).map(|entry| entry.path()).filter(|p| p.is_dir()).collect();
                dirs.sort(); dirs.reverse();
                result.extend(dirs.into_iter().take(24).map(|p| p.join("bin").join(exe)));
            }
        }
    }
    result.push(PathBuf::from(exe));
    let mut seen = HashSet::new();
    result.retain(|p| seen.insert(p.to_string_lossy().to_lowercase())); result
}

pub fn find_java(jar: &Path) -> Result<(PathBuf, u32), String> {
    let mut old = None;
    for executable in installed_java(jar) {
        if executable.is_absolute() && !executable.is_file() { continue; }
        let mut command = Command::new(&executable); command.arg("-version");
        #[cfg(windows)] { use std::os::windows::process::CommandExt; command.creation_flags(0x0800_0000); }
        let Ok(output) = command.output() else { continue };
        if !output.status.success() { continue; }
        let text = format!("{}\n{}", String::from_utf8_lossy(&output.stderr), String::from_utf8_lossy(&output.stdout));
        if let Some(version) = java_major(&text) {
            if version >= MIN_JAVA { return Ok((executable, version)); }
            old = Some(old.unwrap_or(0).max(version));
        }
    }
    Err(format!("Minecraft Java: the supplied 26.3 server requires Java {MIN_JAVA} or newer. {}Install a matching 64-bit Java runtime, set JAVA_HOME, or place it in the Minecraft folder at runtime\\bin\\java.exe. Select server.jar; the old server.bat points to Java 24.", old.map(|v| format!("Found Java {v}. ")).unwrap_or_default()))
}

fn property<'a>(line: &'a str, key: &str) -> Option<&'a str> {
    let line = line.trim().trim_start_matches('\u{feff}');
    if line.starts_with(['#', '!']) { return None; }
    let end = line.find(|c: char| c == '=' || c == ':' || c.is_ascii_whitespace()).unwrap_or(line.len());
    if &line[..end] != key { return None; }
    Some(line[end..].trim_start().trim_start_matches(['=', ':']).trim())
}

fn loopback_properties(text: &str) -> String {
    let newline = if text.contains("\r\n") { "\r\n" } else { "\n" };
    let mut output = String::new(); let (mut ip, mut port) = (false, false);
    for line in text.split_inclusive('\n') {
        if property(line, "server-ip").is_some() { output.push_str("server-ip=127.0.0.1"); output.push_str(newline); ip = true; }
        else if property(line, "server-port").is_some() { output.push_str("server-port=25565"); output.push_str(newline); port = true; }
        else { output.push_str(line); }
    }
    if (!ip || !port) && !output.is_empty() && !output.ends_with('\n') { output.push_str(newline); }
    if !ip { output.push_str("server-ip=127.0.0.1"); output.push_str(newline); }
    if !port { output.push_str("server-port=25565"); output.push_str(newline); }
    output
}

pub fn prepare_settings(jar: &Path) -> Result<(), String> {
    if !jar.is_file() || !jar.extension().is_some_and(|ext| ext.eq_ignore_ascii_case("jar")) { return Err("Minecraft Java: select the installed server.jar, not server.bat or the game launcher.".into()); }
    let root = jar.parent().ok_or("Minecraft server has no folder.")?;
    let eula = root.join("eula.txt");
    if !eula.exists() {
        fs::write(&eula, "# Read https://aka.ms/MinecraftEULA before accepting.\neula=false\n").map_err(|e| e.to_string())?;
    }
    let eula_text = fs::read_to_string(&eula).map_err(|e| e.to_string())?;
    if !eula_text.lines().any(|line| property(line, "eula") == Some("true")) {
        return Err(format!("Minecraft server: read the Minecraft EULA and accept it yourself in {} (eula=true), then click Host again.", eula.display()));
    }
    let path = root.join("server.properties");
    if fs::metadata(&path).is_ok_and(|m| m.len() > 1024 * 1024) { return Err("Minecraft server.properties is too large.".into()); }
    let original = match fs::read_to_string(&path) { Ok(s) => s, Err(e) if e.kind() == std::io::ErrorKind::NotFound => String::new(), Err(e) => return Err(e.to_string()) };
    let updated = loopback_properties(&original);
    if updated != original {
        if path.exists() {
            let backup = root.join("server.properties.gnh-backup");
            match fs::OpenOptions::new().write(true).create_new(true).open(&backup) {
                Ok(mut file) => file.write_all(original.as_bytes()).map_err(|e| e.to_string())?,
                Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => {},
                Err(e) => return Err(e.to_string()),
            }
        }
        fs::write(path, updated).map_err(|e| e.to_string())?;
    }
    Ok(())
}

pub fn arguments(jar: &Path, supplied: &[String]) -> Result<Vec<String>, String> {
    let mut jvm = Vec::new(); let mut game = Vec::new();
    for arg in supplied {
        if arg.contains(['\0', '\r', '\n']) { return Err("Invalid Minecraft launch argument.".into()); }
        if arg.starts_with("-X") || arg.starts_with("-D") { jvm.push(arg.clone()); }
        else if arg == "-jar" { return Err("GNH supplies -jar and the selected Minecraft server.jar automatically.".into()); }
        else if arg == "--port" || arg.starts_with("--port=") || arg == "-p" { return Err("The Minecraft profile manages TCP 25565; keep the port in the profile instead of launch arguments.".into()); }
        else { game.push(arg.clone()); }
    }
    jvm.extend(["-jar".into(), jar.to_string_lossy().into_owned()]); jvm.extend(game); Ok(jvm)
}

#[cfg(test)] mod tests {
    use super::*;
    #[test] fn detects_java_versions_and_puts_memory_before_the_jar() {
        assert_eq!(java_major("openjdk version \"25.0.1\" 2025-10-21\nOpenJDK Runtime"), Some(25));
        assert_eq!(java_major("java version \"1.8.0_444\""), Some(8));
        assert_eq!(java_major("openjdk 24 2025-03-18"), Some(24));
        assert_eq!(java_major("not a Java runtime"), None);
        let a = arguments(Path::new("Minecraft/server.jar"), &["nogui".into(), "-Xmx1024M".into(), "-Xms512M".into()]).unwrap();
        assert_eq!(a, ["-Xmx1024M", "-Xms512M", "-jar", "Minecraft/server.jar", "nogui"]);
        assert!(arguments(Path::new("server.jar"), &["--port".into(), "1234".into()]).is_err());
    }
    #[test] fn keeps_world_auth_and_backup_and_requires_explicit_eula_acceptance() {
        let root = std::env::temp_dir().join(format!("gnh-minecraft-{}", std::process::id())); fs::create_dir_all(&root).unwrap();
        let jar = root.join("server.jar"); fs::write(&jar, []).unwrap();
        let original = "# private settings\r\nserver-ip=192.168.1.9\r\nserver-port=25565\r\nonline-mode=true\r\nlevel-name=myworld\r\nmotd=Siljo Network\r\n";
        fs::write(root.join("server.properties"), original).unwrap();
        assert!(prepare_settings(&jar).is_err()); assert!(fs::read_to_string(root.join("eula.txt")).unwrap().contains("eula=false"));
        assert_eq!(fs::read_to_string(root.join("server.properties")).unwrap(), original);
        fs::write(root.join("eula.txt"), "eula=true\n").unwrap(); prepare_settings(&jar).unwrap();
        assert_eq!(fs::read_to_string(root.join("server.properties")).unwrap(), original.replace("192.168.1.9", "127.0.0.1"));
        assert_eq!(fs::read_to_string(root.join("server.properties.gnh-backup")).unwrap(), original);
        prepare_settings(&jar).unwrap(); assert_eq!(fs::read_to_string(root.join("server.properties.gnh-backup")).unwrap(), original);
        fs::remove_dir_all(root).unwrap();
    }
}
