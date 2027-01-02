//! TurboRivals is a per-user installation. Never run its launcher or server
//! through the generic elevation retry, and never move the EXE without _internal.
use std::path::{Path, PathBuf};

type Version = [u16; 4];

fn version_label(version: Option<Version>) -> String {
    match version {
        Some([a,b,c,0]) => format!("{a}.{b}.{c}"),
        Some([a,b,c,d]) => format!("{a}.{b}.{c}.{d}"),
        None => "unknown".into(),
    }
}

fn best(selected: &Path, candidates: Vec<PathBuf>, read: impl Fn(&Path) -> Option<Version>)
    -> (PathBuf, Option<Version>) {
    let mut choice = (selected.to_owned(), read(selected));
    for path in candidates {
        let v = read(&path);
        if v > choice.1 {
            choice = (path, v);
        }
    }
    choice
}

#[cfg(windows)]
mod platform {
    use super::*;
    use std::{mem::size_of, os::windows::{ffi::{OsStrExt,OsStringExt},io::{AsRawHandle,FromRawHandle,OwnedHandle}}, ptr::null_mut};
    use windows_sys::{core::w,Win32::{
        Foundation::{HANDLE, HWND},
        Security::{GetTokenInformation, TokenElevation, TOKEN_ELEVATION, TOKEN_QUERY},
        Storage::FileSystem::{GetFileVersionInfoSizeW, GetFileVersionInfoW, VerQueryValueW, VS_FIXEDFILEINFO, VS_FFI_SIGNATURE},
        System::{Registry::*,Threading::*},
        UI::WindowsAndMessaging::{EnumWindows,GetWindowThreadProcessId,IsWindowVisible},
    }};

    fn standard(process: HANDLE, label: &str) -> Result<(),String> {
        unsafe {
            let mut raw = null_mut();
            if OpenProcessToken(process,TOKEN_QUERY,&mut raw)==0 {
                return Err(format!("Cannot verify {label} permissions. Restart it normally."));
            }
            let token = OwnedHandle::from_raw_handle(raw);
            let mut info = TOKEN_ELEVATION::default();
            let mut length = 0;
            if GetTokenInformation(token.as_raw_handle(),TokenElevation,(&mut info as *mut TOKEN_ELEVATION).cast(),
                size_of::<TOKEN_ELEVATION>() as u32,&mut length)==0 {
                return Err(format!("Could not verify {label} elevation."));
            }
            if info.TokenIsElevated != 0 {
                return Err(format!("Close {label} and restart it without Run as administrator. TurboRivals launch stopped."));
            }
        }
        Ok(())
    }

    fn version(path: &Path) -> Option<Version> {
        if !path.is_absolute() || !path.is_file() {return None;}
        let wide:Vec<_> = path.as_os_str().encode_wide().chain([0]).collect();
        unsafe {
            let n = GetFileVersionInfoSizeW(wide.as_ptr(),null_mut());
            if n==0 || n>4*1024*1024 {return None;}
            let mut data = vec![0u32;(n as usize).div_ceil(4)];
            if GetFileVersionInfoW(wide.as_ptr(),0,n,data.as_mut_ptr().cast())==0 {return None;}
            let mut ptr = null_mut();
            let mut len = 0;
            if VerQueryValueW(data.as_ptr().cast(),w!("\\"),&mut ptr,&mut len)==0
                || ptr.is_null() || (len as usize)<size_of::<VS_FIXEDFILEINFO>() {return None;}
            let info = ptr.cast::<VS_FIXEDFILEINFO>().read_unaligned();
            if info.dwSignature!=VS_FFI_SIGNATURE as u32 {return None;}
            let (hi,lo) = (info.dwFileVersionMS,info.dwFileVersionLS);
            Some([(hi>>16) as u16, hi as u16, (lo>>16) as u16,lo as u16])
        }
    }

    fn installs() -> Vec<PathBuf> {
        let mut paths = Vec::new();
        if let Some(local) = std::env::var_os("LOCALAPPDATA") {
            paths.push(PathBuf::from(local).join(r"Programs\TurboRivals\TurboRivals.exe"));
        }
        // Inno Setup records the custom installation directory here.
        let key = w!("Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\{8F3A6C21-4E7B-4D59-9A2C-1B5E0F7D3A88}_is1");
        let mut buf = vec![0u16;32768];
        let mut n = (buf.len()*2) as u32;
        if unsafe {RegGetValueW(HKEY_CURRENT_USER,key,w!("InstallLocation"),RRF_RT_REG_SZ,
            null_mut(),buf.as_mut_ptr().cast(),&mut n)}==0 && n>2 {
            let dir = std::ffi::OsString::from_wide(&buf[..n as usize/2-1]);
            paths.push(PathBuf::from(dir).join("TurboRivals.exe"));
        }
        paths
    }

