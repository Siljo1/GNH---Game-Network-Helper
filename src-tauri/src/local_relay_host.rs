use serde::{Deserialize, Serialize};
use std::{
    fs::File,
    io::{Read, Write},
    net::{Ipv4Addr, SocketAddr, TcpStream},
    path::PathBuf,
    time::Duration,
};

fn installed_folder() -> Option<PathBuf> {
    let executable = std::env::current_exe().ok()?;
    let folder = executable.parent()?.join("relay-host");
    (folder.join("installed.txt").is_file() && folder.join("RelayHost.exe").is_file())
        .then_some(folder)
}

#[tauri::command]
pub fn relay_host_installed() -> bool {
    installed_folder().is_some()
}

#[cfg(windows)]
fn launch_relay_host() -> Result<(), String> {
    use std::{ffi::OsStr, os::windows::ffi::OsStrExt, ptr};

    let folder = installed_folder().ok_or("Relay Host is not installed beside this GNH.")?;
    let exe = folder.join("RelayHost.exe");
    let operation: Vec<u16> = OsStr::new("open").encode_wide().chain(Some(0)).collect();
    let file: Vec<u16> = exe.as_os_str().encode_wide().chain(Some(0)).collect();
    let directory: Vec<u16> = folder.as_os_str().encode_wide().chain(Some(0)).collect();

    // Use the shell so Windows can honor the executable's elevation manifest.
    let result = unsafe {
        crate::ShellExecuteW(
            ptr::null_mut(),
            operation.as_ptr(),
            file.as_ptr(),
            ptr::null(),
            directory.as_ptr(),
            1, // SW_SHOWNORMAL
        )
    } as isize;
    if result <= 32 {
        return Err(format!("Windows could not open Relay Host (code {result}). Approve the administrator prompt to start it."));
    }
    Ok(())
}

#[cfg(not(windows))]
fn launch_relay_host() -> Result<(), String> {
    Err("Relay Host requires Windows.".into())
}

#[tauri::command]
pub async fn open_relay_host() -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(launch_relay_host)
        .await
        .map_err(|error| error.to_string())?
}

#[derive(Deserialize)]
struct StatusAddress {
    manager_port: u16,
}

#[derive(Deserialize, Serialize)]
pub struct LocalStatus {
    service: String,
    online: bool,
    active_rooms: u64,
    mode: String,
}

fn read_local_status() -> Option<LocalStatus> {
    let mut location = String::new();
    File::open(installed_folder()?.join("status.json"))
        .ok()?
        .take(256)
        .read_to_string(&mut location)
        .ok()?;
    let address: StatusAddress = serde_json::from_str(&location).ok()?;
    let endpoint = SocketAddr::from((Ipv4Addr::LOCALHOST, address.manager_port));
    let timeout = Duration::from_millis(1500);
    let mut socket = TcpStream::connect_timeout(&endpoint, timeout).ok()?;
    socket.set_read_timeout(Some(timeout)).ok()?;
    socket.set_write_timeout(Some(timeout)).ok()?;
    socket
        .write_all(b"GET /gnh-local-status HTTP/1.0\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n")
        .ok()?;
    let mut response = String::new();
    socket.take(4096).read_to_string(&mut response).ok()?;
    let (headers, body) = response.split_once("\r\n\r\n")?;
    if headers.split_whitespace().nth(1) != Some("200") {
        return None;
    }
    let status: LocalStatus = serde_json::from_str(body).ok()?;
    (status.service == "gnh-relay-host").then_some(status)
}

#[tauri::command]
pub async fn get_local_relay_host_status() -> Result<Option<LocalStatus>, String> {
    tauri::async_runtime::spawn_blocking(read_local_status)
        .await
        .map_err(|error| error.to_string())
}
