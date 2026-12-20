//! A single UAC retry for game launchers. The elevated process reuses the
//! normal launcher and can report its hook status to the current GNH window.
use std::io;

pub fn requires_elevation(error: &io::Error) -> bool {
    error.raw_os_error() == Some(740)
}

#[derive(Debug, PartialEq)]
pub enum Started<T> {
    Native(T),
    Elevated,
}

pub fn start<T>(
    native: impl FnOnce() -> io::Result<T>,
    elevated: impl FnOnce() -> Result<(), String>,
) -> Result<Started<T>, String> {
    match native() {
        Ok(child) => Ok(Started::Native(child)),
        Err(error) if requires_elevation(&error) => {
            elevated()?;
            Ok(Started::Elevated)
        }
        Err(error) => Err(error.to_string()),
    }
}

#[cfg(any(windows, test))]
mod report_channel {
    use std::io::{self, BufRead, BufReader, Read};
    use std::net::TcpStream;
    use std::time::Duration;

    const MAX_LINE: u64 = 64 * 1024;

    pub(super) fn read_report(reader: &mut impl BufRead, line: &mut String) -> io::Result<bool> {
        line.clear();
        let count = reader.take(MAX_LINE).read_line(line)?;
        if count == 0 {
            return Ok(false);
        }
        if !line.ends_with('\n') {
            return Err(if count as u64 == MAX_LINE {
                io::Error::new(io::ErrorKind::InvalidData, "oversized launcher report")
            } else {
                io::Error::new(io::ErrorKind::UnexpectedEof, "incomplete launcher report")
            });
        }
        Ok(true)
    }

    pub(super) fn authenticate(
        stream: TcpStream,
        valid_token: impl FnOnce(&str) -> bool,
    ) -> io::Result<BufReader<TcpStream>> {
        // On Windows accept can inherit the listener's nonblocking mode.
        // Only this dedicated reader should block, never the UI or listener.
        stream.set_nonblocking(false)?;
        stream.set_read_timeout(Some(Duration::from_secs(1)))?;
        let mut reader = BufReader::new(stream);
        let mut line = String::new();
        if !read_report(&mut reader, &mut line)? || !valid_token(&line) {
            return Err(io::Error::new(io::ErrorKind::PermissionDenied, "invalid launcher handshake"));
        }
        // The worker authenticates before Tauri initialization and spawning the
        // game. Keep buffered bytes and allow quiet periods until the worker exits.
        reader.get_ref().set_read_timeout(None)?;
        Ok(reader)
    }
}

#[cfg(windows)]
mod windows {
    use super::*;
    use crate::{emit_bridge_simple, quote_windows_command_arg, OpenProcess};
    use serde::{Deserialize, Serialize};
    use std::collections::hash_map::RandomState;
    use std::ffi::{c_void, OsStr};
    use std::hash::{BuildHasher, Hasher};
    use std::io::Write;
    use std::net::{Ipv4Addr, TcpListener, TcpStream};
    use std::os::windows::ffi::OsStrExt;
    use std::os::windows::io::{AsHandle, AsRawHandle, FromRawHandle, OwnedHandle};
    use std::process::{Child, Command};
    use std::sync::{Mutex, OnceLock};
    use std::time::{Duration, Instant};
    use tauri::{AppHandle, Wry};

    pub const MODE: &str = "--elevated-game-launch";
    const WAIT_TIMEOUT: u32 = 258;
    const SYNCHRONIZE: u32 = 0x0010_0000;

    #[derive(Serialize, Deserialize)]
    pub enum Route {
        Game,
        CruisnUsa { host: bool },
        DirectIp {
            label: String,
            game_port: u16,
            helper_port: u16,
            host: bool,
            log_role: Option<String>,
            settlers_game_ip: Option<Ipv4Addr>,
        },
        CapturedLan { profile: String, game_port: u16, helper_port: u16 },
        Worms { host: bool },
        NfsMostWantedJoin,
        InterstateHost,
        Dxwnd { profile: u32 },
        DirectPlay {
            force_all_tcp: bool,
            virtual_identity: bool,
            virtual_udp_identity: bool,
            redirect_udp: bool,
            process_wide_connect_fallback: bool,
        },
    }

    #[derive(Serialize, Deserialize)]
    struct Request {
        parent_pid: u32,
        report_port: u16,
        token: [u64; 2],
        path: String,
        label: String,
        args: Vec<String>,
        route: Route,
        #[serde(default)]
        dp8_join_ip: Option<Ipv4Addr>,
    }

