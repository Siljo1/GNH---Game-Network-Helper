//! Read the UDP listeners of the HOST process launched by GNH. A fixed-port
//! bind hook may be installed after a game has already selected its adapter.
//! Resolve that existing listener instead of sending a second LAN copy/probe.
use std::{collections::HashMap, io, net::{Ipv4Addr, SocketAddrV4}, sync::{Mutex, OnceLock}, time::{Duration, Instant}};

pub fn enabled(route: u16) -> bool { matches!(route, 55019 | 55020 | 55022 | 55027) }

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
struct Process { pid: u32, created: u64 }
static HOSTS: OnceLock<Mutex<HashMap<u16, Process>>> = OnceLock::new();
fn hosts() -> &'static Mutex<HashMap<u16, Process>> { HOSTS.get_or_init(Mutex::default) }

pub fn register_host(route: u16, pid: u32) -> io::Result<()> {
    if !enabled(route) { return Ok(()); }
    #[cfg(windows)] let created = windows::creation_time(pid)?;
    #[cfg(not(windows))] let created = 0;
    hosts().lock().map_err(|_| io::Error::other("HOST process registry is unavailable"))?
        .insert(route, Process { pid, created });
    Ok(())
}

pub fn current_host(route: u16, pid: u32) -> bool {
    hosts().lock().ok().and_then(|h| h.get(&route).copied()).is_some_and(|p| p.pid == pid)
}

pub fn host_running(route: u16) -> bool {
    #[cfg(windows)] {
        let process=hosts().lock().ok().and_then(|h| h.get(&route).copied());
        process.is_some_and(|p| windows::creation_time(p.pid).ok() == Some(p.created))
    }
    #[cfg(not(windows))] { let _=route; false }
}

#[derive(Clone, Copy)]
struct Owner { address: SocketAddrV4, pid: u32 }

fn choose(route: u16, port: u16, pid: u32, rows: &[Owner], default: Ipv4Addr) -> Option<SocketAddrV4> {
    let select = |exact: bool| {
        let mut choices: Vec<_> = rows.iter().filter(|row| row.pid == pid)
            .filter(|row| if exact { row.address.port() == port }
                // DirectPlay chooses the first free port in this documented
                // range. Fall back only if this game's single listener is known.
                else { route == 55019 && (2302..=2400).contains(&row.address.port()) })
            .map(|row| SocketAddrV4::new(if row.address.ip().is_unspecified() { default } else { *row.address.ip() }, row.address.port()))
            .filter(|addr| !addr.ip().is_multicast() && *addr.ip() != Ipv4Addr::BROADCAST)
            .collect();
        choices.sort_unstable(); choices.dedup(); choices
    };
    let mut choices = select(true);
    if choices.is_empty() && route == 55019 && (2302..=2400).contains(&port) { choices = select(false); }
    // Never choose one of several game listeners by enumeration order.
    (choices.len() == 1).then(|| choices[0])
}

pub struct Targets {
    route: u16,
    default: Ipv4Addr,
    checked: Option<Instant>,
    process: Option<Process>,
    rows: Vec<Owner>,
}

#[derive(Clone, Copy)]
pub struct Target { pub address: SocketAddrV4, pub owner: Option<u32> }

impl Targets {
    pub fn new(route: u16, default: Ipv4Addr) -> Self {
        Self { route, default, checked: None, process: None, rows: Vec::new() }
    }
    pub fn resolve(&mut self, port: u16, now: Instant) -> Target {
        let process = enabled(self.route).then(|| hosts().lock().ok()?.get(&self.route).copied()).flatten();
        if process != self.process || self.checked.is_none_or(|at| now.saturating_duration_since(at) >= Duration::from_secs(1)) {
            self.process = process; self.checked = Some(now); self.rows.clear();
            #[cfg(windows)] if let Some(process) = process {
                // PID reuse must not route a later session into another program.
                if windows::creation_time(process.pid).ok() == Some(process.created) {
                    self.rows = windows::listeners().unwrap_or_default();
                }
            }
        }
        let selected=process.and_then(|p| choose(self.route, port, p.pid, &self.rows, self.default).map(|address| (p.pid,address)));
        Target {
            address: selected.map(|(_,address)|address).unwrap_or_else(||SocketAddrV4::new(self.default,port)),
            owner: selected.map(|(pid,_)|pid),
        }
    }
}

