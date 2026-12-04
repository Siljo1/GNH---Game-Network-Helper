use std::{
    collections::{HashMap, HashSet},
    net::{Ipv4Addr, SocketAddrV4},
    path::Path,
};

fn listener_owners(snapshot: &str, protocol: &str, ports: &[u16], target: Ipv4Addr) -> HashSet<u32> {
    let mut owners = HashMap::<(&str, u16), Option<u32>>::new();
    for line in snapshot.lines() {
        let mut fields = line.split_whitespace();
        let transport = match fields.next() {
            Some("TCP") if protocol != "udp" => "TCP",
            Some("UDP") if protocol != "tcp" => "UDP",
            _ => continue,
        };
        let Some(local) = fields.next().and_then(|field| field.parse::<SocketAddrV4>().ok()) else { continue };
        let Some(remote) = fields.next() else { continue };
        if !ports.contains(&local.port()) || (!local.ip().is_unspecified() && *local.ip() != target) {
            continue;
        }
        // A TCP listener has no remote peer. This also works with localized
        // netstat state labels.
        if transport == "TCP" && remote != "0.0.0.0:0" { continue; }
        let Some(pid) = fields.last().or_else(|| (transport == "UDP").then_some(remote))
            .and_then(|value| value.parse::<u32>().ok()).filter(|pid| *pid != 0) else { continue };
        owners.entry((transport, local.port()))
            .and_modify(|owner| {
                if *owner != Some(pid) { *owner = None; }
            })
            .or_insert(Some(pid));
    }
    owners.into_values().flatten().collect()
}

fn path_key(path: &Path) -> String {
    path.canonicalize().unwrap_or_else(|_| path.to_path_buf()).to_string_lossy().to_lowercase()
}

fn matches_server(image: &Path, server: Option<&str>, game: Option<&str>, known_images: &[String]) -> bool {
    let name = image.file_name().and_then(|name| name.to_str()).unwrap_or("");
    let known_server = known_images.iter().any(|expected| name.eq_ignore_ascii_case(expected));
    let installed_image = path_key(image);
    if game == Some(installed_image.as_str()) { return false; }
    known_server || server == Some(installed_image.as_str())
}

#[cfg(windows)]
mod windows {
    use super::*;
    use std::{
        ffi::c_void,
        os::windows::{ffi::OsStringExt, process::CommandExt},
        path::PathBuf,
        process::Command,
    };

    #[link(name = "kernel32")]
    extern "system" {
        fn QueryFullProcessImageNameW(process: *mut c_void, flags: u32, path: *mut u16, length: *mut u32) -> i32;
    }

    fn process_image(pid: u32) -> Option<PathBuf> {
        const PROCESS_QUERY_LIMITED_INFORMATION: u32 = 0x1000;
        let process = unsafe { crate::OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid) };
        if process.is_null() { return None; }
        let mut path = vec![0_u16; 32768];
        let mut length = path.len() as u32;
        let success = unsafe { QueryFullProcessImageNameW(process, 0, path.as_mut_ptr(), &mut length) };
        unsafe { crate::CloseHandle(process) };
        (success != 0).then(|| PathBuf::from(std::ffi::OsString::from_wide(&path[..length as usize])))
    }

    pub(crate) fn listening(
        game_path: &str, server_path: &str, known_images: &[String], protocol: &str, ports: &[u16], target: Ipv4Addr,
    ) -> Result<bool, String> {
        let game = (!game_path.is_empty()).then(|| path_key(Path::new(game_path)));
        let server_path = Path::new(server_path);
        let server = server_path.extension().and_then(|ext| ext.to_str())
            .filter(|ext| ext.eq_ignore_ascii_case("exe"))
            .map(|_| path_key(server_path))
            .filter(|path| Some(path) != game.as_ref());
        if server.is_none() && known_images.is_empty() { return Ok(false); }
        let system = std::env::var_os("SystemRoot").ok_or("Windows SystemRoot is unavailable.")?;
        let output = Command::new(PathBuf::from(system).join("System32").join("netstat.exe"))
            .args(["-ano"]).creation_flags(0x0800_0000).output()
            .map_err(|error| format!("Could not read local Windows socket owners: {error}"))?;
        if !output.status.success() { return Err(format!("Windows netstat exited with {}.", output.status)); }
        let snapshot = String::from_utf8_lossy(&output.stdout);
        let found = listener_owners(&snapshot, protocol, ports, target).into_iter()
            .filter_map(process_image)
            .any(|image| matches_server(&image, server.as_deref(), game.as_deref(), known_images));
        Ok(found)
    }
}

#[cfg(windows)]
pub(crate) use windows::listening;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detection_uses_the_local_listener_owner_for_the_game_protocol_and_port() {
        let snapshot = "
  TCP    0.0.0.0:7777     0.0.0.0:0        ABHÖREN     42
  TCP    127.0.0.1:7777   127.0.0.1:51213  VERBUNDEN   99
  TCP    192.168.0.3:7777 0.0.0.0:0        ABHÖREN     55
  TCP    0.0.0.0:9876     0.0.0.0:0        ABHÖREN     56
  UDP    127.0.0.1:7777   *:*                         57
  UDP    0.0.0.0:26901    *:*                         60
  UDP    127.0.0.1:26901  *:*                         61
  UDP    127.0.0.1:25565                              62
";
        assert_eq!(listener_owners(snapshot, "tcp", &[7777], Ipv4Addr::LOCALHOST), HashSet::from([42]));
        assert_eq!(listener_owners(snapshot, "udp", &[7777], Ipv4Addr::LOCALHOST), HashSet::from([57]));
        assert!(listener_owners(snapshot, "udp", &[26901], Ipv4Addr::LOCALHOST).is_empty());
        assert_eq!(listener_owners(snapshot, "udp", &[25565], Ipv4Addr::LOCALHOST), HashSet::from([62]));
    }

    #[test]
    fn distinct_configured_or_known_server_images_can_be_detected() {
        let game = path_key(Path::new("games/Terraria.exe"));
        let configured = path_key(Path::new("games/custom-server.exe"));
        let known = vec!["TerrariaServer.exe".to_string()];
        let matches = |path: &str| matches_server(Path::new(path), Some(&configured), Some(&game), &known);
        assert!(matches("games/terrariaserver.exe"));
        assert!(matches("games/custom-server.exe"));
        assert!(!matches("other/custom-server.exe"));
        assert!(!matches("games/Terraria.exe"));
        assert!(!matches_server(Path::new("games/Terraria.exe"), Some(&game), Some(&game), &[]));
    }
}
