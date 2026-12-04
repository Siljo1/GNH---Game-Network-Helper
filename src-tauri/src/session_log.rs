use std::{
    fs::{File, OpenOptions},
    io::Write,
    path::{Path, PathBuf},
    sync::Mutex,
};

const NAME: &str = "gnh.log";

pub struct SessionLog {
    file: Result<(PathBuf, Mutex<File>), String>,
    enabled: Mutex<bool>,
}

impl SessionLog {
    pub fn start(directory: Result<PathBuf, String>) -> Self {
        let file = directory.and_then(|dir| {
            let path = dir.join(NAME);
            let mut file = open_log(&path)
                .map_err(|error| format!("Could not open {}: {error}", path.display()))?;
            writeln!(file, "GNH {} — new session", env!("CARGO_PKG_VERSION"))
                .map_err(|error| format!("Could not write {}: {error}", path.display()))?;
            Ok((path, Mutex::new(file)))
        });
        Self { file, enabled: Mutex::new(false) }
    }

    fn set_enabled(&self, enabled: bool) -> Result<String, String> {
        *self.enabled.lock().map_err(|error| error.to_string())? = enabled;
        self.file.as_ref().map(|(path, _)| path.display().to_string()).map_err(Clone::clone)
    }

    fn append(&self, entry: &str) -> Result<(), String> {
        let enabled = self.enabled.lock().map_err(|error| error.to_string())?;
        if !*enabled { return Ok(()); }
        let (path, file) = self.file.as_ref().map_err(Clone::clone)?;
        let mut file = file.lock().map_err(|error| error.to_string())?;
        writeln!(file, "{entry}").map_err(|error| format!("Could not write {}: {error}", path.display()))
    }
}

fn open_log(path: &Path) -> std::io::Result<File> {
    let mut options = OpenOptions::new();
    options.read(true).write(true).create(true);
    #[cfg(windows)]
    let file = {
        use std::os::windows::{fs::{MetadataExt, OpenOptionsExt}, io::AsRawHandle};
        use std::ffi::c_void;
        #[link(name = "kernel32")]
        unsafe extern "system" {
            fn GetFileInformationByHandle(file: *mut c_void, info: *mut [u32; 13]) -> i32;
        }
        // Keep the checked handle and prevent simultaneous session writers.
        // Open the final component itself before checking for links.
        let file = options.share_mode(1).custom_flags(0x00200000).open(path)?;
        let mut info = [0_u32; 13];
        if unsafe { GetFileInformationByHandle(file.as_raw_handle(), &mut info) } == 0 {
            return Err(std::io::Error::last_os_error());
        }
        let metadata = file.metadata()?;
        let link_count = info[10]; // BY_HANDLE_FILE_INFORMATION.nNumberOfLinks
        if !metadata.is_file() || metadata.file_attributes() & 0x400 != 0 || link_count != 1 {
            return Err(std::io::Error::new(std::io::ErrorKind::InvalidInput, "Log must be a regular, non-linked file"));
        }
        file
    };
    #[cfg(not(windows))]
    let file = {
        if std::fs::symlink_metadata(path).is_ok_and(|metadata| !metadata.is_file()) {
            return Err(std::io::Error::new(std::io::ErrorKind::InvalidInput, "Log must be a regular file"));
        }
        options.open(path)?
    };
    file.set_len(0)?;
    Ok(file)
}

#[tauri::command]
pub fn set_session_log_enabled(state: tauri::State<'_, SessionLog>, enabled: bool) -> Result<String, String> {
    state.set_enabled(enabled)
}

#[tauri::command]
pub fn append_session_log(state: tauri::State<'_, SessionLog>, entry: String) -> Result<(), String> {
    state.append(&entry)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn session_log_survives_close_and_starts_empty_next_time() {
        let dir = std::env::temp_dir().join(format!("gnh-session-log-{}", std::process::id()));
        std::fs::create_dir(&dir).unwrap();
        let path = dir.join(NAME);
        {
            let log = SessionLog::start(Ok(dir.clone()));
            log.append("disabled entry").unwrap();
            log.set_enabled(true).unwrap();
            log.append("[18:35:29] Terraria TCP 7777").unwrap();
            assert!(std::fs::read_to_string(&path).unwrap().contains("Terraria"));
            log.set_enabled(false).unwrap();
            log.append("disabled again").unwrap();
        }
        let previous = std::fs::read_to_string(&path).unwrap();
        assert!(previous.contains("Terraria TCP 7777"));
        assert!(!previous.contains("disabled"));
        {
            let _log = SessionLog::start(Ok(dir.clone()));
            let current = std::fs::read_to_string(&path).unwrap();
            assert!(current.contains("new session"));
            assert!(!current.contains("Terraria"));
        }
        std::fs::remove_dir_all(dir).unwrap();
    }
}