    // Only GUI windows count. A headless --run-server process can coexist
    // with the launcher, and must never suppress starting the client.
    fn open_window() -> Result<Option<(u32,PathBuf)>,String> {
        unsafe extern "system" fn collect(hwnd: HWND, data: isize) -> i32 {
            if IsWindowVisible(hwnd)!=0 {
                let mut pid=0u32;
                GetWindowThreadProcessId(hwnd,&mut pid);
                (*(data as *mut Vec<u32>)).push(pid);
            }
            1
        }
        let mut visible = Vec::<u32>::new();
        let mut found = None;
        unsafe {
            if EnumWindows(Some(collect),(&mut visible as *mut Vec<u32>) as isize)==0 {
                return Err("Cannot check for an existing TurboRivals window.".into());
            }
            for (pid,(_,name)) in crate::sacred_gold_process_snapshot() {
                if !name.eq_ignore_ascii_case("TurboRivals.exe") || !visible.contains(&pid) {continue;}
                let raw=OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION,0,pid);
                if raw.is_null() {return Err("Close the existing TurboRivals window and try again.".into());}
                let handle=OwnedHandle::from_raw_handle(raw);
                standard(handle.as_raw_handle(),"TurboRivals")?;
                let mut buf = vec![0u16;32768];
                let mut size = buf.len() as u32;
                if QueryFullProcessImageNameW(handle.as_raw_handle(),0,buf.as_mut_ptr(),&mut size)==0 {
                    return Err("Cannot identify the running TurboRivals installation.".into());
                }
                let path=PathBuf::from(std::ffi::OsString::from_wide(&buf[..size as usize]));
                if found.is_some() {return Err("Close duplicate TurboRivals windows and start again.".into());}
                found=Some((pid,path));
            }
        }
        Ok(found)
    }

    pub fn inspect(path:&Path) -> Result<(String,String,String),String> {
        standard(unsafe {GetCurrentProcess()},"GNH")?;
        let mut candidates=installs();
        if let Some((_,running))=open_window()? {candidates.push(running);}
        let (choice,v)=best(path,candidates,version);
        if !choice.is_file() {return Err(format!("Select the installed TurboRivals.exe. Missing {}",path.display()));}
        Ok((choice.to_string_lossy().into_owned(),version_label(version(path)),version_label(v)))
    }

    pub fn launch(path:&Path,args:&[String],server:bool) -> Result<String,String> {
        standard(unsafe {GetCurrentProcess()},"GNH")?;
        let v=version(path);
        let info=format!("TurboRivals {} · {}",version_label(v),path.display());
        if !server {
            if let Some((pid,running))=open_window()? {
                if running.canonicalize().ok().zip(path.canonicalize().ok()).is_some_and(|(a,b)|a==b) {
                    return Ok(format!("{info} · using open window PID {pid}, admin=OFF. No second launch."));
                }
                return Err(format!("Another TurboRivals is open at {}. Close it or select that path.",running.display()));
            }
        }
        let child=std::process::Command::new(path)
            .current_dir(path.parent().ok_or("Select a full TurboRivals path.")?)
            .args(args).spawn().map_err(|e|if e.raw_os_error()==Some(740) {
                "TurboRivals requested elevation. Disable Run as administrator in Compatibility. GNH will not retry with UAC.".to_string()
            } else {format!("{info} failed to start. {e}")})?;
        standard(child.as_raw_handle(),"TurboRivals")?;
        Ok(format!("{info} · PID {} · admin=OFF · {}",child.id(),if server {"server"} else {"launcher"}))
    }
}

#[cfg(windows)]
pub use platform::{inspect,launch};

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn prefer_newer_but_keep_custom_install_on_ties() {
        let original=Path::new("custom");
        let v=|p:&Path| match p.to_str().unwrap() {
            "custom"|"same"=>Some([1,7,0,0]),"new"=>Some([1,8,2,0]),"next"=>Some([1,10,0,0]),_=>None,
        };
        assert_eq!(best(original,vec!["same".into(),"missing".into()],v).0, original);
        assert_eq!(best(original,vec!["new".into()],v).0,Path::new("new"));
        assert_eq!(best(original,vec!["next".into(),"new".into()],v).0,Path::new("next"));
        assert_eq!(version_label(v(original)),"1.7.0");
    }
}
