//! Bundled chat window. Game transport and game files are independent of chat.
use serde::Serialize;
use std::sync::{atomic::{AtomicBool, AtomicUsize, Ordering}, Arc, Mutex};
use tauri::{AppHandle, Emitter, Manager, State, WebviewWindow, WebviewWindowBuilder, WebviewUrl};
use crate::chat_overlay_policy;
#[cfg(windows)]
#[path = "chat_overlay_hit_test.rs"]
mod hit_test;

const LABEL: &str = "chat-overlay";
const CHAT_URL: &str = "wss://www.siljo-planet.net/ws";

#[derive(Clone, Serialize)]
pub struct ChatSession {
    profile: String,
    room_code: String,
    wire_room: String,
    nick: String,
    url: String,
    hotkey_status: String,
    input_requested: bool,
}

#[derive(Default)]
pub struct ChatOverlayState {
    session: Mutex<Option<ChatSession>>,
    worker: Mutex<Option<HotkeyWorker>>,
    input_active: AtomicBool,
    previous_window: AtomicUsize,
}

struct HotkeyWorker { stop: Arc<AtomicBool>, thread: Option<std::thread::JoinHandle<()>> }
impl Drop for HotkeyWorker {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::SeqCst);
        // Never wait on a thread which may be dispatching a window operation
        // back to the UI thread. It unregisters its hotkey as it exits.
        let _ = self.thread.take();
    }
}

fn input_mode(app: &AppHandle, active: bool) -> Result<(), String> {
    let state = app.state::<ChatOverlayState>();
    let window = app.get_webview_window(LABEL).ok_or("Chat Overlay is closed.")?;
    if active {
        if !state.input_active.swap(true, Ordering::SeqCst) {
            state.previous_window.store(platform::foreground(), Ordering::SeqCst);
        }
        window.set_focusable(true).map_err(|e| e.to_string())?;
        window.set_ignore_cursor_events(false).map_err(|e| e.to_string())?;
        window.show().map_err(|e| e.to_string())?;
        let _ = window.unminimize();
        window.set_focus().map_err(|e| e.to_string())?;
    } else {
        window.set_ignore_cursor_events(true).map_err(|e| e.to_string())?;
        window.set_focusable(false).map_err(|e| e.to_string())?;
        if state.input_active.swap(false, Ordering::SeqCst) {
            platform::restore(state.previous_window.swap(0, Ordering::SeqCst));
        }
    }
    Ok(())
}

fn activate(app: &AppHandle) {
    if !app.state::<ChatOverlayState>().session.lock().map(|s| s.is_some()).unwrap_or(false) { return; }
    if input_mode(app, true).is_ok() {
        if let Some(window) = app.get_webview_window(LABEL) { let _ = window.emit("chat-open-input", ()); }
    }
}

pub fn shutdown(app: &AppHandle) {
    let _ = input_mode(app, false);
    let state = app.state::<ChatOverlayState>();
    if let Ok(mut worker) = state.worker.lock() { worker.take(); }
    if let Ok(mut session) = state.session.lock() { session.take(); }
    // Keep the window reusable: an asynchronously delivered Destroyed event
    // must not clear a newer room immediately after a rapid Stop/Start.
    if let Some(window) = app.get_webview_window(LABEL) {
        let _ = window.emit("chat-session-changed", ());
        let _ = window.hide();
    }
}

#[tauri::command]
pub fn chat_overlay_default_name() -> String {
    chat_overlay_policy::nickname(&std::env::var("USERNAME").unwrap_or_else(|_| "Player".into()))
}