    #[derive(Serialize, Deserialize)]
    enum Report {
        Log { kind: String, message: String },
        Started(u32),
    }

    struct Worker {
        report_socket: Mutex<TcpStream>,
        game: OnceLock<OwnedHandle>,
    }

    static WORKER: OnceLock<Worker> = OnceLock::new();

    #[link(name = "kernel32")]
    extern "system" {
        fn WaitForSingleObject(handle: *mut c_void, millis: u32) -> u32;
    }

    pub fn spawn(command: &mut Command) -> io::Result<Child> {
        let mut child = command.spawn()?;
        if let Some(worker) = WORKER.get() {
            let result = child.as_handle().try_clone_to_owned().and_then(|handle| {
                worker.game.set(handle).map_err(|_| io::Error::other("A game is already running in this launch worker."))
            });
            if let Err(error) = result {
                let _ = child.kill();
                let _ = child.wait();
                return Err(error);
            }
            report(worker, &Report::Started(child.id()));
        }
        Ok(child)
    }

    pub fn is_worker() -> bool { WORKER.get().is_some() }

    pub fn report_log(kind: &str, message: &str) -> bool {
        let Some(worker) = WORKER.get() else { return false };
        report(worker, &Report::Log { kind: kind.into(), message: message.into() });
        true
    }

    pub fn start_game(
        app: &AppHandle,
        command: &mut Command,
        path: &str,
        label: &str,
        args: &[String],
        route: Route,
    ) -> Result<Started<Child>, String> {
        start(|| spawn(command), || request(app, path, label, args, route))
    }

    fn report(worker: &Worker, message: &Report) {
        if let Ok(mut stream) = worker.report_socket.lock() {
            let _ = write_line(&mut *stream, message);
        }
    }

    fn write_line(stream: &mut TcpStream, value: &impl Serialize) -> io::Result<()> {
        let mut bytes = serde_json::to_vec(value).map_err(io::Error::other)?;
        bytes.push(b'\n');
        stream.write_all(&bytes)
    }

