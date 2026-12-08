//! Native lobby TCP and mission UDP both use destination port 26210.
//! Paired captures show JOIN flight starts from an ephemeral UDP source port.
//! Runtime socket routes isolate fixed HOST listeners and redirect JOIN peers;
//! TCP still resolves the selected installation's owned listener, without probes.
use crate::games::{GameId, GamePolicy, GameSpec};
use std::{io, net::{Ipv4Addr, SocketAddrV4}, path::{Path, PathBuf}};

pub const PROFILE: &str = "longbow2";
pub const PORT: u16 = 26210;
// Shared JOIN helper number for TCP lobby and UDP flight. Native game
// sockets retain 26210; keep the helper outside that bind range.
pub const LOCAL_BASE_PORT: u16 = 40000;

pub fn tcp_join_listener_port(adapter: Option<&str>, native_port: u16) -> u16 {
    if adapter == Some("LONGBOW2") && native_port == PORT { LOCAL_BASE_PORT } else { native_port }
}
pub const SPEC: GameSpec = GameSpec { id: GameId::Longbow2, profile: PROFILE, policy: GamePolicy::GENERIC };

fn invalid(message: impl Into<String>) -> io::Error { io::Error::other(message.into()) }
fn path_key(path: &Path) -> String {
    path.canonicalize().unwrap_or_else(|_| path.to_path_buf()).to_string_lossy().to_lowercase()
}
pub fn validate_executable(path: &Path) -> io::Result<PathBuf> {
    let name = path.file_name().and_then(|name| name.to_str()).unwrap_or_default();
    if !name.eq_ignore_ascii_case("Longbow2x64.exe") && !name.eq_ignore_ascii_case("LB2.exe") {
        return Err(invalid("Select Longbow2x64.exe (or LB2.EXE) in the installed Longbow 2 directory."));
    }
    if !path.is_file() { return Err(invalid(format!("Longbow 2 executable not found: {}", path.display()))); }
    path.canonicalize()
}
fn installed_image(image: &Path, executable: &Path) -> bool {
    if path_key(image) == path_key(executable) { return true; }
    // A runtime may hand off to the installed original; never accept a process
    // of the same name from a different installation directory.
    image.file_name().and_then(|n| n.to_str()).is_some_and(|n| n.eq_ignore_ascii_case("LB2.exe"))
        && image.parent().zip(executable.parent()).is_some_and(|(a,b)| path_key(a) == path_key(b))
}
#[derive(Clone, Copy, Debug)]
struct Listener { address: SocketAddrV4, pid: u32 }
fn decode_listeners(bytes: &[u8]) -> io::Result<Vec<Listener>> {
    if bytes.len() < 4 { return Err(invalid("Truncated Windows TCP owner table.")); }
    let count = u32::from_ne_bytes(bytes[..4].try_into().unwrap()) as usize;
    if count > (bytes.len()-4)/24 { return Err(invalid("Invalid Windows TCP owner table length.")); }
    let mut result = Vec::new();
    for row in bytes[4..4+count*24].chunks_exact(24) {
        if u32::from_ne_bytes(row[..4].try_into().unwrap()) != 2 { continue; } // LISTEN
        let port = u16::from_be_bytes([row[8], row[9]]);
        if port != PORT { continue; }
        let ip = Ipv4Addr::new(row[4], row[5], row[6], row[7]);
        let pid = u32::from_ne_bytes(row[20..24].try_into().unwrap());
        if pid != 0 { result.push(Listener { address: SocketAddrV4::new(ip, port), pid }); }
    }
    Ok(result)
}
fn choose_listener(rows: &[Listener], mut owns: impl FnMut(u32) -> bool) -> io::Result<SocketAddrV4> {
    let mut addresses = rows.iter().filter(|row| owns(row.pid)).map(|row| {
        let ip = if row.address.ip().is_unspecified() { Ipv4Addr::LOCALHOST } else { *row.address.ip() };
        SocketAddrV4::new(ip, row.address.port())
    }).collect::<Vec<_>>();
    addresses.sort(); addresses.dedup();
    match addresses.as_slice() {
        [address] => Ok(*address),
        [] => Err(invalid("Longbow 2 has no owned TCP 26210 listener yet. Create the TCP/IP HOST game first.")),
        _ => Err(invalid("Several Longbow 2 TCP 26210 listeners are active. Close the duplicate game instances.")),
    }
}

