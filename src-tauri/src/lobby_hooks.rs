//! Scoped Winsock routing for captured Windows LAN profiles.
//! Game data stays byte-identical. No input hooks, DLL files or firewall edits.
use super::*;
#[cfg(windows)]
use crate::lobby_route::{Api, Stub};
#[cfg(windows)]
use crate::games::profiles::worms_world_party_remastered as worms;

#[cfg(windows)]
fn slot_list(imports: NfsMwWinsockImports, base: usize) -> Vec<(Api, usize)> {
    [(Api::Connect, imports.connect), (Api::WsaConnect, imports.wsa_connect),
        (Api::SendTo, imports.sendto), (Api::WsaSendTo, imports.wsa_send_to)]
        .into_iter().filter_map(|(api,rva)| rva.and_then(|rva| base.checked_add(rva as usize).map(|slot|(api,slot)))).collect()
}

#[cfg(windows)]
unsafe fn allocate(process: *mut c_void, bytes: &[u8], native64: bool) -> Result<usize, String> {
    let memory=VirtualAllocEx(process,std::ptr::null_mut(),4096,MEM_COMMIT_FLAG|MEM_RESERVE_FLAG,PAGE_EXECUTE_READWRITE_FLAG);
    if memory.is_null() { return Err(format!("Could not allocate lobby route memory: {}",std::io::Error::last_os_error())); }
    let address=memory as usize;
    if !native64 && address.checked_add(4096).filter(|end| *end <= u32::MAX as usize).is_none() {
        VirtualFreeEx(process,memory,0,MEM_RELEASE_FLAG);
        return Err("Lobby x86 route allocation is outside 32-bit address space.".into());
    }
    if let Err(error)=nfs_mw_write_remote_bytes(process,address,bytes,"GNH lobby route") {
        VirtualFreeEx(process,memory,0,MEM_RELEASE_FLAG); return Err(error);
    }
    FlushInstructionCache(process,memory,bytes.len());
    Ok(address)
}