    pub fn request(
        app: &AppHandle,
        path: &str,
        label: &str,
        args: &[String],
        route: Route,
    ) -> Result<(), String> {
        if WORKER.get().is_some() {
            return Err(format!("Windows still requires elevation to start {label} after UAC approval."));
        }
        let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0))
            .map_err(|error| format!("Could not prepare elevated game launch: {error}"))?;
        listener.set_nonblocking(true).map_err(|error| error.to_string())?;
        let token = std::array::from_fn(|_| RandomState::new().build_hasher().finish());
        let track_wheel = matches!(&route, Route::DirectIp { label, host: false, .. } if label.contains("The Wheel of Time"));
        let track_tnp = matches!(&route, Route::DirectPlay { .. }) && crate::directplay_is_take_no_prisoners(label);
        let udp_host = match &route {
            Route::DirectIp { game_port, host: true, .. } if crate::games::local_udp_target::enabled(*game_port) => Some((*game_port,std::path::PathBuf::from(path))),
            _ => None,
        };
        // The elevated worker is a different process. Carry the already bound
        // local helper IP with the existing authenticated launch request.
        let dp8_join_ip = match &route {
            Route::DirectIp { game_port, host: false, .. } if crate::games::dp8_session::enabled(*game_port) => {
                Some(crate::games::dp8_session::join_ip(*game_port)
                    .ok_or("The active DirectPlay IPv4 helper is not ready for elevated launch")?)
            }
            _ => None,
        };
        let request = Request {
            parent_pid: std::process::id(),
            report_port: listener.local_addr().map_err(|error| error.to_string())?.port(),
            token,
            path: path.into(),
            label: label.into(),
            args: args.into(),
            route,
            dp8_join_ip,
        };
        let body = serde_json::to_string(&request).map_err(|error| error.to_string())?;
        let helper = std::env::current_exe().map_err(|error| error.to_string())?;
        emit_bridge_simple(app, "hook-status", format!("Requesting Windows administrator approval to launch {label} ({path})."));
        let arguments = format!("{MODE} {}", quote_windows_command_arg(&body));
        run_as(&helper, &arguments).map_err(|error| {
            if error.raw_os_error() == Some(1223) {
                format!("Administrator approval for {label} was cancelled.")
            } else {
                format!("Could not start {label} with administrator approval: {error}")
            }
        })?;
        let app = app.clone();
        std::thread::spawn(move || watch_reports(app, listener, token, track_wheel, track_tnp, udp_host));
        Ok(())
    }

    fn watch_reports(app: AppHandle, listener: TcpListener, token: [u64; 2], track_wheel: bool, track_tnp: bool, udp_host: Option<(u16,std::path::PathBuf)>) {
        let deadline = Instant::now() + Duration::from_secs(30);
        let mut line = String::new();
        let mut reader = loop {
            if let Ok((stream, _)) = listener.accept() {
                if let Ok(reader) = report_channel::authenticate(stream, |hello| {
                    serde_json::from_str::<[u64; 2]>(hello).is_ok_and(|value| value == token)
                }) {
                    break reader;
                }
            }
            if Instant::now() >= deadline {
                emit_bridge_simple(&app, "error", "Elevated game launch did not report its status.".into());
                return;
            }
            std::thread::sleep(Duration::from_millis(50));
        };
        drop(listener);
        let mut outcome_reported = false;
        let end_reason = loop {
            match report_channel::read_report(&mut reader, &mut line) {
                Ok(true) => {}
                Ok(false) => break None,
                Err(error) => break Some(format!("could not read the launcher status ({error})")),
            }
            match serde_json::from_str(&line) {
                Ok(Report::Log { kind, message }) => {
                    if kind == "error" {
                        if let Some((55022,engine)) = &udp_host {
                            if let Err(error)=crate::games::new_game_launch::cancel_crysis_host(engine) {
                                emit_bridge_simple(&app,"hook-status",format!("Crysis Co-op preset restore after launch failure: {error}"));
                            }
                        }
                    }
                    outcome_reported |= kind == "error";
                    emit_bridge_simple(&app, &kind, message);
                }
                Ok(Report::Started(pid)) => {
                    emit_bridge_simple(&app, "hook-status", format!("GNH LAUNCH CONFIRMED: elevated game process started (PID {pid})."));
                    if let Some((route,engine)) = &udp_host {
                        if let Err(error) = crate::games::local_udp_target::register_host(*route, pid) {
                            emit_bridge_simple(&app, "hook-status", format!("Elevated HOST native UDP listener lookup: {error}; keeping the configured local target."));
                        }
                        if *route == 55022 {
                            if let Err(error)=crate::games::new_game_launch::watch_crysis_preset(app.clone(),engine,pid) {
                                emit_bridge_simple(&app,"hook-status",format!("Crysis Co-op preset restore watcher: {error}; the original preset is backed up beside coop_settings.cfg."));
                            }
                        }
                    }
                    outcome_reported = true;
                    if track_wheel {
                        crate::WHEEL_OF_TIME_PROCESS_ID.store(pid, std::sync::atomic::Ordering::Relaxed);
                    }
                    if track_tnp {
                        crate::TNP_PROCESS_ID.store(pid, std::sync::atomic::Ordering::Relaxed);
                    }
                }
                Err(_) => {
                    emit_bridge_simple(&app, "channel-warning", "Invalid elevated launcher message. Waiting for the next report.".into());
                }
            }
        };
        if !outcome_reported {
            if let Some((55022,engine)) = &udp_host { let _=crate::games::new_game_launch::cancel_crysis_host(engine); }
            let reason = end_reason.as_deref().unwrap_or("the launcher status connection closed");
            emit_bridge_simple(&app, "channel-warning", format!("GNH LAUNCH UNCONFIRMED: {reason} before confirmation. Check the game window before trying again."));
        } else if let Some(reason) = end_reason {
            emit_bridge_simple(&app, "channel-warning", format!("GNH launcher status updates stopped: {reason}."));
        }
    }

    pub fn run(body: &str, mut context: tauri::Context<Wry>) -> Result<(), String> {
        let request: Request = serde_json::from_str(body).map_err(|error| error.to_string())?;
        let handle = unsafe { OpenProcess(SYNCHRONIZE, 0, request.parent_pid) };
        if handle.is_null() {
            return Err("The GNH instance that requested elevation has closed.".into());
        }
        let parent = unsafe { OwnedHandle::from_raw_handle(handle) };
        let mut stream = TcpStream::connect_timeout(
            &(Ipv4Addr::LOCALHOST, request.report_port).into(), Duration::from_secs(4),
        ).map_err(|error| error.to_string())?;
        stream.set_write_timeout(Some(Duration::from_secs(1))).map_err(|error| error.to_string())?;
        write_line(&mut stream, &request.token).map_err(|error| error.to_string())?;
        WORKER.set(Worker { report_socket: Mutex::new(stream), game: OnceLock::new() })
            .map_err(|_| "An elevated game launch is already running.".to_string())?;

        let _dp8_join_endpoint = match (&request.route, request.dp8_join_ip) {
            (Route::DirectIp { game_port, host: false, .. }, Some(ip)) if crate::games::dp8_session::enabled(*game_port) => {
                Some(crate::games::dp8_session::register_join(*game_port, 1, ip)?)
            }
            _ => None,
        };

        context.config_mut().app.windows.clear();
        let app = tauri::Builder::default().build(context).map_err(|error| error.to_string())?;
        if unsafe { WaitForSingleObject(parent.as_raw_handle(), 0) } != WAIT_TIMEOUT {
            return Err("The GNH instance that requested elevation has closed.".into());
        }
        let Request { path, label, args, route, .. } = request;
        let app_handle = app.handle().clone();
        let message = match route {
            Route::Game => crate::launch_direct_program(app_handle, path, label, args, Some(false), None),
            Route::CruisnUsa { host } => crate::launch_direct_program(app_handle, path, label, args, Some(false), Some(host)),
            Route::DirectIp { label: route_label, game_port, helper_port, host, log_role, settlers_game_ip } => {
                crate::games::profiles::settlers4::set_active_game_ip(settlers_game_ip);
                crate::launch_ut2004_join_program(app_handle, path, label, args, route_label, game_port, helper_port, Some(host), log_role, Some(false))
            }
            Route::CapturedLan { profile, game_port, helper_port } => {
                crate::lobby_hooks::launch_captured_lan_program(app_handle, path, args, profile, game_port, helper_port)
            }
            Route::Worms { host } => crate::lobby_hooks::launch_worms_remastered(app_handle, path, args, host),
            Route::NfsMostWantedJoin => crate::launch_nfs_mw_join_program(app_handle, path, label, args),
            Route::InterstateHost => crate::launch_interstate76_host_program(app_handle, path, label, args),
            Route::Dxwnd { profile } => crate::launch_dxwnd_profile(app_handle, path, profile),
            Route::DirectPlay { force_all_tcp, virtual_identity, virtual_udp_identity, redirect_udp, process_wide_connect_fallback } => {
                crate::launch_legacy_directplay_join_program(
                    app_handle, path, label, args, force_all_tcp, virtual_identity, virtual_udp_identity,
                    redirect_udp, false, process_wide_connect_fallback,
                )
            }
        }?;
        report_log("hook-status", &message);
        if let Some(handle) = WORKER.get().and_then(|worker| worker.game.get()) {
            while unsafe { WaitForSingleObject(parent.as_raw_handle(), 0) } == WAIT_TIMEOUT
                && unsafe { WaitForSingleObject(handle.as_raw_handle(), 250) } == WAIT_TIMEOUT {}
        }
        Ok(())
    }

    #[repr(C)]
    struct ShellExecuteInfo {
        size: u32,
        mask: u32,
        window: *mut c_void,
        verb: *const u16,
        file: *const u16,
        parameters: *const u16,
        directory: *const u16,
        show: i32,
        instance: *mut c_void,
        id_list: *mut c_void,
        class: *const u16,
        class_key: *mut c_void,
        hot_key: u32,
        icon: *mut c_void,
        process: *mut c_void,
    }

    #[link(name = "shell32")]
    extern "system" {
        fn ShellExecuteExW(info: *mut ShellExecuteInfo) -> i32;
    }

    #[link(name = "ole32")]
    extern "system" {
        fn CoInitializeEx(reserved: *mut c_void, flags: u32) -> i32;
        fn CoUninitialize();
    }

    fn run_as(path: &std::path::Path, arguments: &str) -> io::Result<()> {
        let wide = |text: &OsStr| text.encode_wide().chain(Some(0)).collect::<Vec<_>>();
        let verb = wide(OsStr::new("runas"));
        let file = wide(path.as_os_str());
        let parameters = wide(OsStr::new(arguments));
        let directory = wide(path.parent().unwrap_or(path).as_os_str());
        let mut info: ShellExecuteInfo = unsafe { std::mem::zeroed() };
        info.size = std::mem::size_of::<ShellExecuteInfo>() as u32;
        info.mask = 0x0000_0100; // SEE_MASK_NOASYNC
        info.verb = verb.as_ptr();
        info.file = file.as_ptr();
        info.parameters = parameters.as_ptr();
        info.directory = directory.as_ptr();
        info.show = 1; // SW_SHOWNORMAL
        let com = unsafe { CoInitializeEx(std::ptr::null_mut(), 0x2 | 0x4) };
        let result = if unsafe { ShellExecuteExW(&mut info) } == 0 {
            Err(io::Error::last_os_error())
        } else {
            Ok(())
        };
        if com >= 0 {
            unsafe { CoUninitialize() };
        }
        result
    }
}

