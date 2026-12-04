use std::{
    env, fs,
    path::{Path, PathBuf},
};

pub fn exe_dir() -> Result<PathBuf, String> {
    env::current_exe()
        .map_err(|error| format!("Resolve Relay Host executable: {error}"))?
        .parent()
        .map(Path::to_path_buf)
        .ok_or_else(|| "Relay Host executable has no parent folder.".into())
}

pub fn installed() -> bool {
    exe_dir().is_ok_and(|path| path.join("installed.txt").is_file())
}

pub fn data_location() -> Result<PathBuf, String> {
    let directory = exe_dir()?;
    if directory.join("installed.txt").is_file() {
        return Ok(directory.join("data"));
    }
    if cfg!(debug_assertions) {
        if let Some(path) = env::var_os("SILJO_RELAY_ROOT").filter(|path| !path.is_empty()) {
            return Ok(PathBuf::from(path));
        }
    }
    Ok(directory)
}

pub fn data_root() -> Result<PathBuf, String> {
    let root = data_location()?;
    if installed() {
        require_admin()?;
        platform::validate_private_dir(&root)?;
    }
    Ok(root)
}

pub fn prepare_data_root(is_running: impl FnOnce(&Path) -> bool) -> Result<Option<PathBuf>, String> {
    if !installed() {
        return Ok(None);
    }
    require_admin()?;
    let root = data_location()?;
    let _guard = lock_file(&root.with_extension("setup.lock"))?;
    platform::prepare_private_dir(&root, is_running)
}

fn require_admin() -> Result<(), String> {
    if !is_admin() {
        return Err("Open Relay Host as administrator to manage this computer's relay.".into());
    }
    Ok(())
}

pub fn is_admin() -> bool {
    platform::is_admin()
}

pub fn action_lock(root: &Path) -> Result<fs::File, String> {
    lock_file(&root.join("state").join("operation.lock"))
}

fn lock_file(path: &Path) -> Result<fs::File, String> {
    let mut options = fs::OpenOptions::new();
    options.write(true).create(true);
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        options.share_mode(0).custom_flags(0x0020_0000); // FILE_FLAG_OPEN_REPARSE_POINT
    }
    options.open(path).map_err(|error| {
        if error.raw_os_error() == Some(32) {
            "Another Relay Host operation is in progress.".into()
        } else {
            format!("Could not lock the relay data folder: {error}")
        }
    })
}

pub fn matches_process(pid: u32, executable: &Path) -> bool {
    platform::matches_process(pid, executable)
}

#[cfg(windows)]
mod platform {
    use super::*;
    use std::{
        ffi::{c_void, OsStr},
        io,
        os::windows::{
            ffi::OsStrExt,
            fs::{MetadataExt, OpenOptionsExt},
            io::AsRawHandle,
        },
        ptr,
        time::{SystemTime, UNIX_EPOCH},
    };

    // Allow Users to list the root in Explorer. Only Administrators and SYSTEM
    // can write or inherit access to the relay's runtime and configuration.
    const DATA_SECURITY: &str = "O:BAD:P(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)(A;;0x1200a9;;;BU)";
    const OWNER_AND_DACL: u32 = 0x0000_0005;
    const DACL_PROTECTED: u16 = 0x1000;
    const ADMINISTRATORS_SID: i32 = 26;
    const SYSTEM_SID: i32 = 22;
    const FILE_ALL_ACCESS: u32 = 0x001f_01ff;
    const READ_OR_EXECUTE: u32 = 0xa012_00a9;
    const INHERITANCE_FLAGS: u8 = 0x0f;
    const INHERIT_FILES_AND_DIRECTORIES: u8 = 0x03;
    type Handle = *mut c_void;

    #[repr(C)]
    struct SecurityAttributes {
        length: u32,
        descriptor: Handle,
        inherit_handle: i32,
    }

    struct SecurityDescriptor(Handle);

    impl Drop for SecurityDescriptor {
        fn drop(&mut self) {
            unsafe { LocalFree(self.0); }
        }
    }

    #[repr(C)]
    struct AclSizeInformation {
        ace_count: u32,
        bytes_in_use: u32,
        bytes_free: u32,
    }

    #[repr(C)]
    struct AllowAce {
        kind: u8,
        flags: u8,
        size: u16,
        access: u32,
    }