#[cfg(windows)]
fn watch(app: AppHandle, mut child: std::process::Child, native64: bool, native_port: u16, selected_port: u16, helper_port: u16, profile: String) {
    std::thread::spawn(move || unsafe {
        let pid=child.id();
        let process=OpenProcess(PROCESS_QUERY_INFORMATION_FLAG|PROCESS_VM_OPERATION_FLAG|PROCESS_VM_READ_FLAG|PROCESS_VM_WRITE_FLAG,0,pid);
        if process.is_null() {
            let _=child.kill(); let _=child.wait();
            emit_bridge_simple(&app,"error",format!("GNH LOBBY ROUTE [{profile}]: could not open game PID {pid}; game was closed before an unhooked connection could be used: {}",std::io::Error::last_os_error()));
            return;
        }
        let mut context=[0_u8;24]; context[..2].copy_from_slice(&2_u16.to_le_bytes());
        context[2..4].copy_from_slice(&helper_port.to_be_bytes()); context[4..8].copy_from_slice(&Ipv4Addr::LOCALHOST.octets());
        let context=match allocate(process,&context,native64) {
            Ok(context)=>context,
            Err(error)=>{ let _=child.kill(); let _=child.wait(); CloseHandle(process); emit_bridge_simple(&app,"error",error); return; }
        };
        let mut modules_seen=HashSet::new(); let mut slots=Vec::new();
        let mut prepared: HashMap<usize,usize>=HashMap::new(); let mut installed=HashSet::new(); let mut errors=HashSet::new();
        let mut error_function=None; let mut last_counts=[0_u32;2]; let mut last_report=Instant::now()-Duration::from_secs(30);
        let started=Instant::now(); let mut waiting_reported=false;
        while interstate76_process_is_running(process) {
            let modules=if native64 { nfs_rivals_list_native_module_files(process,pid) } else { nfs_mw_list_wow64_module_files(process) };
            if let Ok(modules)=modules {
                if error_function.is_none() {
                    error_function=if native64 {
                        nfs_rivals_remote_native_export64(&modules,"ws2_32.dll","WSASetLastError").ok()
                    } else { nfs_mw_remote_winsock_export(process,"WSASetLastError").ok().map(|address|address as usize) };
                }
                for (name,(base,path)) in modules {
                    if matches!(name.as_str(),"ws2_32.dll"|"wsock32.dll") || modules_seen.contains(&(base,path.clone())) { continue; }
                    let imports=if native64 { nfs_rivals_winsock_iat_rvas64(&path) } else { nfs_mw_winsock_iat_rvas(&path) };
                    if let Ok(imports)=imports {
                        for (api,slot) in slot_list(imports,base) { slots.push((name.clone(),api,slot)); }
                        modules_seen.insert((base,path));
                    }
                }
            }
            if let Some(set_last_error)=error_function {
                for (name,api,slot) in &slots {
                    if installed.contains(slot) { continue; }
                    let result=(||->Result<(),String>{
                        let remote=if let Some(remote)=prepared.get(slot) { *remote } else {
                            let original=if native64 { nfs_rivals_wait_resolved_iat_pointer64(process,*slot,name)? }
                                else { nfs_mw_wait_resolved_iat_pointer(process,*slot,name)? as usize };
                            let spec=Stub { original,proxy:context,counters:context+16,set_last_error,native_port,selected_port,loopback_passthrough:false };
                            let code=if native64 { crate::lobby_route::build64(*api,&spec) } else { crate::lobby_route::build32(*api,&spec)? };
                            let remote=allocate(process,&code,native64)?;
                            // Retain initialized memory across a failed/partial IAT write.
                            // Never free code after a slot may already point at it.
                            prepared.insert(*slot,remote); remote
                        };
                        if native64 { nfs_rivals_patch_iat_pointer64(process,*slot,remote,name)?; }
                        else { nfs_mw_patch_iat_pointer(process,*slot,remote as u32,name)?; }
                        installed.insert(*slot);
                        emit_bridge_simple(&app,"hook-status",format!(
                            "GNH LOBBY ROUTE [{profile} LAN PID {pid}]: {name}!{api:?} installed ({}-bit); native UDP {native_port}/{selected_port}, LAN broadcast/multicast and selected server destinations use helper 127.0.0.1:{helper_port}. Game-port IPv6 is blocked inside this game process so the IPv4 lobby path is used.", if native64 {64}else{32}));
                        Ok(())
                    })();
                    if let Err(error)=result { if errors.insert((*slot,error.clone())) { emit_bridge_simple(&app,"hook-status",format!("GNH LOBBY ROUTE [{profile}]: waiting for {name}!{api:?}: {error}")); } }
                }
            }
            let mut counts=[0_u32;2]; let mut read=0_usize;
            if ReadProcessMemory(process,(context+16) as *const c_void,counts.as_mut_ptr() as *mut c_void,8,&mut read)!=0 && read==8
                && counts!=last_counts && (last_counts==[0,0] || last_report.elapsed()>=Duration::from_secs(30)) {
                emit_bridge_simple(&app,"hook-status",format!("GNH LOBBY ROUTE [{profile} LAN]: IPv4 calls redirected={}, native game-port IPv6 calls blocked={}. UDP FLOW counters separately report payloads crossing GNH in both directions.",counts[0],counts[1]));
                last_counts=counts; last_report=Instant::now();
            }
            if installed.is_empty() && !waiting_reported && started.elapsed()>=Duration::from_secs(15) {
                waiting_reported=true;
                emit_bridge_simple(&app,"hook-status",format!("GNH LOBBY ROUTE [{profile}]: no Winsock imports have been hooked yet; lobby routing is not confirmed. Watcher remains active for late-loaded networking modules."));
            }
            std::thread::sleep(Duration::from_millis(100));
        }
        let _=child.try_wait(); CloseHandle(process);
    });
}