#[cfg(windows)]
pub use windows::{is_worker, report_log, request, run, spawn, start_game, Route, MODE};

#[cfg(test)]
mod tests {
    use super::*;
    use super::report_channel::{authenticate, read_report};
    use std::cell::Cell;
    use std::io::Write;
    use std::net::{TcpListener, TcpStream};
    use std::time::Duration;

    fn launcher_sockets() -> (TcpStream, TcpStream) {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let worker = TcpStream::connect(listener.local_addr().unwrap()).unwrap();
        let (reports, _) = listener.accept().unwrap();
        // Exercise the WinSock inheritance case on every platform.
        reports.set_nonblocking(true).unwrap();
        (worker, reports)
    }

    #[test]
    fn delayed_start_on_nonblocking_accept_is_not_a_closed_launcher() {
        let (mut worker, reports) = launcher_sockets();
        worker.write_all(b"[11,22]\n").unwrap();
        let mut reader = authenticate(reports, |line| line == "[11,22]\n").unwrap();
        assert_eq!(reader.get_ref().read_timeout().unwrap(), None);
        let writer = std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(80));
            worker.write_all(b"{\"Started\":").unwrap();
            std::thread::sleep(Duration::from_millis(20));
            worker.write_all(b"777}\n").unwrap();
        });
        let mut line = String::new();
        assert!(read_report(&mut reader, &mut line).unwrap());
        assert_eq!(line, "{\"Started\":777}\n");
        writer.join().unwrap();
        assert!(!read_report(&mut reader, &mut line).unwrap());
    }

    #[test]
    fn launch_failure_buffered_with_token_is_preserved() {
        let (mut worker, reports) = launcher_sockets();
        let failure = "{\"Log\":{\"kind\":\"error\",\"message\":\"launch failed\"}}\n";
        worker.write_all(format!("[1,2]\n{failure}").as_bytes()).unwrap();
        drop(worker);
        let mut reader = authenticate(reports, |line| line == "[1,2]\n").unwrap();
        let mut line = String::new();
        assert!(read_report(&mut reader, &mut line).unwrap());
        assert_eq!(line, failure);
        assert!(!read_report(&mut reader, &mut line).unwrap());
    }

    #[test]
    fn mismatched_launcher_token_is_rejected() {
        let (mut worker, reports) = launcher_sockets();
        worker.write_all(b"[1,2]\n{\"Started\":123}\n").unwrap();
        assert_eq!(authenticate(reports, |line| line == "[2,1]\n").unwrap_err().kind(),
                   io::ErrorKind::PermissionDenied);
    }

    #[test]
    fn partial_and_oversized_reports_are_not_clean_eof() {
        let mut line = String::new();
        let mut partial = &b"{\"Started\":1}"[..];
        assert_eq!(read_report(&mut partial, &mut line).unwrap_err().kind(), io::ErrorKind::UnexpectedEof);
        let oversized = vec![b'x'; 64 * 1024];
        assert_eq!(read_report(&mut oversized.as_slice(), &mut line).unwrap_err().kind(), io::ErrorKind::InvalidData);
    }

    #[test]
    fn one_elevation_retry_for_any_game_command_on_740() {
        let calls = Cell::new(0);
        let result = start::<u32>(|| Err(io::Error::from_raw_os_error(740)), || {
            calls.set(calls.get() + 1);
            Ok(())
        });
        assert_eq!(result, Ok(Started::Elevated));
        assert_eq!(calls.get(), 1);
    }

    #[test]
    fn native_success_and_unrelated_errors_do_not_request_elevation() {
        assert_eq!(start(|| Ok(42), || panic!("unexpected UAC")), Ok(Started::Native(42)));
        for code in [2, 5, 1223] {
            assert!(start::<u32>(|| Err(io::Error::from_raw_os_error(code)), || panic!("unexpected UAC")).is_err());
        }
    }

    #[test]
    fn cancellation_is_returned_without_relaunching() {
        assert_eq!(
            start::<u32>(|| Err(io::Error::from_raw_os_error(740)), || Err("UAC cancelled".into())),
            Err("UAC cancelled".into()),
        );
    }
}