// Async: Webview2 window creation can deadlock in a synchronous command.
#[tauri::command]
pub async fn configure_chat_overlay(app: AppHandle, profile: String, room: String, nick: String) -> Result<String, String> {
    let wire_room = chat_overlay_policy::wire_room(&profile, &room)?;
    let state = app.state::<ChatOverlayState>();
    let previous_status = state.session.lock().map_err(|_| "Chat session lock failed.")?
        .as_ref().map(|s| s.hotkey_status.clone()).unwrap_or_default();
    let session = ChatSession { profile, room_code: room.trim().to_ascii_uppercase(), wire_room,
        nick: chat_overlay_policy::nickname(&nick), url: CHAT_URL.into(), hotkey_status: previous_status, input_requested: false };
    let _ = input_mode(&app, false);
    *state.session.lock().map_err(|_| "Chat session lock failed.")? = Some(session);
    if app.get_webview_window(LABEL).is_none() {
        let built = WebviewWindowBuilder::new(&app, LABEL, WebviewUrl::App("chat-overlay/index.html".into()))
            .title("GNH Chat Overlay").inner_size(520.0, 320.0)
            .resizable(false).maximizable(false).decorations(false)
            .transparent(true).always_on_top(true).shadow(false)
            .skip_taskbar(false).focused(false).focusable(false).position(20.0, 20.0).build();
        let window = match built {
            Ok(window) => window,
            Err(error) => { state.session.lock().map_err(|_| "Chat session lock failed.")?.take(); return Err(error.to_string()); }
        };
        if let Err(error) = window.set_ignore_cursor_events(true) {
            shutdown(&app); return Err(error.to_string());
        }
        let handle = app.clone();
        window.on_window_event(move |event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = input_mode(&handle, false);
                if let Some(window) = handle.get_webview_window(LABEL) { let _ = window.hide(); }
            }
            if matches!(event, tauri::WindowEvent::Destroyed) {
                let state = handle.state::<ChatOverlayState>();
                if let Ok(mut worker) = state.worker.lock() { worker.take(); }
                if let Ok(mut session) = state.session.lock() { session.take(); }
                state.input_active.store(false, Ordering::SeqCst);
            }
        });
    }
    if state.worker.lock().map_err(|_| "Chat hotkey lock failed.")?.is_none() {
        let (worker, status) = platform::start(app.clone());
        *state.worker.lock().map_err(|_| "Chat hotkey lock failed.")? = worker;
        if let Some(session) = state.session.lock().map_err(|_| "Chat session lock failed.")?.as_mut() { session.hotkey_status = status; }
    }
    if let Some(window) = app.get_webview_window(LABEL) {
        let _ = window.set_ignore_cursor_events(true);
        let _ = window.show();
        let _ = window.emit("chat-session-changed", ());
    }
    Ok("Chat Overlay window ready; waiting for WebSocket room admission. Ctrl+Shift+Space opens chat.".into())
}

#[tauri::command]
pub fn set_chat_overlay_identity(app: AppHandle, window: WebviewWindow, room: String, nick: String) -> Result<(), String> {
    if window.label() != LABEL { return Err("This command belongs to the chat window.".into()); }
    let state = app.state::<ChatOverlayState>();
    let mut guard = state.session.lock().map_err(|_| "Chat session lock failed.")?;
    let session = guard.as_mut().ok_or("Start a GNH room before joining chat.")?;
    let code = chat_overlay_policy::wire_room(&session.profile, &room)?;
    session.room_code = code.clone(); session.wire_room = code;
    session.nick = chat_overlay_policy::nickname(&nick);
    let nick = session.nick.clone(); drop(guard);
    let _ = app.emit_to("main", "chat-overlay-name", nick);
    Ok(())
}

#[derive(Clone, Serialize)]
struct ChatStatus { room: String, status: String, detail: String }

#[tauri::command]
pub fn report_chat_overlay_status(app: AppHandle, window: WebviewWindow, room: String, status: String, detail: Option<String>) -> Result<(), String> {
    if window.label() != LABEL { return Err("This command belongs to the chat window.".into()); }
    let state = app.state::<ChatOverlayState>();
    let guard = state.session.lock().map_err(|_| "Chat session lock failed.")?;
    if guard.as_ref().map(|s| s.room_code.as_str()) != Some(room.as_str()) { return Ok(()); }
    let status: String = status.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '-').take(40).collect();
    let detail: String = detail.unwrap_or_default().chars().filter(|c| !c.is_control()).take(160).collect();
    drop(guard);
    app.emit_to("main", "chat-overlay-status", ChatStatus { room, status, detail }).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn chat_overlay_session(state: State<'_, ChatOverlayState>) -> Result<Option<ChatSession>, String> {
    let mut session = state.session.lock().map_err(|_| "Chat session lock failed.")?.clone();
    if let Some(session) = session.as_mut() { session.input_requested = state.input_active.load(Ordering::SeqCst); }
    Ok(session)
}

#[tauri::command]
pub fn chat_overlay_input(app: AppHandle, window: WebviewWindow, active: bool, restore_focus: Option<bool>) -> Result<(), String> {
    if window.label() != LABEL { return Err("This command belongs to the chat window.".into()); }
    if !active && restore_focus == Some(false) {
        app.state::<ChatOverlayState>().previous_window.store(0, Ordering::SeqCst);
    }
    input_mode(&app, active)
}