#[tauri::command]
pub fn launch_worms_remastered(app: AppHandle, path: String, args: Vec<String>, host: bool) -> Result<String, String> {
    #[cfg(not(windows))]
    {
        let _ = (app, path, args, host);
        Err("Worms Remastered LAN routing requires Windows.".into())
    }
    #[cfg(windows)]
    {
        let path = PathBuf::from(path.trim());
        if !path.file_name().is_some_and(|name| name.eq_ignore_ascii_case("w2.exe")) {
            return Err("Select Worms World Party Remastered's w2.exe.".into());
        }
        let imports = nfs_mw_winsock_iat_rvas(&path)?;
        let (discovery_target, discovery_port) = if host {
            (Ipv4Addr::LOCALHOST, worms::CAPTURE_PORT)
        } else {
            (worms::VIRTUAL_HOST, worms::DISCOVERY_PORT)
        };
        let mut routes = vec![
            (Api::Bind, imports.bind, worms::DISCOVERY_PORT, Ipv4Addr::LOCALHOST, worms::DISCOVERY_PORT),
            (Api::SendTo, imports.sendto, worms::DISCOVERY_PORT, discovery_target, discovery_port),
            (Api::WsaSendTo, imports.wsa_send_to, worms::DISCOVERY_PORT, discovery_target, discovery_port),
        ];
        if !host {
            routes.extend([
                (Api::Connect, imports.connect, worms::GAME_PORT, worms::VIRTUAL_HOST, worms::GAME_PORT),
                (Api::WsaConnect, imports.wsa_connect, worms::GAME_PORT, worms::VIRTUAL_HOST, worms::GAME_PORT),
            ]);
        }
        if imports.bind.is_none()
            || (imports.sendto.is_none() && imports.wsa_send_to.is_none())
            || (!host && imports.connect.is_none() && imports.wsa_connect.is_none())
        {
            return Err("This w2.exe does not have the expected Remastered LAN socket imports.".into());
        }
        let mut command = Command::new(&path);
        command.args(&args);
        if let Some(parent) = path.parent() { command.current_dir(parent); }
        let started = game_elevation::start_game(
            &app, &mut command, &path.to_string_lossy(), "Worms World Party Remastered",
            &args, game_elevation::Route::Worms { host },
        ).map_err(|error| format!("Could not launch {}: {error}", path.display()))?;
        let game_elevation::Started::Native(mut child) = started else {
            return Ok("Worms World Party Remastered launch handed to the elevated game launcher for its LAN routes.".into());
        };
        let pid = child.id();
        std::thread::spawn(move || unsafe {
            let result = install_worms_routes(pid, &path, routes);
            match result {
                Ok(()) => emit_bridge_simple(&app, "hook-status", format!("WORMS REMASTERED {}: local discovery and game routes installed on PID {pid}. Open Local Network in Worms.", if host { "HOST" } else { "JOIN" })),
                Err(error) => {
                    let _ = child.kill();
                    let _ = child.wait();
                    emit_bridge_simple(&app, "error", format!("Worms Remastered LAN routing could not be installed: {error}"));
                }
            }
        });
        Ok(format!("Game launched: Worms World Party Remastered (PID {pid}). Waiting for the Local Network routes."))
    }
}