#[cfg(windows)]
mod windows {
    use super::*;
    use std::ffi::c_void;
    #[link(name = "iphlpapi")]
    extern "system" { fn GetExtendedUdpTable(table: *mut c_void, size: *mut u32, ordered: i32, family: u32, class: u32, reserved: u32) -> u32; }
    #[link(name = "kernel32")]
    extern "system" {
        fn OpenProcess(access: u32, inherit: i32, pid: u32) -> *mut c_void;
        fn GetProcessTimes(process: *mut c_void, created: *mut u64, exited: *mut u64, kernel: *mut u64, user: *mut u64) -> i32;
        fn CloseHandle(handle: *mut c_void) -> i32;
        fn GetExitCodeProcess(process: *mut c_void, code: *mut u32) -> i32;
    }
    pub fn creation_time(pid: u32) -> io::Result<u64> {
        unsafe {
            let process = OpenProcess(0x1000, 0, pid); // QUERY_LIMITED_INFORMATION
            if process.is_null() { return Err(io::Error::last_os_error()); }
            let (mut created, mut exited, mut kernel, mut user, mut code) = (0,0,0,0,0);
            let ok = GetExitCodeProcess(process, &mut code) != 0 && code == 259
                && GetProcessTimes(process, &mut created, &mut exited, &mut kernel, &mut user) != 0;
            let result = if ok { Ok(created) } else { Err(io::Error::new(io::ErrorKind::NotFound, "HOST game process is no longer running")) };
            CloseHandle(process); result
        }
    }
    pub fn listeners() -> io::Result<Vec<Owner>> {
        unsafe {
            let mut size = 0;
            let mut status = GetExtendedUdpTable(std::ptr::null_mut(), &mut size, 0, 2, 1, 0);
            for _ in 0..3 {
                if status != 122 && status != 0 { return Err(io::Error::from_raw_os_error(status as i32)); }
                if !(4..=16*1024*1024).contains(&size) { return Err(io::Error::other("Invalid UDP owner table size")); }
                let mut words = vec![0_u32; (size as usize + 3)/4];
                status = GetExtendedUdpTable(words.as_mut_ptr().cast(), &mut size, 0, 2, 1, 0);
                if status == 122 { continue; }
                if status != 0 { return Err(io::Error::from_raw_os_error(status as i32)); }
                let count = words[0] as usize;
                let end = count.checked_mul(3).and_then(|n| n.checked_add(1))
                    .filter(|end| *end <= words.len() && *end <= size as usize / 4)
                    .ok_or_else(|| io::Error::other("Truncated UDP owner table"))?;
                return Ok(words[1..end].chunks_exact(3).map(|row| Owner {
                    address: SocketAddrV4::new(Ipv4Addr::from(row[0].to_ne_bytes()), u16::from_be(row[1] as u16)), pid: row[2],
                }).collect());
            }
            Err(io::Error::other("UDP owner table changed while being read"))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn row(ip: &str, port: u16, pid: u32) -> Owner { Owner { address: SocketAddrV4::new(ip.parse().unwrap(), port), pid } }
    #[test] fn a_listener_on_the_selected_adapter_is_not_assumed_to_be_loopback() {
        let rows = [row("192.168.1.9",31568,17), row("127.0.0.1",31568,99), row("127.0.0.2",31568,123)];
        assert_eq!(choose(55020,31568,17,&rows,Ipv4Addr::LOCALHOST),Some(rows[0].address));
        assert_eq!(choose(55020,31567,17,&rows,Ipv4Addr::LOCALHOST),None);
    }
    #[test] fn directplay_free_port_fallback_is_owned_unique_and_cultures_only() {
        let rows = [row("0.0.0.0",2303,17), row("127.0.0.1",2302,99)];
        assert_eq!(choose(55019,2302,17,&rows,Ipv4Addr::LOCALHOST),Some(row("127.0.0.1",2303,17).address));
        for route in [55010,55017,55020,55022] { assert_eq!(choose(route,2302,17,&rows,Ipv4Addr::LOCALHOST),None); }
        assert_eq!(choose(55019,2302,17,&[rows[0],row("0.0.0.0",2304,17)],Ipv4Addr::LOCALHOST),None);
    }
    #[test] fn cultures_phase_two_alias_uses_the_single_game_owned_listener() {
        let rows=[row("127.0.0.1",2302,17),row("127.0.0.1",2303,99)];
        assert_eq!(choose(55019,2303,17,&rows,Ipv4Addr::LOCALHOST),Some(rows[0].address));
        assert_eq!(choose(55019,2400,17,&rows,Ipv4Addr::LOCALHOST),Some(rows[0].address));
        assert_eq!(choose(55019,2401,17,&rows,Ipv4Addr::LOCALHOST),None);
        assert_eq!(choose(55020,2303,17,&rows,Ipv4Addr::LOCALHOST),None);
        assert_eq!(choose(55019,2303,17,&[rows[0],row("127.0.0.1",2304,17)],Ipv4Addr::LOCALHOST),None);
        assert_eq!(choose(55019,2303,17,&[rows[0],row("127.0.0.1",2303,17)],Ipv4Addr::LOCALHOST),Some(row("127.0.0.1",2303,17).address));
    }
    #[test] fn exact_port_wins_but_multiple_addresses_are_never_guessed() {
        let exact=row("127.0.0.1",2302,17);
        assert_eq!(choose(55019,2302,17,&[exact,row("0.0.0.0",2303,17)],Ipv4Addr::LOCALHOST),Some(exact.address));
        assert_eq!(choose(55019,2302,17,&[exact,row("192.168.1.9",2302,17)],Ipv4Addr::LOCALHOST),None);
    }
}

