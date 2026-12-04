//! Settings stay beside the executable. Installed caches/tools remain per-user.

use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

pub const MARKER: &str = "gnh-installed.txt";

pub fn is_installed(app_dir: &Path) -> bool {
    app_dir.join(MARKER).is_file()
}

pub fn user_data_dir() -> Result<PathBuf, String> {
    std::env::var_os("LOCALAPPDATA")
        .filter(|value| !value.is_empty())
        .map(|value| PathBuf::from(value).join("GameNetworkHelper"))
        .ok_or_else(|| "Windows LOCALAPPDATA is unavailable; cannot resolve GNH settings.".into())
}

pub fn data_dir(app_dir: &Path) -> Result<PathBuf, String> {
    if is_installed(app_dir) { user_data_dir() } else { Ok(app_dir.to_path_buf()) }
}

// Fill a missing config or the empty file prepared by the installer. Keep every
// nonempty destination and the original source. Write in place to retain its ACL.
pub fn copy_config_once(source: &Path, target: &Path) -> Result<bool, String> {
    if !needs_initialization(target)? || !source.is_file() { return Ok(false); }
    let bytes = fs::read(source)
        .map_err(|e| format!("Could not read settings {}: {e}", source.display()))?;
    if bytes.is_empty() { return Ok(false); }
    let parent = target.parent().ok_or("Could not resolve settings folder.")?;
    fs::create_dir_all(parent)
        .map_err(|e| format!("Could not create settings folder {}: {e}", parent.display()))?;
    let (mut file, created) = match fs::OpenOptions::new().write(true).create_new(true).open(target) {
        Ok(file) => (file, true),
        Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => {
            let file = fs::OpenOptions::new().write(true).open(target)
                .map_err(|e| format!("Could not initialize settings {}: {e}", target.display()))?;
            if file.metadata().map_err(|e| e.to_string())?.len() != 0 { return Ok(false); }
            (file, false)
        },
        Err(e) => return Err(format!("Could not preserve settings {}: {e}", target.display())),
    };
    if let Err(e) = file.write_all(&bytes).and_then(|_| file.sync_all()) {
        if !created { let _ = file.set_len(0); }
        drop(file);
        if created { let _ = fs::remove_file(target); }
        return Err(format!("Could not preserve settings {}: {e}", target.display()));
    }
    Ok(true)
}

pub fn needs_initialization(path: &Path) -> Result<bool, String> {
    match fs::metadata(path) {
        Ok(meta) if meta.is_file() => Ok(meta.len() == 0),
        Ok(_) => Err(format!("GNH config path is not a regular file: {}", path.display())),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(true),
        Err(e) => Err(format!("Could not inspect GNH config {}: {e}", path.display())),
    }
}

fn config_path_with_legacy(app_dir: &Path, legacy: Option<&Path>) -> Result<PathBuf, String> {
    let path = app_dir.join("config.json");
    if is_installed(app_dir) && needs_initialization(&path)? {
        if let Some(source) = legacy { copy_config_once(source, &path)?; }
    }
    Ok(path)
}

pub fn config_path(app_dir: &Path) -> Result<PathBuf, String> {
    let legacy = user_data_dir().ok().map(|dir| dir.join("config.json"));
    config_path_with_legacy(app_dir, legacy.as_deref())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn settings_survive_migration_and_subsequent_updates() {
        let root = std::env::temp_dir().join(format!("gnh-config-test-{}", std::process::id()));
        fs::create_dir_all(&root).unwrap();
        let source = root.join("portable.json");
        let target = root.join("user/config.json");
        fs::write(&source, br#"{"room":"ABCDEF","logging_enabled":false}"#).unwrap();
        assert!(copy_config_once(&source, &target).unwrap());
        assert_eq!(fs::read(&target).unwrap(), fs::read(&source).unwrap());
        fs::write(&source, b"new portable settings").unwrap();
        assert!(!copy_config_once(&source, &target).unwrap());
        assert!(fs::read_to_string(&target).unwrap().contains("ABCDEF"));
        assert!(source.is_file());
        assert!(!is_installed(&root));
        assert_eq!(data_dir(&root).unwrap(), root);
        fs::write(root.join(MARKER), b"installer").unwrap();
        assert!(is_installed(&root));
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn installed_config_migrates_from_local_app_data_once_into_installer_placeholder() {
        let root = std::env::temp_dir().join(format!("gnh-installed-migration-{}", std::process::id()));
        fs::create_dir_all(root.join("installed")).unwrap();
        let app = root.join("installed");
        fs::write(app.join(MARKER), b"installer").unwrap();
        let source = root.join("old-user-config.json");
        let target = app.join("config.json");
        fs::write(&source, br#"{"logging_enabled":false,"room_code":"ABCDEF","game":"custom"}"#).unwrap();
        fs::write(&target, b"").unwrap();
        assert_eq!(config_path_with_legacy(&app, Some(&source)).unwrap(), target);
        assert_eq!(fs::read(&target).unwrap(), fs::read(&source).unwrap());
        fs::write(&target, br#"{"game":"new settings"}"#).unwrap();
        config_path_with_legacy(&app, Some(&source)).unwrap();
        assert_eq!(fs::read(&target).unwrap(), br#"{"game":"new settings"}"#);
        assert!(source.is_file());
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn fresh_and_portable_configs_resolve_to_exe_folder() {
        let root = std::env::temp_dir().join(format!("gnh-config-location-{}", std::process::id()));
        fs::create_dir_all(&root).unwrap();
        let target = root.join("config.json");
        let legacy = root.join("legacy.json");
        fs::write(&legacy, b"old settings").unwrap();
        assert_eq!(config_path_with_legacy(&root, Some(&legacy)).unwrap(), target);
        assert!(!target.exists()); // Portable builds ignore installed-profile data.
        fs::write(root.join(MARKER), b"installer").unwrap();
        assert_eq!(config_path_with_legacy(&root, None).unwrap(), target);
        assert!(needs_initialization(&target).unwrap());
        fs::write(&target, b"").unwrap();
        assert!(needs_initialization(&target).unwrap());
        fs::write(&target, b"existing installation settings").unwrap();
        config_path_with_legacy(&root, Some(&legacy)).unwrap();
        assert_eq!(fs::read(&target).unwrap(), b"existing installation settings");
        assert!(!needs_initialization(&target).unwrap());
        assert!(needs_initialization(&root).is_err());
        fs::remove_dir_all(root).unwrap();
    }
}