#[cfg(windows)]
unsafe fn install_worms_routes(
    pid: u32,
    path: &std::path::Path,
    routes: Vec<(Api, Option<u32>, u16, Ipv4Addr, u16)>,
) -> Result<(), String> {
    let process = OpenProcess(PROCESS_QUERY_INFORMATION_FLAG | PROCESS_VM_OPERATION_FLAG | PROCESS_VM_READ_FLAG | PROCESS_VM_WRITE_FLAG, 0, pid);
    if process.is_null() { return Err(std::io::Error::last_os_error().to_string()); }
    let result = (|| {
        let started = Instant::now();
        let (image_base, set_last_error) = loop {
            if let Ok(modules) = nfs_mw_list_wow64_module_files(process) {
                let image = modules.values().find(|(_, module_path)| module_path.file_name()
                    .is_some_and(|name| name.eq_ignore_ascii_case("w2.exe")));
                if let (Some((base, _)), Ok(error)) = (image, nfs_mw_remote_winsock_export(process, "WSASetLastError")) {
                    break (*base, error as usize);
                }
            }
            if started.elapsed() >= Duration::from_secs(5) || !interstate76_process_is_running(process) {
                return Err(format!("Could not resolve Winsock in {}.", path.display()));
            }
            std::thread::sleep(Duration::from_millis(50));
        };
        for (api, rva, port, ip, target_port) in routes {
            let Some(rva) = rva else { continue };
            let slot = image_base + rva as usize;
            let original = nfs_mw_wait_resolved_iat_pointer(process, slot, "Worms Remastered")? as usize;
            let mut endpoint = [0_u8; 24];
            endpoint[..2].copy_from_slice(&2_u16.to_le_bytes());
            endpoint[2..4].copy_from_slice(&target_port.to_be_bytes());
            endpoint[4..8].copy_from_slice(&ip.octets());
            let proxy = allocate(process, &endpoint, false)?;
            let spec = Stub { original, proxy, counters: proxy + 16, set_last_error, native_port: port, selected_port: port,loopback_passthrough:false };
            let code = crate::lobby_route::build32(api, &spec)?;
            let address = allocate(process, &code, false)?;
            nfs_mw_patch_iat_pointer(process, slot, address as u32, "Worms Remastered")?;
        }
        Ok(())
    })();
    CloseHandle(process);
    result
}

#[tauri::command]
pub fn launch_captured_lan_program(app: AppHandle, path: String, args: Vec<String>, profile: String, game_port: u16, helper_port: u16) -> Result<String,String> {
    #[cfg(not(windows))]
    { let _=(app,path,args,profile,game_port,helper_port); return Err("Game lobby hooks require Windows.".into()); }
    #[cfg(windows)]
    {
    let id=games::resolve(&profile).id;
    let native_port = if games::borderlands::enabled(id) {
        if game_port != games::borderlands::DISCOVERY_PORT || helper_port != games::borderlands::COLLECTOR_PORT {
            return Err("Invalid Borderlands discovery route.".into());
        }
        games::borderlands::DISCOVERY_PORT
    } else {
        let route=games::captured_lan::resolve(id).ok_or("Lobby routing is not supported for this game profile.")?;
        if game_port==0 || helper_port!=route.game_port { return Err("Lobby route ports do not match the selected GNH profile.".into()); }
        route.game_port
    };
    let path=PathBuf::from(path.trim());
    if !path.is_file() { return Err(format!("Game executable not found: {}",path.display())); }
    let image=fs::read(&path).map_err(|error|error.to_string())?;
    let pe=pe_u32(&image,0x3c).ok_or("Truncated game executable header.")? as usize;
    if image.get(0..2)!=Some(b"MZ") || image.get(pe..pe+4)!=Some(b"PE\0\0") { return Err("Selected game is not a Windows PE executable.".into()); }
    let native64=match pe_u16(&image,pe+24) { Some(0x20b)=>true,Some(0x10b)=>false,_=>return Err("Unsupported game executable architecture.".into()) };
    let mut command=Command::new(&path); command.args(&args);
    if let Some(parent)=path.parent() { command.current_dir(parent); }
    let started = game_elevation::start_game(
        &app, &mut command, &path.to_string_lossy(), "Game", &args,
        game_elevation::Route::CapturedLan { profile: profile.clone(), game_port, helper_port },
    ).map_err(|error| format!("Could not launch the game with its GNH lobby hooks: {error}"))?;
    let game_elevation::Started::Native(child) = started else {
        return Ok("Game launch handed to the elevated game launcher for its GNH lobby hooks.".into());
    };
    let pid=child.id(); watch(app,child,native64,native_port,game_port,helper_port,profile);
    Ok(format!("Game launched: {} [GNH LAN lobby route watcher armed for PID {pid}; waiting for native Winsock hook installation. Choose the normal in-game LAN lobby.]",path.display()))
    }
}

