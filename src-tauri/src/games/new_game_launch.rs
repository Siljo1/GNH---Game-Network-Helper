//! Narrow pre-launch setup for individual game mods and their launchers.
use std::{fs, io::Write, net::Ipv4Addr, path::{Path, PathBuf}};

fn ini_value<'a>(text: &'a str, section: &str, key: &str) -> Option<&'a str> {
    let mut active = false;
    for line in text.lines() {
        let line = line.trim().trim_start_matches('\u{feff}');
        if line.starts_with('[') && line.ends_with(']') { active = line[1..line.len()-1].eq_ignore_ascii_case(section); }
        if active {
            if let Some((name, value)) = line.split_once('=') {
                if name.trim().eq_ignore_ascii_case(key) { return Some(value.trim()); }
            }
        }
    }
    None
}

fn gforce_ini(text: &str, endpoint: &str) -> String {
    let newline = if text.contains("\r\n") { "\r\n" } else { "\n" };
    let mut output = String::new();
    let (mut network, mut found, mut written) = (false, false, false);
    for line in text.split_inclusive('\n') {
        let body = line.trim_end_matches(['\r','\n']);
        let trimmed = body.trim().trim_start_matches('\u{feff}');
        if trimmed.starts_with('[') && trimmed.ends_with(']') {
            if network && !written {
                if !output.ends_with('\n') { output.push_str(newline); }
                output.push_str(&format!("HostIP={endpoint}{newline}")); written = true;
            }
            network = trimmed[1..trimmed.len()-1].eq_ignore_ascii_case("Network"); found |= network;
        }
        if network {
            if let Some((name, value)) = body.split_once('=') {
                if name.trim().eq_ignore_ascii_case("HostIP") {
                    output.push_str(name); output.push('='); output.push_str(endpoint);
                    if let Some(at) = value.find([';', '#']) { output.push(' '); output.push_str(&value[at..]); }
                    output.push_str(&line[body.len()..]); written = true; continue;
                }
            }
        }
        output.push_str(line);
    }
    if !written {
        if !output.is_empty() && !output.ends_with('\n') { output.push_str(newline); }
        if !found { output.push_str(&format!("[Network]{newline}")); }
        output.push_str(&format!("HostIP={endpoint}{newline}"));
    }
    output
}

// Recognize only the exact relay-disable edit made by GNH 0.7.108/109.
// New sessions keep native registration enabled; this helper is used only
// to restore an existing session backup without overwriting later user edits.
fn legacy_crysis_disabled_preset(text: &str) -> String {
    let newline = if text.contains("\r\n") { "\r\n" } else { "\n" };
    let mut output = String::new();
    let mut found = false;
    for line in text.split_inclusive('\n') {
        let body = line.trim_end_matches(['\r','\n']);
        let trimmed = body.trim_start().trim_start_matches('\u{feff}');
        let key = trimmed.split(|c: char| c.is_ascii_whitespace() || c == '=').next().unwrap_or("");
        if key.eq_ignore_ascii_case("coop_relay_enable") {
            output.push_str(&body[..body.len() - trimmed.len()]);
            output.push_str("coop_relay_enable 0");
            if let Some(at) = trimmed.find("//") { output.push(' '); output.push_str(&trimmed[at..]); }
            output.push_str(&line[body.len()..]);
            found = true;
        } else { output.push_str(line); }
    }
    if !found {
        if !output.is_empty() && !output.ends_with('\n') { output.push_str(newline); }
        output.push_str(&format!("coop_relay_enable 0{newline}"));
    }
    output
}

fn restore_crysis_preset(root: &Path) -> Result<bool, String> {
    let preset=root.join("Mods/Coop/Game/coop_settings.cfg");
    let backup=preset.with_file_name("coop_settings.cfg.gnh-session-backup");
    let original=match fs::read_to_string(&backup) {
        Ok(text) => text,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(false),
        Err(error) => return Err(error.to_string()),
    };
    let current=fs::read_to_string(&preset).map_err(|error|error.to_string())?;
    if current != legacy_crysis_disabled_preset(&original) { return Ok(false); }
    fs::write(&preset,original).map_err(|error|error.to_string())?;
    fs::remove_file(backup).map_err(|error|error.to_string())?;
    Ok(true)
}

