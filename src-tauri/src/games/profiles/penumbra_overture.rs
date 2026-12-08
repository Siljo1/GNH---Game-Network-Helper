//! Penumbra: Overture co-op / multiplayer profile. Gameplay through GNH confirmed by paired 0.7.121 logs and user testing.
use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "penumbra_overture";
pub const PORT: u16 = 7777;
pub const LOCAL_BASE_PORT: u16 = 40000;
pub const SPEC: GameSpec = GameSpec { id: GameId::PenumbraOverture, profile: PROFILE, policy: GamePolicy::GENERIC };

use std::{fs, io::Write, path::Path};

fn configuration(text: &str, host: bool) -> String {
    let newline = if text.contains("\r\n") { "\r\n" } else { "\n" };
    // Keep host/join actions in the mod's menu, with no stale automatic LAN/WAN join.
    let values = [("host", "0".to_string()), ("join", String::new()),
        ("port", if host { PORT } else { LOCAL_BASE_PORT }.to_string()), ("public", "0".to_string())];
    let mut seen = std::collections::HashSet::new(); let mut out = String::new();
    for line in text.split_inclusive('\n') {
        let body = line.trim_end_matches(['\r', '\n']);
        let trimmed = body.trim_start().trim_start_matches('\u{feff}');
        let key = if trimmed.starts_with(['#', ';']) { None } else { trimmed.split_once('=').map(|(key, _)| key.trim()) };
        if let Some((key, value)) = key.and_then(|key| values.iter().find(|(name, _)| key.eq_ignore_ascii_case(name))) {
            if seen.insert(*key) { out.push_str(&format!("{key}={value}{newline}")); }
        } else { out.push_str(line); }
    }
    if !out.is_empty() && !out.ends_with('\n') { out.push_str(newline); }
    for (key, value) in values { if seen.insert(key) { out.push_str(&format!("{key}={value}{newline}")); } }
    out
}

/// The supplied mod reads multiplayer.cfg relative to overture.exe's working directory.
/// No game/mod binary, player identity, password, model or campaign setting is patched.
pub fn prepare(executable: &Path, host: bool, helper_port: u16) -> Result<(), String> {
    if helper_port != LOCAL_BASE_PORT { return Err("Penumbra: restore this profile's helper port 40000 before launching.".into()); }
    let root = executable.parent().ok_or("Penumbra executable has no folder.")?;
    if !root.join("multiplayer").is_dir() {
        return Err("Install the Penumbra: Overture Co-op mod beside overture.exe before launching through GNH.".into());
    }
    let path = root.join("multiplayer.cfg");
    if fs::metadata(&path).is_ok_and(|m| m.len() > 65536) { return Err("Penumbra multiplayer.cfg exceeds 64 KiB.".into()); }
    let original = match fs::read_to_string(&path) {
        Ok(s) => s, Err(e) if e.kind() == std::io::ErrorKind::NotFound => String::new(),
        Err(e) => return Err(format!("Cannot read Penumbra multiplayer.cfg: {e}")),
    };
    let updated = configuration(&original, host);
    if updated == original { return Ok(()); }
    if path.exists() {
        match fs::OpenOptions::new().write(true).create_new(true).open(root.join("multiplayer.cfg.gnh-backup")) {
            Ok(mut backup) => backup.write_all(original.as_bytes()).map_err(|e| e.to_string())?,
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => {}, Err(e) => return Err(e.to_string()),
        }
    }
    let temp = root.join("multiplayer.cfg.gnh-tmp");
    fs::write(&temp, updated).map_err(|e| e.to_string())?;
    fs::rename(temp, path).map_err(|e| format!("Cannot save Penumbra multiplayer.cfg: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn role_setup_keeps_player_gameplay_and_passwords_and_never_joins_the_native_lan() {
        let root = std::env::temp_dir().join(format!("gnh-penumbra-role-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root); fs::create_dir_all(root.join("multiplayer")).unwrap();
        let exe = root.join("overture.exe"); fs::write(&exe, []).unwrap();
        let original = "# Penumbra co-op\r\nplayer_name=Player One\r\ncharacter=fisherman\r\nshared_loot=0\r\nserver_password=keep-host-secret\r\njoin_password=keep-guest-secret\r\nmaster_server=example.invalid:7779\r\nhost=1\r\njoin=192.168.1.9:7777\r\nport=5555\r\nport=5556\r\npublic=1\r\n";
        fs::write(root.join("multiplayer.cfg"), original).unwrap();
        assert!(prepare(&exe, false, 1).is_err());
        assert_eq!(fs::read_to_string(root.join("multiplayer.cfg")).unwrap(), original);
        prepare(&exe, false, LOCAL_BASE_PORT).unwrap();
        let joined = fs::read_to_string(root.join("multiplayer.cfg")).unwrap();
        for kept in ["player_name=Player One", "character=fisherman", "shared_loot=0", "server_password=keep-host-secret", "join_password=keep-guest-secret", "master_server=example.invalid:7779"] {
            assert!(joined.contains(kept));
        }
        assert!(joined.contains("host=0\r\njoin=\r\nport=40000\r\npublic=0\r\n"));
        assert_eq!(joined.matches("\r\nport=").count(), 1);
        assert!(!joined.contains("192.168.1.9"));
        assert_eq!(fs::read_to_string(root.join("multiplayer.cfg.gnh-backup")).unwrap(), original);
        prepare(&exe, false, LOCAL_BASE_PORT).unwrap(); assert_eq!(fs::read_to_string(root.join("multiplayer.cfg")).unwrap(), joined);
        prepare(&exe, true, LOCAL_BASE_PORT).unwrap();
        assert!(fs::read_to_string(root.join("multiplayer.cfg")).unwrap().contains("port=7777\r\n"));
        assert_eq!(fs::read_to_string(root.join("multiplayer.cfg.gnh-backup")).unwrap(), original);
        fs::remove_dir_all(root).unwrap();
    }
}