    #[link(name = "shell32")]
    extern "system" {
        fn IsUserAnAdmin() -> i32;
    }
    #[link(name = "advapi32")]
    extern "system" {
        fn ConvertStringSecurityDescriptorToSecurityDescriptorW(text: *const u16, revision: u32, descriptor: *mut Handle, size: *mut u32) -> i32;
        fn GetSecurityInfo(object: Handle, kind: i32, info: u32, owner: *mut Handle, group: *mut Handle, dacl: *mut Handle, sacl: *mut Handle, descriptor: *mut Handle) -> u32;
        fn GetSecurityDescriptorControl(descriptor: Handle, control: *mut u16, revision: *mut u32) -> i32;
        fn GetAclInformation(dacl: Handle, info: *mut c_void, length: u32, class: i32) -> i32;
        fn GetAce(dacl: Handle, index: u32, ace: *mut Handle) -> i32;
        fn IsWellKnownSid(sid: Handle, kind: i32) -> i32;
    }
    #[link(name = "kernel32")]
    extern "system" {
        fn CreateDirectoryW(path: *const u16, attributes: *const SecurityAttributes) -> i32;
        fn LocalFree(handle: Handle) -> Handle;
        fn OpenProcess(access: u32, inherit: i32, pid: u32) -> Handle;
        fn QueryFullProcessImageNameW(process: Handle, flags: u32, name: *mut u16, length: *mut u32) -> i32;
        fn WaitForSingleObject(handle: Handle, milliseconds: u32) -> u32;
        fn CloseHandle(handle: Handle) -> i32;
    }

    fn wide(text: &OsStr) -> Vec<u16> {
        text.encode_wide().chain(Some(0)).collect()
    }

    pub fn is_admin() -> bool {
        unsafe { IsUserAnAdmin() != 0 }
    }

    fn create_private_dir(path: &Path) -> Result<(), String> {
        let name = wide(path.as_os_str());
        let sddl = wide(OsStr::new(DATA_SECURITY));
        let mut descriptor = ptr::null_mut();
        if unsafe { ConvertStringSecurityDescriptorToSecurityDescriptorW(sddl.as_ptr(), 1, &mut descriptor, ptr::null_mut()) } == 0 {
            return Err(format!("Create Relay Host directory permissions: {}", io::Error::last_os_error()));
        }
        let descriptor = SecurityDescriptor(descriptor);
        let attributes = SecurityAttributes {
            length: std::mem::size_of::<SecurityAttributes>() as u32,
            descriptor: descriptor.0,
            inherit_handle: 0,
        };
        if unsafe { CreateDirectoryW(name.as_ptr(), &attributes) } == 0 {
            return Err(format!("Create {}: {}", path.display(), io::Error::last_os_error()));
        }

        let validation = private_dir(path).and_then(|valid| {
            if valid {
                Ok(())
            } else {
                Err(format!("Windows could not apply protected permissions to {}.", path.display()))
            }
        });
        if validation.is_err() {
            let _ = fs::remove_dir(path);
        }
        validation
    }

    fn private_dir(path: &Path) -> Result<bool, String> {
        let directory = fs::OpenOptions::new()
            .access_mode(0x0002_0080) // READ_CONTROL | FILE_READ_ATTRIBUTES
            .custom_flags(0x0220_0000) // BACKUP_SEMANTICS | OPEN_REPARSE_POINT
            .open(path)
            .map_err(|error| format!("Open Relay Host data folder {}: {error}", path.display()))?;
        let metadata = directory.metadata().map_err(|error| error.to_string())?;
        if !metadata.is_dir() || metadata.file_attributes() & 0x400 != 0 {
            return Err(format!("{} must be a regular directory.", path.display()));
        }

        let mut owner = ptr::null_mut();
        let mut dacl = ptr::null_mut();
        let mut descriptor = ptr::null_mut();
        let error = unsafe {
            GetSecurityInfo(
                directory.as_raw_handle(),
                1, // SE_FILE_OBJECT
                OWNER_AND_DACL,
                &mut owner,
                ptr::null_mut(),
                &mut dacl,
                ptr::null_mut(),
                &mut descriptor,
            )
        };
        if error != 0 {
            return Err(format!("Read permissions for {}: {}", path.display(), io::Error::from_raw_os_error(error as i32)));
        }
        let descriptor = SecurityDescriptor(descriptor);
        if owner.is_null() || dacl.is_null() {
            return Ok(false);
        }
        let trusted_owner = unsafe {
            IsWellKnownSid(owner, ADMINISTRATORS_SID) != 0 || IsWellKnownSid(owner, SYSTEM_SID) != 0
        };
        let mut control = 0;
        let mut revision = 0;
        if unsafe { GetSecurityDescriptorControl(descriptor.0, &mut control, &mut revision) } == 0 {
            return Err(format!("Read access rules for {}: {}", path.display(), io::Error::last_os_error()));
        }
        if !trusted_owner || control & DACL_PROTECTED == 0 {
            return Ok(false);
        }
        Ok(only_trusted_writes(dacl))
    }