#[cfg(windows)]
mod windows {
    use super::*;
    use std::{ffi::{c_void, OsString}, os::windows::ffi::OsStringExt};
    #[link(name="iphlpapi")]
    extern "system" {
        fn GetExtendedTcpTable(table: *mut c_void, size: *mut u32, order: i32, family: u32, class: u32, reserved: u32) -> u32;
    }
    #[link(name="kernel32")]
    extern "system" {
        fn OpenProcess(access: u32, inherit: i32, pid: u32) -> *mut c_void;
        fn CloseHandle(handle: *mut c_void) -> i32;
        fn QueryFullProcessImageNameW(process: *mut c_void, flags: u32, path: *mut u16, length: *mut u32) -> i32;
        fn K32EnumProcesses(pids: *mut u32, size: u32, needed: *mut u32) -> i32;
    }
    fn image(pid: u32) -> Option<PathBuf> {
        let process = unsafe { OpenProcess(0x1000, 0, pid) };
        if process.is_null() { return None; }
        let mut path = vec![0_u16; 32768]; let mut length = path.len() as u32;
        let ok = unsafe { QueryFullProcessImageNameW(process, 0, path.as_mut_ptr(), &mut length) };
        unsafe { CloseHandle(process); }
        (ok != 0 && length as usize <= path.len()).then(|| PathBuf::from(OsString::from_wide(&path[..length as usize])))
    }
    pub fn running(executable: &Path) -> io::Result<bool> {
        let mut pids = vec![0_u32; 32768]; let mut needed = 0;
        if unsafe { K32EnumProcesses(pids.as_mut_ptr(), (pids.len()*4) as u32, &mut needed) } == 0 {
            return Err(io::Error::last_os_error());
        }
        if needed as usize >= pids.len()*4 { return Err(invalid("Windows process list exceeded its bounded buffer.")); }
        Ok(pids[..needed as usize/4].iter().filter_map(|pid| image(*pid)).any(|path| installed_image(&path, executable)))
    }
    pub fn target(executable: &Path) -> io::Result<SocketAddrV4> {
        let mut size = 0_u32;
        let code = unsafe { GetExtendedTcpTable(std::ptr::null_mut(), &mut size, 0, 2, 3, 0) };
        if code != 122 && code != 0 { return Err(io::Error::from_raw_os_error(code as i32)); }
        for _ in 0..3 {
            if !(4..=2*1024*1024).contains(&size) { return Err(invalid("Windows TCP owner table exceeded its size limit.")); }
            // u32 allocation also satisfies the Windows structure alignment.
            let mut table = vec![0_u32; (size as usize+3)/4];
            let code = unsafe { GetExtendedTcpTable(table.as_mut_ptr().cast(), &mut size, 0, 2, 3, 0) };
            if code == 122 { continue; }
            if code != 0 { return Err(io::Error::from_raw_os_error(code as i32)); }
            if size as usize > table.len()*4 { return Err(invalid("Windows returned an invalid TCP owner table size.")); }
            let bytes = unsafe { std::slice::from_raw_parts(table.as_ptr().cast::<u8>(), size as usize) };
            let rows = decode_listeners(bytes)?;
            return choose_listener(&rows, |pid| image(pid).is_some_and(|path| installed_image(&path, executable)));
        }
        Err(invalid("Windows TCP listeners changed repeatedly; retry after the HOST game is ready."))
    }
}

pub fn ensure_closed(executable: &Path) -> io::Result<()> {
    #[cfg(windows)] if windows::running(executable)? {
        return Err(invalid("Close Longbow 2 before applying its low-ping patch."));
    }
    #[cfg(not(windows))] let _ = executable;
    Ok(())
}
pub fn host_target(executable: &Path, port: u16) -> io::Result<SocketAddrV4> {
    if port != PORT { return Err(invalid("Longbow 2 permits only TCP 26210.")); }
    let executable = validate_executable(executable)?;
    #[cfg(windows)] { windows::target(&executable) }
    #[cfg(not(windows))] { let _ = executable; Err(invalid("Longbow 2 native listener detection requires Windows.")) }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn owned_adapter_listener_is_selected_without_using_another_game_or_helper() {
        let rows = [Listener{address:"127.0.0.1:26210".parse().unwrap(),pid:1}, Listener{address:"192.168.1.9:26210".parse().unwrap(),pid:2}];
        assert_eq!(choose_listener(&rows, |pid| pid == 2).unwrap(), rows[1].address);
        assert!(choose_listener(&rows, |pid| pid == 3).is_err());
    }
    #[test] fn wildcard_is_local_and_ambiguous_owned_addresses_are_rejected() {
        let any = Listener{address:"0.0.0.0:26210".parse().unwrap(),pid:4};
        assert_eq!(choose_listener(&[any], |_| true).unwrap(), "127.0.0.1:26210".parse::<SocketAddrV4>().unwrap());
        let other = Listener{address:"192.168.1.9:26210".parse().unwrap(),pid:4};
        assert!(choose_listener(&[any,other], |_| true).is_err());
    }
    #[test] fn tcp_owner_rows_validate_lengths_state_and_network_byte_order() {
        let mut b=vec![0_u8;28]; b[..4].copy_from_slice(&1_u32.to_ne_bytes()); b[4..8].copy_from_slice(&2_u32.to_ne_bytes());
        b[8..12].copy_from_slice(&[192,168,1,9]); b[12..14].copy_from_slice(&PORT.to_be_bytes()); b[24..28].copy_from_slice(&17_u32.to_ne_bytes());
        let rows=decode_listeners(&b).unwrap(); assert_eq!(rows.len(),1); assert_eq!(rows[0].address,"192.168.1.9:26210".parse::<SocketAddrV4>().unwrap());
        assert!(decode_listeners(&b[..27]).is_err()); b[4..8].copy_from_slice(&5_u32.to_ne_bytes()); assert!(decode_listeners(&b).unwrap().is_empty());
    }
    #[test] fn an_equal_basename_from_another_installation_is_not_owned() {
        assert!(!installed_image(Path::new("/other/LB2.exe"),Path::new("/game/Longbow2x64.exe")));
        assert!(installed_image(Path::new("/game/LB2.exe"),Path::new("/game/Longbow2x64.exe")));
    }
}