#[cfg(windows)]
fn local_image(pid: u32) -> Option<std::path::PathBuf> {
    use std::{
        ffi::{c_void, OsString},
        os::windows::ffi::OsStringExt,
        path::PathBuf,
    };
    #[link(name = "kernel32")]
    extern "system" {
        fn OpenProcess(access: u32, inherit: i32, pid: u32) -> *mut c_void;
        fn QueryFullProcessImageNameW(
            h: *mut c_void,
            flags: u32,
            path: *mut u16,
            len: *mut u32,
        ) -> i32;
        fn CloseHandle(h: *mut c_void) -> i32;
    }

    let mut path = vec![0u16; 32768];
    let mut len = path.len() as u32;
    unsafe {
        let h = OpenProcess(0x1000, 0, pid);
        if h.is_null() {
            return None;
        }
        let ok = QueryFullProcessImageNameW(h, 0, path.as_mut_ptr(), &mut len);
        CloseHandle(h);
        if ok == 0 {
            return None;
        }
    }
    PathBuf::from(OsString::from_wide(&path[..len as usize]))
        .canonicalize()
        .ok()
}

// Detect the LAN IP chosen by the game itself. RA3Coop starts a child .game.
// Keep shared discovery sockets out of the game port selection phase.
#[cfg(windows)]
pub fn cnc_endpoints(ra: bool, selected: &std::path::Path) -> Vec<SocketAddrV4> {
    let Ok(rows) = windows::listeners() else { return Vec::new() };
    let selected = if ra {
        super::profiles::red_alert3::files(selected).ok().and_then(|(image,_,_)|image.canonicalize().ok())
    } else { selected.canonicalize().ok() };
    let mut owners = HashMap::new();
    let mut result = Vec::new();
    for row in rows {
        let ip = *row.address.ip();
        if row.pid == std::process::id() {continue}
        if ra && (ip.is_unspecified() || !matches!(row.address.port(),8086 | 8094 | 8095)) {continue}
        let matches = owners.entry(row.pid).or_insert_with(|| {
            let Some(path) = local_image(row.pid) else { return false };
            selected.as_ref() == Some(&path)
        });
        if *matches { result.push(row.address); }
    }
    result.sort_unstable();
    result.dedup();
    result
}

