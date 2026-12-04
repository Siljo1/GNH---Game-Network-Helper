// OS injection boundary only: the actual production supervisor runs a real,
// short-lived child process and uses the real file reporter in these tests.
use std::sync::{Mutex, atomic::{AtomicBool, Ordering}};
static CALLS: Mutex<Vec<String>> = Mutex::new(Vec::new());
static OPEN_FAILS: AtomicBool = AtomicBool::new(false);
const PROCESS_QUERY_INFORMATION_FLAG: u32 = 0x400;
const PROCESS_VM_OPERATION_FLAG: u32 = 8;
const PROCESS_VM_READ_FLAG: u32 = 16;
const PROCESS_VM_WRITE_FLAG: u32 = 32;
unsafe fn OpenProcess(_: u32, _: i32, _: u32) -> *mut c_void {
    if OPEN_FAILS.load(Ordering::SeqCst) { std::ptr::null_mut() } else { std::ptr::dangling_mut::<u8>() as *mut c_void }
}
unsafe fn CloseHandle(_: *mut c_void) -> i32 { 1 }
unsafe fn interstate76_process_is_running(_: *mut c_void) -> bool { true }
unsafe fn nfs_mw_image_base_from_wow64_peb(_: *mut c_void) -> Result<usize, String> { Ok(4096) }
unsafe fn install_ut2004_route_hooks_for_module(_: *mut c_void, _: usize, exe: &std::path::Path, _: &str,
    game_port: u16, helper_port: u16, interstate: bool) -> Result<(Vec<&'static str>, usize), String> {
    CALLS.lock().unwrap().push(format!("main:{game_port}:{helper_port}:{interstate}:{}", exe.display()));
    Ok((vec!["sendto"], 8192))
}
fn spawn_ut2004_route_telemetry_watcher(_: RouteHookReporter, pid: u32, _: usize, _: String, label: String, helper_port: u16) {
    CALLS.lock().unwrap().push(format!("telemetry:{pid}:{label}:{helper_port}"));
}
fn spawn_prostreet_loaded_module_route_watcher(_: RouteHookReporter, pid: u32, exe: PathBuf, label: String, game_port: u16, helper_port: u16) {
    CALLS.lock().unwrap().push(format!("modules:{pid}:{label}:{game_port}:{helper_port}:{}", exe.display()));
}
fn spawn_prostreet_winsock_inline_route_watcher(_: RouteHookReporter, pid: u32, label: String, game_port: u16, helper_port: u16) {
    CALLS.lock().unwrap().push(format!("inline:{pid}:{label}:{game_port}:{helper_port}"));
}

fn short_lived_child() -> std::process::Child {
    #[cfg(windows)]
    { std::process::Command::new("cmd").args(["/C", "exit", "0"]).spawn().unwrap() }
    #[cfg(not(windows))]
    { std::process::Command::new("/bin/sh").args(["-c", "exit 0"]).spawn().unwrap() }
}

#[test]
fn production_broker_preserves_both_editions_roles_and_all_three_hook_watchers() {
    for (edition, exe) in [("Road Rash", "D:\\Games\\RoadRash\\ROADRASH.EXE"),
        ("Road Rash 30th Anniversary Edition", "D:\\Games\\Road Rash 30th Anniversary Edition\\RoadRash95.exe")] {
        for host_mode in [true, false] {
            CALLS.lock().unwrap().clear();
            let temp = std::env::temp_dir().join(format!("gnh-road-rash-supervisor-{}", std::process::id()));
            std::fs::create_dir_all(&temp).unwrap();
            let status = temp.join("broker.status"); let request_path = temp.join("broker.json");
            std::fs::write(&status, "").unwrap(); std::fs::write(&request_path, "test request").unwrap();
            let request = DirectRouteElevatedBrokerRequest { executable: exe.into(), label: "Game".into(), args: vec![],
                route_label: edition.into(), game_port: 6995, helper_port: 40000,
                host_mode, parent_pid: std::process::id(), status_path: status.to_string_lossy().into() };
            let child = short_lived_child(); let pid = child.id();
            assert_eq!(supervise_road_rash_elevated_game(&request_path, &request, child), 0);
            assert_eq!(*CALLS.lock().unwrap(), vec![
                format!("main:6995:40000:false:{exe}"), format!("telemetry:{pid}:{edition}:40000"),
                format!("modules:{pid}:{edition}:6995:40000:{exe}"), format!("inline:{pid}:{edition}:6995:40000"),
            ]);
            let log = std::fs::read_to_string(&status).unwrap();
            assert!(log.contains(if host_mode { "elevated HOST" } else { "elevated JOIN" }));
            assert!(log.contains("40000/40001/40002"));
            assert!(log.contains("RUNNING|\n")); assert!(log.ends_with("DONE|ok\n"));
            assert!(!request_path.exists()); std::fs::remove_dir_all(&temp).unwrap();
        }
    }
}

#[test]
fn production_broker_reports_hook_access_failure_instead_of_unhooked_launch_success() {
    OPEN_FAILS.store(true, Ordering::SeqCst);
    CALLS.lock().unwrap().clear();
    let temp = std::env::temp_dir().join(format!("gnh-road-rash-denied-{}", std::process::id()));
    std::fs::create_dir_all(&temp).unwrap();
    let status = temp.join("broker.status"); let request_path = temp.join("broker.json");
    std::fs::write(&status, "").unwrap(); std::fs::write(&request_path, "test request").unwrap();
    let request = DirectRouteElevatedBrokerRequest { executable: "ROADRASH.EXE".into(), label: "Game".into(), args: vec![],
        route_label: "Road Rash".into(), game_port: 6995, helper_port: 40000, host_mode: true,
        parent_pid: std::process::id(), status_path: status.to_string_lossy().into() };
    assert_eq!(supervise_road_rash_elevated_game(&request_path, &request, short_lived_child()), 6);
    OPEN_FAILS.store(false, Ordering::SeqCst);
    assert!(CALLS.lock().unwrap().is_empty());
    let log = std::fs::read_to_string(&status).unwrap();
    assert!(log.contains("ERROR|Could not open elevated Road Rash"));
    assert!(log.ends_with("DONE|failed\n")); assert!(!log.contains("RUNNING|"));
    assert!(!request_path.exists()); std::fs::remove_dir_all(temp).unwrap();
}
#[test]
fn both_road_rash_executables_route_the_connected_udp_race_socket() {
    for executable in ["ROADRASH.EXE", "RoadRash95.exe", "roadrash95.EXE"] {
        assert!(main_module_uses_connect(executable, ROAD_RASH_DISCOVERY_PORT), "{executable}");
    }
    assert!(!main_module_uses_connect("wrapper.dll", ROAD_RASH_DISCOVERY_PORT));
    assert!(!main_module_uses_connect("Myth3.exe", MYTH3_LAN_PORT));
    assert!(main_module_uses_connect("UT2004.exe", 7777));
}

