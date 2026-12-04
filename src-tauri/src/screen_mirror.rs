//! Screen Mirror process ownership. No game-packet translation or LAN fallback.
use std::{
    fs::OpenOptions,
    io::Write,
    net::{Ipv4Addr, SocketAddrV4, TcpStream, UdpSocket},
    path::Path,
    process::{Child, Command, ExitStatus},
    sync::{atomic::{AtomicBool, Ordering}, Arc},
    thread::{self, JoinHandle},
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

#[derive(Clone, Debug)]
pub struct Session {
    pub id: u32,
    pub code: String,
    pub game_key: String,
    pub role: String,
    pub host: String,
    pub input: u16,
}
impl Session {
    pub fn matches(&self, role: &str, key: &str, host: &str, input: u16) -> bool {
        self.role == role && self.game_key == key && self.host == host.trim() && self.input == input
    }
}
pub struct LaunchAttempt { stop: Arc<AtomicBool>, host: bool, committed: bool }
impl LaunchAttempt {
    pub fn new(stop: Arc<AtomicBool>, host: bool) -> Self { Self { stop, host, committed: false } }
    pub fn commit(&mut self) { self.committed = true; }
}
impl Drop for LaunchAttempt {
    fn drop(&mut self) { if self.host && !self.committed { self.stop.store(true, Ordering::SeqCst); } }
}

#[derive(Default)]
pub struct LaunchGate(Arc<AtomicBool>);
pub struct Lease(Arc<AtomicBool>);
impl LaunchGate {
    pub fn acquire(&self) -> Result<Lease, String> {
        self.0.compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
            .map_err(|_| "A Screen Mirror helper is already running or starting. Close it or use Stop before launching again.".to_string())?;
        Ok(Lease(self.0.clone()))
    }
}
impl Drop for Lease { fn drop(&mut self) { self.0.store(false, Ordering::SeqCst); } }

pub struct Journal(Option<std::fs::File>);
impl Journal {
    pub fn open(path: &Path, enabled: bool) -> Result<Self, String> {
        if !enabled { return Ok(Self(None)); }
        OpenOptions::new().create(true).append(true).open(path).map(|f| Self(Some(f)))
            .map_err(|e| format!("Cannot write Screen Mirror supervisor log {}: {e}", path.display()))
    }
    pub fn record(&mut self, message: &str) {
        if let Some(file) = &mut self.0 {
            let stamp = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis();
            let _ = writeln!(file, "[{stamp}] {message}");
            let _ = file.flush();
        }
    }
}

fn video_port(input: u16) -> Result<u16, String> {
    if input == 0 { return Err("Screen Mirror input port must be between 1 and 65534.".into()); }
    input.checked_add(1).ok_or_else(|| "Screen Mirror input port must be between 1 and 65534.".into())
}

/// Detect old/unmanaged listeners before a helper with SO_REUSEADDR can share
/// their port. The cross-process HOST guard remains held after this check.
pub fn check_host_ports(input: u16) -> Result<(), String> {
    let video = video_port(input)?;
    platform::check_video_port(video).map_err(|e| format!(
        "Screen Mirror HOST cannot use TCP {video}: {e}. Close old Screen Mirror HOST processes before retrying."
    ))?;
    let _udp = UdpSocket::bind((Ipv4Addr::UNSPECIFIED, input)).map_err(|e| format!(
        "Screen Mirror HOST cannot reserve UDP {input}: {e}. Close the previous HOST; no existing process was terminated."
    ))?;
    Ok(())
}

/// A successful TCP handshake proves reachability only, not frame delivery.
/// Do not silently replace the advertised public address with a LAN address.
pub fn check_join_video(host: &str, input: u16) -> Result<String, String> {
    let video = video_port(input)?;
    let address: Ipv4Addr = host.trim().parse().map_err(|_| format!(
        "Screen Mirror requires a numeric HOST IPv4 address; the room supplied '{host}'."
    ))?;
    let endpoint = SocketAddrV4::new(address, video);
    let stream = TcpStream::connect_timeout(&endpoint.into(), Duration::from_secs(3)).map_err(|e| format!(
        "Screen Mirror JOIN cannot connect to HOST TCP {endpoint}: {e}. Check the running HOST, Windows Firewall and Virtual Server/NAT loopback for this port. The viewer was not launched; the room remains available for Retry."
    ))?;
    drop(stream);
    Ok(format!("Screen Mirror TCP CHECK OK: {endpoint}; TCP reachability only, video frames are not confirmed."))
}

pub struct Running {
    child: Child,
    job: platform::Job,
    _host_guard: Option<platform::HostGuard>,
    _lease: Lease,
    journal: Journal,
    input: u16,
}

impl Running {
    pub fn spawn(command: &mut Command, host: bool, input: u16, lease: Lease, mut journal: Journal) -> Result<Self, String> {
        let video = video_port(input)?;
        let guard = if host { Some(platform::HostGuard::acquire(input)?) } else { None };
        if host {
            if let Err(error) = check_host_ports(input) { journal.record(&error); return Err(error); }
        }
        let (child, job) = platform::spawn_owned(command).map_err(|e| {
            journal.record(&format!("START FAILED: {e}")); e
        })?;
        journal.record(&format!("STARTED PID={} role={} input=UDP {input} video=TCP {video} ownership=session", child.id(), if host { "HOST" } else { "JOIN" }));
        Ok(Self { child, job, _host_guard: guard, _lease: lease, journal, input })
    }
    pub fn id(&self) -> u32 { self.child.id() }
    fn stop(&mut self) {
        self.job.terminate();
        let _ = self.child.kill();
    }
    #[cfg(test)]
    pub fn monitor(self, host: bool, stop: Arc<AtomicBool>, finished: impl FnOnce(Result<ExitStatus, String>, bool) + Send + 'static) -> JoinHandle<()> {
        self.monitor_with_ready(host, stop, |_| {}, finished)
    }
    pub fn monitor_with_ready(mut self, host: bool, stop: Arc<AtomicBool>, ready: impl FnOnce(u32) + Send + 'static, finished: impl FnOnce(Result<ExitStatus, String>, bool) + Send + 'static) -> JoinHandle<()> {
        thread::spawn(move || {
            let mut cancelled = false;
            let mut notify_ready = if host { Some(ready) } else { None };
            let mut next_probe = Instant::now();
            let mut probe_warning = false;
            let result = loop {
                match self.child.try_wait() {
                    Ok(Some(status)) => break Ok(status),
                    Err(error) => break Err(format!("Screen Mirror process wait failed: {error}")),
                    Ok(None) => {}
                }
                if stop.load(Ordering::SeqCst) {
                    cancelled = true;
                    self.journal.record("SESSION STOP/RESET: terminating this helper and its owned child processes.");
                    self.stop();
                    break self.child.wait().map_err(|e| format!("Screen Mirror process cleanup failed: {e}"));
                }
                if notify_ready.is_some() && Instant::now() >= next_probe {
                    next_probe = Instant::now() + Duration::from_millis(500);
                    match platform::owned_ports_ready(self.child.id(), self.input, self.input + 1) {
                        Ok(true) => {
                            self.journal.record("HOST LOCAL LISTENERS READY: input UDP and video TCP belong to this helper PID; external reachability/frame delivery not confirmed.");
                            if let Some(notify) = notify_ready.take() { notify(self.child.id()); }
                        }
                        Err(error) if !probe_warning => { self.journal.record(&format!("HOST readiness inspection failed: {error}")); probe_warning = true; }
                        _ => {}
                    }
                }
                thread::sleep(Duration::from_millis(50));
            };
            self.journal.record(&format!("EXIT PID={} cancelled={cancelled} result={result:?}", self.child.id()));
            if host { stop.store(true, Ordering::SeqCst); }
            // Release process/port guards before reporting completion/retry.
            drop(self);
            finished(result, cancelled);
        })
    }
}
impl Drop for Running {
    fn drop(&mut self) {
        self.stop();
        let _ = self.child.wait();
    }
}

#[cfg(not(windows))]
mod platform {
    use super::*;
    pub struct HostGuard;
    impl HostGuard { pub fn acquire(_: u16) -> Result<Self, String> { Ok(Self) } }
    pub struct Job;
    impl Job { pub fn terminate(&self) {} }
    pub fn check_video_port(port: u16) -> std::io::Result<()> {
        std::net::TcpListener::bind((Ipv4Addr::UNSPECIFIED, port)).map(drop)
    }
    pub fn owned_ports_ready(_: u32, _: u16, _: u16) -> Result<bool, String> { Ok(false) }
    pub fn spawn_owned(command: &mut Command) -> Result<(Child, Job), String> {
        command.spawn().map(|child| (child, Job)).map_err(|e| e.to_string())
    }
}

#[cfg(windows)]
mod platform {
    use super::*;
    use std::{ffi::c_void, io, mem, os::windows::{io::AsRawHandle, process::CommandExt}, ptr};
    type Handle = *mut c_void;
    #[repr(C)]
    struct BasicLimits {
        process_time: i64, job_time: i64, flags: u32,
        min_working_set: usize, max_working_set: usize, active_processes: u32,
        affinity: usize, priority: u32, scheduling: u32,
    }
    #[repr(C)]
    struct ExtendedLimits { basic: BasicLimits, io: [u64; 6], memory: [usize; 4] }
    #[repr(C)]
    struct ThreadEntry { size: u32, usage: u32, id: u32, owner: u32, base_priority: i32, delta_priority: i32, flags: u32 }
    #[repr(C)]
    #[derive(Clone, Copy)]
    struct TcpRow { state: u32, local_address: u32, local_port: u32, remote_address: u32, remote_port: u32, pid: u32 }
    #[repr(C)]
    struct TcpTable { count: u32, rows: [TcpRow; 1] }
    #[repr(C)]
    #[derive(Clone, Copy)]
    struct UdpRow { local_address: u32, local_port: u32, pid: u32 }
    #[repr(C)]
    struct UdpTable { count: u32, rows: [UdpRow; 1] }
    #[link(name = "kernel32")]
    extern "system" {
        fn CreateJobObjectW(attributes: *const c_void, name: *const u16) -> Handle;
        fn SetInformationJobObject(job: Handle, class: i32, info: *const c_void, length: u32) -> i32;
        fn AssignProcessToJobObject(job: Handle, process: Handle) -> i32;
        fn TerminateJobObject(job: Handle, code: u32) -> i32;
        fn CreateEventW(attributes: *const c_void, manual_reset: i32, initial_state: i32, name: *const u16) -> Handle;
        fn GetLastError() -> u32;
        fn CloseHandle(handle: Handle) -> i32;
        fn CreateToolhelp32Snapshot(flags: u32, process_id: u32) -> Handle;
        fn Thread32First(snapshot: Handle, entry: *mut ThreadEntry) -> i32;
        fn Thread32Next(snapshot: Handle, entry: *mut ThreadEntry) -> i32;
        fn OpenThread(access: u32, inherit: i32, thread_id: u32) -> Handle;
        fn ResumeThread(thread: Handle) -> u32;
    }
    #[link(name = "iphlpapi")]
    extern "system" {
        fn GetExtendedTcpTable(table: *mut c_void, length: *mut u32, ordered: i32, family: u32, class: u32, reserved: u32) -> u32;
        fn GetExtendedUdpTable(table: *mut c_void, length: *mut u32, ordered: i32, family: u32, class: u32, reserved: u32) -> u32;
    }
    struct OwnedHandle(Handle);
    // Kernel handles are process-wide and may be closed on the monitor thread.
    unsafe impl Send for OwnedHandle {}
    impl Drop for OwnedHandle { fn drop(&mut self) { unsafe { CloseHandle(self.0); } } }
    pub struct HostGuard { _handle: OwnedHandle }
    impl HostGuard {
        pub fn acquire(port: u16) -> Result<Self, String> {
            // An event is used as a lifetime token, not a thread-owned mutex.
            let name: Vec<u16> = format!("Local\\GNH.ScreenMirror.HOST.{port}").encode_utf16().chain(Some(0)).collect();
            let raw = unsafe { CreateEventW(ptr::null(), 1, 0, name.as_ptr()) };
            let error = unsafe { GetLastError() };
            if raw.is_null() { return Err(format!("Cannot reserve Screen Mirror HOST process guard: {}", io::Error::from_raw_os_error(error as i32))); }
            let handle = OwnedHandle(raw);
            if error == 183 { return Err(format!("A GNH Screen Mirror HOST already owns input port {port}. Stop that HOST before launching another.")); }
            Ok(Self { _handle: handle })
        }
    }
    pub struct Job(OwnedHandle);
    impl Job {
        fn new() -> Result<Self, String> {
            let raw = unsafe { CreateJobObjectW(ptr::null(), ptr::null()) };
            if raw.is_null() { return Err(format!("Cannot create Screen Mirror process job: {}", io::Error::last_os_error())); }
            let job = Self(OwnedHandle(raw));
            let mut limits: ExtendedLimits = unsafe { mem::zeroed() };
            limits.basic.flags = 0x00002000; // JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
            if unsafe { SetInformationJobObject(raw, 9, &limits as *const _ as *const c_void, mem::size_of::<ExtendedLimits>() as u32) } == 0 {
                return Err(format!("Cannot set Screen Mirror process cleanup policy: {}", io::Error::last_os_error()));
            }
            Ok(job)
        }
        pub fn terminate(&self) { unsafe { TerminateJobObject(self.0.0, 1); } }
    }
    fn resume_primary_thread(pid: u32) -> Result<(), String> {
        let raw = unsafe { CreateToolhelp32Snapshot(0x00000004, 0) }; // TH32CS_SNAPTHREAD
        if raw as isize == -1 { return Err(format!("Cannot inspect suspended Screen Mirror thread: {}", io::Error::last_os_error())); }
        let snapshot = OwnedHandle(raw);
        let mut entry: ThreadEntry = unsafe { mem::zeroed() };
        entry.size = mem::size_of::<ThreadEntry>() as u32;
        let mut present = unsafe { Thread32First(snapshot.0, &mut entry) } != 0;
        while present {
            if entry.owner == pid {
                let thread = unsafe { OpenThread(0x0002, 0, entry.id) }; // THREAD_SUSPEND_RESUME
                if thread.is_null() { return Err(format!("Cannot open Screen Mirror startup thread: {}", io::Error::last_os_error())); }
                let thread = OwnedHandle(thread);
                if unsafe { ResumeThread(thread.0) } == u32::MAX { return Err(format!("Cannot resume Screen Mirror startup thread: {}", io::Error::last_os_error())); }
                return Ok(());
            }
            present = unsafe { Thread32Next(snapshot.0, &mut entry) } != 0;
        }
        Err("The suspended Screen Mirror process has no startup thread.".into())
    }
    pub fn spawn_owned(command: &mut Command) -> Result<(Child, Job), String> { spawn_owned_flags(command, 0) }
    fn spawn_owned_flags(command: &mut Command, extra_flags: u32) -> Result<(Child, Job), String> {
        let job = Job::new()?;
        // Assign ownership BEFORE the helper can start DOSBox. This prevents
        // descendants escaping cleanup when the main GNH window closes/crashes.
        command.creation_flags(0x00000004 | extra_flags); // CREATE_SUSPENDED plus requested visibility
        let mut child = command.spawn().map_err(|e| e.to_string())?;
        let setup = if unsafe { AssignProcessToJobObject(job.0.0, child.as_raw_handle()) } == 0 {
            Err(format!("Cannot attach Screen Mirror to its session job: {}", io::Error::last_os_error()))
        } else { resume_primary_thread(child.id()) };
        if let Err(error) = setup {
            job.terminate(); let _ = child.kill(); let _ = child.wait(); return Err(error);
        }
        Ok((child, job))
    }
    type TableApi = unsafe extern "system" fn(*mut c_void, *mut u32, i32, u32, u32, u32) -> u32;
    fn rows<Row: Copy>(api: TableApi, class: u32, offset: usize) -> io::Result<Vec<Row>> {
        let mut size = 0;
        let first = unsafe { api(ptr::null_mut(), &mut size, 0, 2, class, 0) };
        if first != 0 && first != 122 { return Err(io::Error::from_raw_os_error(first as i32)); }
        for _ in 0..4 {
            if size < 4 || size > 16 * 1024 * 1024 { return Err(io::Error::new(io::ErrorKind::InvalidData, "Invalid Windows socket-table size")); }
            let mut storage = vec![0u64; (size as usize + 7) / 8];
            let capacity = storage.len() * 8;
            let status = unsafe { api(storage.as_mut_ptr() as *mut c_void, &mut size, 0, 2, class, 0) };
            if status == 122 { continue; }
            if status != 0 { return Err(io::Error::from_raw_os_error(status as i32)); }
            if size as usize > capacity || (size as usize) < offset { return Err(io::Error::new(io::ErrorKind::InvalidData, "Invalid Windows socket-table length")); }
            let base = storage.as_ptr() as *const u8;
            let count = unsafe { ptr::read_unaligned(base as *const u32) } as usize;
            let row_size = mem::size_of::<Row>();
            if count > (size as usize - offset) / row_size { return Err(io::Error::new(io::ErrorKind::InvalidData, "Truncated Windows socket table")); }
            return Ok((0..count).map(|index| unsafe { ptr::read_unaligned(base.add(offset + index * row_size) as *const Row) }).collect());
        }
        Err(io::Error::new(io::ErrorKind::WouldBlock, "Windows socket table changed repeatedly; retry launch"))
    }
    pub fn check_video_port(port: u16) -> io::Result<()> {
        let table = rows::<TcpRow>(GetExtendedTcpTable, 3, mem::offset_of!(TcpTable, rows))?;
        let mut owners: Vec<_> = table.iter().filter(|row| row.state == 2 && u16::from_be(row.local_port as u16) == port).map(|row| row.pid).collect();
        owners.sort_unstable(); owners.dedup();
        if !owners.is_empty() { return Err(io::Error::new(io::ErrorKind::AddrInUse, format!("existing LISTENING process IDs: {owners:?}"))); }
        Ok(())
    }
    pub fn owned_ports_ready(pid: u32, input: u16, video: u16) -> Result<bool, String> {
        let tcp = rows::<TcpRow>(GetExtendedTcpTable, 3, mem::offset_of!(TcpTable, rows)).map_err(|e| e.to_string())?;
        if !tcp.iter().any(|row| row.pid == pid && row.state == 2 && u16::from_be(row.local_port as u16) == video) { return Ok(false); }
        let udp = rows::<UdpRow>(GetExtendedUdpTable, 1, mem::offset_of!(UdpTable, rows)).map_err(|e| e.to_string())?;
        Ok(udp.iter().any(|row| row.pid == pid && u16::from_be(row.local_port as u16) == input))
    }

}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn startup_failure_stops_only_its_own_host_room_and_commit_keeps_it_open() {
        for host in [false, true] {
            let stop = Arc::new(AtomicBool::new(false));
            drop(LaunchAttempt::new(stop.clone(), host));
            assert_eq!(stop.load(Ordering::SeqCst), host);
            let stop = Arc::new(AtomicBool::new(false));
            let mut launch = LaunchAttempt::new(stop.clone(), host); launch.commit(); drop(launch);
            assert!(!stop.load(Ordering::SeqCst));
        }
    }
    #[test]
    fn launch_identity_requires_this_rooms_role_profile_and_exact_endpoint() {
        let session = Session { id: 4, code: "AB12CD".into(), game_key: "deluxe_ski_jump_2".into(), role: "host".into(), host: "193.95.245.13".into(), input: 55280 };
        assert!(session.matches("host", "deluxe_ski_jump_2", " 193.95.245.13 ", 55280));
        assert!(!session.matches("join", "deluxe_ski_jump_2", "193.95.245.13", 55280));
        assert!(!session.matches("host", "nba_jam_te", "193.95.245.13", 55280));
        assert!(!session.matches("host", "deluxe_ski_jump_2", "192.168.1.9", 55280));
        assert!(!session.matches("host", "deluxe_ski_jump_2", "193.95.245.13", 55282));
    }
    #[test]
    fn duplicate_launch_is_rejected_until_owner_is_dropped() {
        let gate = Arc::new(LaunchGate::default());
        let lease = gate.acquire().unwrap();
        let other = gate.clone();
        assert!(thread::spawn(move || other.acquire().is_err()).join().unwrap());
        drop(lease);
        assert!(gate.acquire().is_ok());
    }
    #[test]
    fn invalid_ports_and_non_numeric_addresses_are_rejected() {
        assert!(check_host_ports(0).is_err()); assert!(check_host_ports(u16::MAX).is_err());
        assert!(check_join_video("https://host.invalid", 55280).is_err());
        assert!(check_join_video("127.0.0.1", u16::MAX).is_err());
    }
    #[test]
    fn occupied_video_port_is_rejected_and_join_probe_is_numeric() {
        let listener = std::net::TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).unwrap();
        let port = listener.local_addr().unwrap().port();
        assert!(check_host_ports(port - 1).is_err());
        assert!(check_join_video("127.0.0.1", port - 1).unwrap().contains("reachability only"));
        drop(listener);
        assert!(check_join_video("127.0.0.1", port - 1).is_err());
    }
    #[test]
    fn occupied_udp_port_is_rejected() {
        let socket = UdpSocket::bind((Ipv4Addr::UNSPECIFIED, 0)).unwrap();
        assert!(check_host_ports(socket.local_addr().unwrap().port()).is_err());
    }
    #[test]
    #[cfg(windows)]
    fn readiness_requires_this_pid_to_own_both_udp_input_and_tcp_listener() {
        let (udp, tcp, input) = loop {
            let udp = UdpSocket::bind((Ipv4Addr::LOCALHOST, 0)).unwrap();
            let input = udp.local_addr().unwrap().port();
            if input == u16::MAX { continue; }
            assert!(!platform::owned_ports_ready(std::process::id(), input, input + 1).unwrap());
            if let Ok(tcp) = std::net::TcpListener::bind((Ipv4Addr::LOCALHOST, input + 1)) { break (udp, tcp, input); }
        };
        assert!(platform::owned_ports_ready(std::process::id(), input, input + 1).unwrap());
        assert!(!platform::owned_ports_ready(u32::MAX, input, input + 1).unwrap());
        drop(udp);
        assert!(!platform::owned_ports_ready(std::process::id(), input, input + 1).unwrap());
        drop(tcp);
    }
    #[test]
    fn journal_is_visible_before_shutdown_and_respects_disabled_logging() {
        let dir = std::env::temp_dir().join(format!("gnh-sm-journal-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("supervisor.log");
        let mut log = Journal::open(&path, true).unwrap(); log.record("TCP test result");
        assert!(std::fs::read_to_string(&path).unwrap().contains("TCP test result"));
        let disabled = dir.join("disabled.log");
        Journal::open(&disabled, false).unwrap().record("hidden");
        assert!(!disabled.exists()); drop(log); let _ = std::fs::remove_dir_all(dir);
    }
    #[test]
    #[ignore = "requires the real recorder fixture from tools/check-screen-mirror.cjs"]
    fn stop_reset_reaps_owned_child_and_join_exit_leaves_host_session_alone() {
        use std::path::PathBuf;
        let exe = PathBuf::from(std::env::var_os("GNH_SM_TEST_EXE").unwrap());
        let dir = PathBuf::from(std::env::var_os("GNH_SM_TEST_DIR").unwrap());
        let gate = LaunchGate::default();
        for host in [false, true] {
            let stop = Arc::new(AtomicBool::new(false));
            let marker = dir.join(if host { "host.marker" } else { "join.marker" });
            let mut command = Command::new(&exe); command.arg(&marker);
            let running = Running::spawn(&mut command, false, 55280, gate.acquire().unwrap(), Journal(None)).unwrap();
            let pid = running.id();
            let monitor = running.monitor(host, stop.clone(), |status, cancelled| { assert!(status.is_ok()); assert!(cancelled); });
            let deadline = std::time::Instant::now() + Duration::from_secs(3);
            while !marker.exists() { assert!(std::time::Instant::now() < deadline); thread::sleep(Duration::from_millis(10)); }
            assert!(gate.acquire().is_err()); stop.store(true, Ordering::SeqCst); monitor.join().unwrap();
            assert!(gate.acquire().is_ok());
            // Each stopped process has been waited/reaped, not just detached.
            #[cfg(unix)] { assert!(!Command::new("kill").args(["-0", &pid.to_string()]).status().unwrap().success()); }
        }
        for host in [false, true] {
            let stop = Arc::new(AtomicBool::new(false));
            let mut command = Command::new(&exe); command.arg("--exit");
            let running = Running::spawn(&mut command, false, 55280, gate.acquire().unwrap(), Journal(None)).unwrap();
            running.monitor(host, stop.clone(), |status, cancelled| { assert_eq!(status.unwrap().code(), Some(17)); assert!(!cancelled); }).join().unwrap();
            assert_eq!(stop.load(Ordering::SeqCst), host);
        }
    }
}