/// Keep broadcast capture and BMW's separate TCP socket confined to their own
/// profile. The established legacy watcher still handles UDP peer restoration.
#[cfg(windows)]
pub(crate) fn watch_batch_routes(app: AppHandle, pid: u32, key: u16, helper: u16, host: bool) {
    let Some(route) = games::batch_lan::by_key(key) else { return };
    std::thread::spawn(move || unsafe {
        let process=OpenProcess(PROCESS_QUERY_INFORMATION_FLAG|PROCESS_VM_OPERATION_FLAG|PROCESS_VM_READ_FLAG|PROCESS_VM_WRITE_FLAG,0,pid);
        if process.is_null() { emit_bridge_simple(&app,"error",format!("Could not open capture-backed LAN route PID {pid}.")); return; }
        let mut modules_seen=HashSet::new(); let mut installed=HashSet::new(); let mut errors=HashSet::new();
        let mut slots=Vec::new(); let mut prepared:HashMap<usize,usize>=HashMap::new();
        while interstate76_process_is_running(process) {
            if let Ok(modules)=nfs_mw_list_wow64_module_files(process) {
                for (name,(base,path)) in modules {
                    if matches!(name.as_str(),"ws2_32.dll"|"wsock32.dll") || modules_seen.contains(&(base,path.clone())) {continue}
                    if let Ok(imports)=nfs_mw_winsock_iat_rvas(&path) {
                        if key == 55018 { if let Some(rva) = imports.bind { slots.push((name.clone(),Api::Bind,base+rva as usize)); } }
                        for (api,slot) in slot_list(imports,base) {
                            if (host && matches!(api,Api::SendTo|Api::WsaSendTo) && !route.discovery.is_empty())
                                || (!host && matches!(api,Api::Connect|Api::WsaConnect) && !route.tcp.is_empty()) {
                                slots.push((name.clone(),api,slot));
                            }
                        }
                        modules_seen.insert((base,path));
                    }
                }
            }
            let set_last_error=nfs_mw_remote_winsock_export(process,"WSASetLastError").ok();
            if let Some(set_last_error)=set_last_error {
                for (name,api,slot) in &slots {
                    if installed.contains(slot) {continue}
                    let result=(||->Result<(),String>{
                        let remote=if let Some(remote)=prepared.get(slot) {*remote} else {
                            let mut original=nfs_mw_wait_resolved_iat_pointer(process,*slot,name)? as usize;
                            let binding=matches!(api,Api::Bind);
                            let ports=if binding {route.udp} else if host {route.discovery} else {route.tcp};
                            for &port in ports {
                                let target_port=if binding {port} else if host {
                                    let offset=route.udp.iter().position(|native|*native==port).ok_or("Missing captured discovery port.")?;
                                    helper.checked_add(offset as u16).ok_or("Captured discovery helper range overflow.")?
                                } else {port};
                                let mut context=[0_u8;24]; context[..2].copy_from_slice(&2_u16.to_le_bytes());
                                context[2..4].copy_from_slice(&target_port.to_be_bytes());
                                context[4..8].copy_from_slice(&if host || binding {Ipv4Addr::LOCALHOST}else{Ipv4Addr::new(127,0,0,2)}.octets());
                                let proxy=allocate(process,&context,false)?;
                                let spec=Stub{original,proxy,counters:proxy+16,set_last_error:set_last_error as usize,native_port:port,selected_port:port,loopback_passthrough:host && !binding};
                                original=allocate(process,&crate::lobby_route::build32(*api,&spec)?,false)?;
                            }
                            prepared.insert(*slot,original);original
                        };
                        nfs_mw_patch_iat_pointer(process,*slot,remote as u32,name)?;
                        installed.insert(*slot);
                        emit_bridge_simple(&app,"hook-status",format!("Captured LAN route PID {pid}: {name}!{api:?} installed; {}.",if host {"LAN announcements go to the local GNH collector; replies to virtual players stay local"}else{"BMW TCP 34347 uses GNH at 127.0.0.2:34347"}));
                        Ok(())
                    })();
                    if let Err(error)=result {if errors.insert((*slot,error.clone())) {emit_bridge_simple(&app,"hook-status",format!("Captured LAN route PID {pid} waiting for {name}!{api:?}: {error}"));}}
                }
            }
            std::thread::sleep(Duration::from_millis(100));
        }
        CloseHandle(process);
    });
}