    fn only_trusted_writes(dacl: Handle) -> bool {
        let mut info = AclSizeInformation { ace_count: 0, bytes_in_use: 0, bytes_free: 0 };
        if unsafe { GetAclInformation(dacl, (&mut info as *mut AclSizeInformation).cast(),
            std::mem::size_of::<AclSizeInformation>() as u32, 2) } == 0 {
            return false;
        }
        let mut admin_full = false;
        let mut system_full = false;
        for index in 0..info.ace_count {
            let mut entry = ptr::null_mut();
            if unsafe { GetAce(dacl, index, &mut entry) } == 0 || entry.is_null() {
                return false;
            }
            // ACCESS_ALLOWED_ACE starts with a four-byte ACE_HEADER.
            let header = unsafe { std::slice::from_raw_parts(entry.cast::<u8>(), 4) };
            if header[0] != 0 || u16::from_le_bytes([header[2], header[3]]) < 16 {
                return false;
            }
            let ace = unsafe { &*entry.cast::<AllowAce>() };
            let sid = unsafe { entry.cast::<u8>().add(std::mem::size_of::<AllowAce>()).cast() };
            let admin = unsafe { IsWellKnownSid(sid, ADMINISTRATORS_SID) } != 0;
            let system = unsafe { IsWellKnownSid(sid, SYSTEM_SID) } != 0;
            let inheritance = ace.flags & INHERITANCE_FLAGS;
            if admin || system {
                let full = ace.access & FILE_ALL_ACCESS == FILE_ALL_ACCESS || ace.access & 0x1000_0000 != 0;
                if full && inheritance == INHERIT_FILES_AND_DIRECTORIES {
                    admin_full |= admin;
                    system_full |= system;
                }
            } else if inheritance != 0 || ace.access & !READ_OR_EXECUTE != 0 {
                return false;
            }
        }
        admin_full && system_full
    }

    pub fn validate_private_dir(path: &Path) -> Result<(), String> {
        if !private_dir(path)? {
            return Err(format!("Windows permissions for {} need repair. Close and reopen Relay Host.", path.display()));
        }
        Ok(())
    }

    pub fn prepare_private_dir(path: &Path, is_running: impl FnOnce(&Path) -> bool) -> Result<Option<PathBuf>, String> {
        match fs::symlink_metadata(path) {
            Err(error) if error.kind() == io::ErrorKind::NotFound => {
                create_private_dir(path)?;
                return Ok(None);
            }
            Err(error) => return Err(format!("Inspect {}: {error}", path.display())),
            Ok(_) => {}
        }
        if private_dir(path)? {
            return Ok(None);
        }
        if is_running(path) {
            return Err("The relay is running. Stop its services before repairing the data folder.".into());
        }

        let parent = path.parent().ok_or("Relay Host data folder has no parent.")?;
        let timestamp = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis();
        let suffix = format!("{timestamp}-{}", std::process::id());
        let stage = parent.join(format!("data-setup-{suffix}"));
        let backup = parent.join(format!("data-backup-{suffix}"));
        // Verify that the volume can store the ACL before moving the old data.
        create_private_dir(&stage)?;
        if let Err(error) = fs::rename(path, &backup) {
            let _ = fs::remove_dir(&stage);
            return Err(format!("Back up {}: {error}", path.display()));
        }
        if let Err(error) = fs::rename(&stage, path) {
            let restored = fs::rename(&backup, path).is_ok();
            let _ = fs::remove_dir(&stage);
            let preserved = if restored { path } else { backup.as_path() };
            return Err(format!("Create the protected data folder: {error}. Existing data is in {}.", preserved.display()));
        }
        // Remove an empty placeholder. A backup with any data stays in place.
        Ok(fs::remove_dir(&backup).err().map(|_| backup))
    }

    pub fn matches_process(pid: u32, executable: &Path) -> bool {
        let handle = unsafe { OpenProcess(0x0010_1000, 0, pid) };
        if handle.is_null() {
            return false;
        }
        let mut path = vec![0u16; 32768];
        let mut len = path.len() as u32;
        let found = unsafe { WaitForSingleObject(handle, 0) == 258
            && QueryFullProcessImageNameW(handle, 0, path.as_mut_ptr(), &mut len) != 0 };
        unsafe { CloseHandle(handle); }
        found && String::from_utf16_lossy(&path[..len as usize])
            .eq_ignore_ascii_case(executable.to_string_lossy().trim_start_matches(r"\\?\"))
    }
}

#[cfg(not(windows))]
mod platform {
    use super::*;
    pub fn validate_private_dir(_: &Path) -> Result<(), String> { Err("Relay Host requires Windows.".into()) }
    pub fn prepare_private_dir(_: &Path, _: impl FnOnce(&Path) -> bool) -> Result<Option<PathBuf>, String> {
        Err("Relay Host requires Windows.".into())
    }
    pub fn is_admin() -> bool { false }
    pub fn matches_process(_: u32, _: &Path) -> bool { false }
}