pub fn cancel_crysis_host(engine: &Path) -> Result<(),String> {
    if super::local_udp_target::host_running(55022) { return Ok(()); }
    let root=engine.parent().and_then(Path::parent).ok_or("Crysis has no game folder")?;
    restore_crysis_preset(root).map(|_|())
}

#[cfg(windows)]
pub fn watch_crysis_preset(app: tauri::AppHandle, engine: &Path, pid: u32) -> Result<(),String> {
    use std::ffi::c_void;
    #[link(name="kernel32")]
    extern "system" {
        fn OpenProcess(access:u32,inherit:i32,pid:u32)->*mut c_void;
        fn WaitForSingleObject(handle:*mut c_void,timeout:u32)->u32;
        fn CloseHandle(handle:*mut c_void)->i32;
    }
    let root=engine.parent().and_then(Path::parent).ok_or("Crysis has no game folder")?.to_path_buf();
    let handle=unsafe { OpenProcess(0x0010_0000,0,pid) };
    if handle.is_null() { return Err(std::io::Error::last_os_error().to_string()); }
    let handle=handle as usize;
    std::thread::spawn(move || {
        let result=unsafe { WaitForSingleObject(handle as *mut c_void,u32::MAX) };
        unsafe { CloseHandle(handle as *mut c_void); }
        if result != 0 || !super::local_udp_target::current_host(55022,pid) { return; }
        match restore_crysis_preset(&root) {
            Ok(true) => crate::emit_bridge_simple(&app,"hook-status","Crysis Co-op: original campaign relay setting restored after the game exited.".into()),
            Ok(false) => {}, // Preserve later user/mod edits.
            Err(error) => crate::emit_bridge_simple(&app,"hook-status",format!("Crysis Co-op preset restore: {error}; the original session backup is beside coop_settings.cfg.")),
        }
    });
    Ok(())
}