#[tauri::command]
pub fn hide_chat_overlay(app: AppHandle, window: WebviewWindow) -> Result<(), String> {
    if window.label() != LABEL { return Err("This command belongs to the chat window.".into()); }
    // Keep the session and shortcut so chat can be reopened without a main-window button.
    input_mode(&app, false)?;
    window.hide().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn stop_chat_overlay(app: AppHandle) { shutdown(&app); }

#[cfg(windows)]
mod platform {
    use super::*;
    use std::{ffi::c_void, time::Duration};
    #[repr(C)] struct Point { x: i32, y: i32 }
    #[repr(C)] struct Msg { hwnd: *mut c_void, message: u32, wparam: usize, lparam: isize, time: u32, pt: Point, private: u32 }
    #[link(name = "user32")]
    extern "system" {
        fn RegisterHotKey(hwnd: *mut c_void, id: i32, modifiers: u32, key: u32) -> i32;
        fn UnregisterHotKey(hwnd: *mut c_void, id: i32) -> i32;
        fn PeekMessageW(msg: *mut Msg, hwnd: *mut c_void, min: u32, max: u32, remove: u32) -> i32;
        fn GetForegroundWindow() -> *mut c_void;
        fn GetCursorPos(point: *mut Point) -> i32;
        fn SetForegroundWindow(hwnd: *mut c_void) -> i32;
        fn IsWindow(hwnd: *mut c_void) -> i32;
    }
    pub fn foreground() -> usize { unsafe { GetForegroundWindow() as usize } }
    pub fn restore(hwnd: usize) { unsafe { if hwnd != 0 && IsWindow(hwnd as *mut c_void) != 0 { SetForegroundWindow(hwnd as *mut c_void); } } }
    pub fn start(app: AppHandle) -> (Option<HotkeyWorker>, String) {
        let stop = Arc::new(AtomicBool::new(false)); let stopped = stop.clone();
        let (tx, rx) = std::sync::mpsc::sync_channel(1);
        let thread = std::thread::spawn(move || unsafe {
            const ID: i32 = 0x474e; const WM_HOTKEY: u32 = 0x0312;
            let mut registered = false;
            // A recently stopped room may still be releasing this same hotkey.
            for _ in 0..6 {
                if stopped.load(Ordering::SeqCst) { return; }
                if RegisterHotKey(std::ptr::null_mut(), ID, 0x4000 | 0x0002 | 0x0004, 0x20) != 0 { registered = true; break; }
                std::thread::sleep(Duration::from_millis(40));
            }
            if !registered {
                let _ = tx.send(format!("Ctrl+Shift+Space unavailable ({}). Close the other app using this shortcut, then toggle Use chat in GNH.", std::io::Error::last_os_error())); return;
            }
            let _ = tx.send("Ctrl+Shift+Space to chat".into());
            let mut msg: Msg = std::mem::zeroed();
            let mut last_passive_hit = None;
            while !stopped.load(Ordering::SeqCst) {
                while PeekMessageW(&mut msg, std::ptr::null_mut(), WM_HOTKEY, WM_HOTKEY, 1) != 0 {
                    if msg.wparam == ID as usize && !stopped.load(Ordering::SeqCst) { activate(&app); }
                }
                let state = app.state::<ChatOverlayState>();
                if state.input_active.load(Ordering::SeqCst) {
                    last_passive_hit = None;
                } else if let Some(window) = app.get_webview_window(LABEL).filter(|w| w.is_visible().unwrap_or(false)) {
                    let mut point = Point { x: 0, y: 0 };
                    if GetCursorPos(&mut point) != 0 {
                        if let (Ok(origin), Ok(size), Ok(scale)) = (window.inner_position(), window.inner_size(), window.scale_factor()) {
                            let hit = hit_test::close_button((point.x - origin.x) as f64 / scale,
                                (point.y - origin.y) as f64 / scale, size.width as f64 / scale);
                            if last_passive_hit != Some(hit) {
                                if window.set_ignore_cursor_events(!hit).is_ok() { last_passive_hit = Some(hit); }
                            }
                        }
                    }
                } else { last_passive_hit = None; }
                std::thread::sleep(Duration::from_millis(40));
            }
            UnregisterHotKey(std::ptr::null_mut(), ID);
        });
        let status = rx.recv_timeout(Duration::from_secs(3)).unwrap_or_else(|_| "Chat hotkey startup timed out; toggle Use chat in GNH to retry.".into());
        (Some(HotkeyWorker { stop, thread: Some(thread) }), status)
    }
}

#[cfg(not(windows))]
mod platform {
    use super::*;
    pub fn foreground() -> usize { 0 }
    pub fn restore(_: usize) {}
    pub fn start(_: AppHandle) -> (Option<HotkeyWorker>, String) { (None, "The global chat shortcut requires Windows.".into()) }
}