// Only the selected installation can supply the native IPXWrapper endpoints.
// UDP_TABLE_OWNER_PID is shared with the Direct IP host lookup. No LAN scans.
#[cfg(windows)]
pub fn ipx_owner(
    exe: &std::path::Path,
    dir: &std::path::Path,
    port: u16,
    observed: Option<SocketAddrV4>, default_ip:Ipv4Addr,
) -> Option<SocketAddrV4> {
    let table = windows::listeners().ok()?;
    let rows: Vec<_> = table
        .iter()
        .map(|r| (*r.address.ip(), r.address.port(), r.pid))
        .collect();
    let mut found = None;
    let mut seen = std::collections::HashSet::new();
    for row in table
        .iter()
        .filter(|r| r.address.port() == port && r.pid != std::process::id())
    {
        if !seen.insert(row.pid) { continue; }
        let Some(path) = local_image(row.pid) else { continue };
        if path != exe && path.parent() != Some(dir) {
            continue;
        }
        if found.is_some() {
            return None;
        }
        found = Some(crate::ipx_native::endpoint(&rows, row.pid, observed, default_ip)?);
    }
    found
}

// Do not ask the remote player for a target IP. Use the actual local
// IPv4 listener when present, including an explicit loopback-only bind.
pub fn game_server_target(port:u16,routed:Ipv4Addr)->Ipv4Addr {
    #[cfg(windows)]
    if let Ok(rows)=windows::listeners() {
        let mut ips:Vec<_>=rows.iter().filter(|row| row.address.port()==port && row.pid!=std::process::id())
            .map(|r|*r.address.ip()).filter(|ip|!ip.is_multicast() && *ip!=Ipv4Addr::BROADCAST).collect();
        ips.sort_unstable();
        ips.dedup();
        if ips.len()==1 && !ips[0].is_unspecified() {return ips[0];}
        if ips.contains(&Ipv4Addr::LOCALHOST) && !ips.contains(&routed) {return Ipv4Addr::LOCALHOST;}
    }
    routed
}

#[cfg(windows)]
pub fn watch_server(port:u16,soldat:bool,stop:std::sync::Arc<std::sync::atomic::AtomicBool>,log:impl Fn(String)) {
    use std::{os::windows::process::CommandExt,process::Command,sync::atomic::Ordering};
    let Some(system)=std::env::var_os("SystemRoot") else {return};
    let netstat=std::path::PathBuf::from(system).join("System32").join("netstat.exe");
    let keeper=port==7575;
    let title=match port {7575=>"OpenKeeper",31000=>"Midnight Club LA",23073 if soldat=>"Soldat",_=>"OpenSoldat"};
    let mut previous=String::new();
    let mut polls=0;
    while !stop.load(Ordering::SeqCst) {
        let result=Command::new(&netstat).args(["-ano"]).creation_flags(0x08000000).output();
        let data=match result {
            Ok(output) if output.status.success()=>output.stdout,
            _=>{log(format!("{title} HOST: could not read local listener status."));return;}
        };
        let mut sockets=Vec::new();
        for line in String::from_utf8_lossy(&data).lines() {
            let fields:Vec<_>=line.split_whitespace().collect();
            if fields.len()<4 {continue;}
            let proto=fields[0];
            if proto!="UDP" && !(keeper && proto=="TCP" && fields[2].ends_with(":0")) {continue;}
            let Ok(addr)=fields[1].parse::<std::net::SocketAddr>() else {continue};
            if !(if keeper {(7575..=7578).contains(&addr.port())} else {addr.port()==port}) {continue;}
            let Ok(pid)=fields.last().unwrap().parse::<u32>() else {continue};
            if pid==std::process::id() {continue;}
            let name=local_image(pid).and_then(|path|path.file_name().map(|n|n.to_string_lossy().into_owned()))
                .unwrap_or_else(||format!("PID {pid}"));
            sockets.push(format!("{proto} {addr} ({name})"));
        }
        sockets.sort();
        let state=if sockets.is_empty() {
            (if keeper {"No TCP/UDP listeners on 7575-7578. Create the room in OpenKeeper first."}
            else if port==31000 {"No UDP 31000 listener. Start larecomp_relay_server.exe on HOST."}
            else if soldat {"No UDP 23073 listener. Start the Soldat server via starter.exe."}
            else {"No UDP 23073 listener. Start the OpenSoldat server on HOST before JOIN connects."}).to_string()
        } else { sockets.join(", ") };
        if state!=previous || (sockets.is_empty() && polls==10) {
            log(format!("{title} HOST local sockets: {state}"));
            previous=state;
        }
        polls+=1;
        for _ in 0..20 {
            if stop.load(Ordering::SeqCst) {return;}
            std::thread::sleep(Duration::from_millis(100));
        }
    }
}