pub fn prepare(profile: &str, selected: &Path, host: bool, helper_port: u16) -> Result<PathBuf, String> {
    if !selected.is_file() { return Err(format!("Game executable not found: {}", selected.display())); }
    let directory = selected.parent().ok_or("The game executable has no parent folder.")?;
    match profile {
        "penumbra_overture" => {
            super::profiles::penumbra_overture::prepare(selected, host, helper_port)?;
            Ok(selected.into())
        }
        "delta_force_bhd_coop" => {
            let desired=if host {"Jointops_64Hz.exe"} else {"Jointops.exe"};
            let standard=selected.file_name().is_some_and(|name|name.eq_ignore_ascii_case("Jointops.exe")||name.eq_ignore_ascii_case("Jointops_64Hz.exe"));
            if !standard {return Ok(selected.into());}
            let executable=directory.join(desired);
            if executable.is_file(){Ok(executable)}else{Err(format!("BHD Coop requires {desired} in {} for this role.",directory.display()))}
        }
        "crysis" => {
            let root = if selected.file_name().is_some_and(|name| name.eq_ignore_ascii_case("CrysisCoop.exe")) {
                directory
            } else if selected.file_name().is_some_and(|name| name.eq_ignore_ascii_case("Crysis.exe"))
                && directory.file_name().is_some_and(|name| name.eq_ignore_ascii_case("Bin32")) {
                directory.parent().ok_or("Crysis has no game folder.")?
            } else {
                return Err("Crysis Co-op: select CrysisCoop.exe or the installed Bin32\\Crysis.exe.".into());
            };
            let engine = root.join("Bin32").join("Crysis.exe");
            if !engine.is_file() || !root.join("Mods").join("Coop").is_dir() {
                return Err("Run the Crysis Co-op installer/launcher once first. GNH requires Bin32\\Crysis.exe and Mods\\Coop so it can route the actual game process.".into());
            }
            // Recover the relay-disable preset introduced by GNH 0.7.108/109.
            // The native co-op registration and code stay enabled in the new carrier.
            restore_crysis_preset(root)?;
            Ok(engine)
        }
        "alien_nations" => {
            if selected.file_name().is_some_and(|name| name.eq_ignore_ascii_case("AN.exe")) { return Ok(selected.into()); }
            let mut candidates = Vec::new();
            let ini = directory.join("Launcher.ini");
            if fs::metadata(&ini).is_ok_and(|m| m.len() <= 65536) {
                if let Ok(text) = fs::read_to_string(ini) {
                    if let Some(folder) = ini_value(&text, "Launcher", "GamePath") {
                        candidates.push(PathBuf::from(folder).join("AN.exe"));
                    }
                }
            }
            candidates.extend([directory.join("AN.exe"), directory.join("Game").join("AN.exe")]);
            candidates.into_iter().find(|path| path.is_file()).ok_or_else(||
                "Alien Nations: run the R2P launcher once and select the installed game folder, or select AN.exe directly. GNH needs the real game executable to install its DirectPlay route.".into())
        }
        "gforce" => {
            if !directory.join("coop_dll.dll").is_file() {
                return Err("G-Force requires its co-op mod (coop_dll.dll beside GForce.exe). Open the Co-op mod link in the profile.".into());
            }
            if host { return Ok(selected.into()); }
            if helper_port == 0 { return Err("Invalid G-Force helper port.".into()); }
            let ini = directory.join("GForceCoop.ini");
            if fs::metadata(&ini).is_ok_and(|m| m.len() > 65536) { return Err("GForceCoop.ini exceeds the configuration size limit.".into()); }
            let old = match fs::read_to_string(&ini) {
                Ok(value) => value,
                Err(error) if error.kind() == std::io::ErrorKind::NotFound => String::new(),
                Err(error) => return Err(format!("Could not read GForceCoop.ini: {error}")),
            };
            let updated = gforce_ini(&old, &format!("{}:{helper_port}", Ipv4Addr::LOCALHOST));
            if updated != old {
                if !old.is_empty() {
                    match fs::OpenOptions::new().write(true).create_new(true).open(directory.join("GForceCoop.ini.gnh-backup")) {
                        Ok(mut backup) => backup.write_all(old.as_bytes()).map_err(|error| format!("Could not back up GForceCoop.ini: {error}"))?,
                        Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => {},
                        Err(error) => return Err(format!("Could not back up GForceCoop.ini: {error}")),
                    }
                }
                fs::write(ini, updated).map_err(|error| format!("Could not set G-Force's local GNH address: {error}"))?;
            }
            Ok(selected.into())
        }
        _ => Err("This game does not use captured-game launch preparation.".into()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn ini_preserves_other_sections_encoding_and_unrelated_settings() {
        let old = "\u{feff}[Other]\r\nHostIP=native\r\n[Network]\r\n; local setting\r\n HostIP =192.168.1.9:44139 ; keep note\r\nMode=IP\r\n";
        let expected = "\u{feff}[Other]\r\nHostIP=native\r\n[Network]\r\n; local setting\r\n HostIP =127.0.0.1:40000 ; keep note\r\nMode=IP\r\n";
        assert_eq!(gforce_ini(old,"127.0.0.1:40000"),expected);
        assert_eq!(gforce_ini(expected,"127.0.0.1:40000"),expected);
    }
    #[test] fn missing_network_key_is_added_to_its_own_section() {
        for old in ["", "[Other]\nKey=value\n", "[Network]\nMode=IP\n[Other]\nKey=value\n"] {
            let updated = gforce_ini(old,"127.0.0.1:41000");
            assert_eq!(ini_value(&updated,"Network","HostIP"),Some("127.0.0.1:41000"));
            assert!(updated.contains("Key=value") || !old.contains("Key=value"));
        }
    }
    #[test] fn real_launcher_resolution_and_join_setup_keep_the_users_selected_path() {
        let root = std::env::temp_dir().join(format!("gnh-captured-launch-{}",std::process::id()));
        fs::create_dir_all(root.join("Game")).unwrap();
        let selected=root.join("Alien Nations - Launcher.exe");fs::write(&selected,[]).unwrap();
        let real=root.join("Game/AN.exe");fs::write(&real,[]).unwrap();
        assert_eq!(prepare("alien_nations",&selected,false,40000).unwrap(),real);
        assert!(selected.is_file());
        let gforce=root.join("GForce.exe");fs::write(&gforce,[]).unwrap();
        assert!(prepare("gforce",&gforce,false,40000).is_err());
        fs::write(root.join("coop_dll.dll"),[]).unwrap();
        let ini=root.join("GForceCoop.ini");let original="[Network]\nHostIP=192.168.1.9:44139\n";fs::write(&ini,original).unwrap();
        prepare("gforce",&gforce,true,40000).unwrap();assert_eq!(fs::read_to_string(&ini).unwrap(),original);
        prepare("gforce",&gforce,false,40000).unwrap();
        assert_eq!(ini_value(&fs::read_to_string(&ini).unwrap(),"Network","HostIP"),Some("127.0.0.1:40000"));
        assert_eq!(fs::read_to_string(root.join("GForceCoop.ini.gnh-backup")).unwrap(),original);
        prepare("gforce",&gforce,false,40001).unwrap();
        assert_eq!(fs::read_to_string(root.join("GForceCoop.ini.gnh-backup")).unwrap(),original);
        assert!(prepare("other",&gforce,false,40000).is_err());
        fs::remove_dir_all(root).unwrap();
    }
    #[test] fn crysis_recovers_the_previous_relay_disable_without_disabling_the_new_session() {
        let root=std::env::temp_dir().join(format!("gnh-crysis-launch-{}",std::process::id()));
        fs::create_dir_all(root.join("Bin32")).unwrap();
        let launcher=root.join("CrysisCoop.exe");fs::write(&launcher,[]).unwrap();
        assert!(prepare("crysis",&launcher,false,64288).is_err());
        let engine=root.join("Bin32/Crysis.exe");fs::write(&engine,[]).unwrap();
        fs::create_dir_all(root.join("Mods/Coop/Game")).unwrap();
        let preset=root.join("Mods/Coop/Game/coop_settings.cfg");
        let original="sv_lanonly 1\nsv_maxplayers 4\ncoop_relay_enable 1\n";
        fs::write(&preset,legacy_crysis_disabled_preset(original)).unwrap();
        fs::write(preset.with_file_name("coop_settings.cfg.gnh-session-backup"),original).unwrap();
        assert_eq!(prepare("crysis",&launcher,false,64288).unwrap(),engine);
        assert_eq!(fs::read_to_string(&preset).unwrap(),original);
        assert_eq!(prepare("crysis",&engine,true,64288).unwrap(),engine);
        assert_eq!(fs::read_to_string(&preset).unwrap(),original);
        assert!(!restore_crysis_preset(&root).unwrap());
        fs::write(preset.with_file_name("coop_settings.cfg.gnh-session-backup"),original).unwrap();
        fs::write(&preset,"sv_maxplayers 3\ncoop_relay_enable 0\n").unwrap();
        prepare("crysis",&engine,true,64288).unwrap();
        assert_eq!(fs::read_to_string(&preset).unwrap(),"sv_maxplayers 3\ncoop_relay_enable 0\n");
        assert!(launcher.is_file());fs::remove_dir_all(root).unwrap();
    }

    #[test] fn crysis_campaign_preset_preserves_gameplay_settings_and_duplicate_assignments() {
        let original="\u{feff}// coop_relay_enable 1 is a comment\r\nsv_maxplayers 4\r\n coop_relay_enable = 1 // route setting\r\nCOOP_RELAY_ENABLE 1\r\n";
        let updated=legacy_crysis_disabled_preset(original);
        assert_eq!(updated,"\u{feff}// coop_relay_enable 1 is a comment\r\nsv_maxplayers 4\r\n coop_relay_enable 0 // route setting\r\ncoop_relay_enable 0\r\n");
        assert_eq!(legacy_crysis_disabled_preset(&updated),updated);
        assert_eq!(legacy_crysis_disabled_preset("sv_maxplayers 4"),"sv_maxplayers 4\ncoop_relay_enable 0\n");
    }
    #[test] fn bhd_coop_uses_64hz_host_and_standard_client_without_changing_the_stored_selection() {
        let root=std::env::temp_dir().join(format!("gnh-coop-role-{}",std::process::id()));fs::create_dir_all(&root).unwrap();
        let host=root.join("Jointops_64Hz.exe");let client=root.join("Jointops.exe");
        fs::write(&host,[]).unwrap();assert!(prepare("delta_force_bhd_coop",&host,false,40000).is_err());
        fs::write(&client,[]).unwrap();
        assert_eq!(prepare("delta_force_bhd_coop",&host,true,40000).unwrap(),host);
        assert_eq!(prepare("delta_force_bhd_coop",&host,false,40000).unwrap(),client);
        assert_eq!(prepare("delta_force_bhd_coop",&client,true,40000).unwrap(),host);
        fs::remove_dir_all(root).unwrap();
    }

}
