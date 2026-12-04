//! One read-only HTTPS request before auto-join; no PowerShell process and no
//! dependency on the Screen Mirror heartbeat client.
pub fn get_room(code: &str) -> Result<Option<String>, String> {
    // Named dedicated rooms live in the helper relay, not the DOSBox/IPX SQL namespace.
    if code == "TERRARIA" { return Ok(None); }
    if code.len() != 6 || !code.bytes().all(|c| c.is_ascii_alphanumeric()) {
        return Err("Invalid room code for web lookup.".into());
    }
    platform::get(&format!("/ab/api/room_get.php?code={code}"))
}
#[cfg(not(windows))]
mod platform {
    pub fn get(_: &str) -> Result<Option<String>, String> { Err("Web room lookup requires Windows.".into()) }
}
#[cfg(windows)]
mod platform {
    use std::{ffi::c_void, io, ptr, time::{Duration, Instant}};
    type Handle = *mut c_void;
    #[link(name = "winhttp")]
    extern "system" {
        fn WinHttpOpen(agent: *const u16, access: u32, proxy: *const u16, bypass: *const u16, flags: u32) -> Handle;
        fn WinHttpConnect(session: Handle, host: *const u16, port: u16, reserved: u32) -> Handle;
        fn WinHttpSetTimeouts(handle: Handle, resolve: i32, connect: i32, send: i32, receive: i32) -> i32;
        fn WinHttpOpenRequest(connect: Handle, verb: *const u16, path: *const u16, version: *const u16, referer: *const u16, accept: *const *const u16, flags: u32) -> Handle;
        fn WinHttpSetOption(request: Handle, option: u32, buffer: *mut c_void, length: u32) -> i32;
        fn WinHttpSendRequest(request: Handle, headers: *const u16, header_length: u32, body: *const c_void, body_length: u32, total_length: u32, context: usize) -> i32;
        fn WinHttpReceiveResponse(request: Handle, reserved: *mut c_void) -> i32;
        fn WinHttpQueryHeaders(request: Handle, level: u32, name: *const u16, buffer: *mut c_void, length: *mut u32, index: *mut u32) -> i32;
        fn WinHttpReadData(request: Handle, buffer: *mut c_void, count: u32, read: *mut u32) -> i32;
        fn WinHttpCloseHandle(handle: Handle) -> i32;
    }
    fn wide(s: &str) -> Vec<u16> { s.encode_utf16().chain(Some(0)).collect() }
    fn error(action: &str) -> String { format!("Room lookup HTTPS {action} failed: {}", io::Error::last_os_error()) }
    struct Owned(Handle);
    impl Owned {
        fn checked(handle: Handle, action: &str) -> Result<Self, String> { if handle.is_null() { Err(error(action)) } else { Ok(Self(handle)) } }
    }
    impl Drop for Owned { fn drop(&mut self) { unsafe { WinHttpCloseHandle(self.0); } } }
    pub fn get(path: &str) -> Result<Option<String>, String> {
        let agent = wide("GameNetworkHelper/0.7.081 room-lookup");
        let session = Owned::checked(unsafe { WinHttpOpen(agent.as_ptr(), 4, ptr::null(), ptr::null(), 0) }, "session")?;
        if unsafe { WinHttpSetTimeouts(session.0, 3000, 3000, 3000, 3000) } == 0 { return Err(error("timeouts")); }
        let host = wide("www.siljo-planet.net");
        let connect = Owned::checked(unsafe { WinHttpConnect(session.0, host.as_ptr(), 443, 0) }, "connect")?;
        let verb = wide("GET");let path = wide(path);
        let request = Owned::checked(unsafe { WinHttpOpenRequest(connect.0, verb.as_ptr(), path.as_ptr(), ptr::null(), ptr::null(), ptr::null(), 0x00800000) }, "request")?;
        let mut disable = 2u32; // Keep the default TLS checks and disable redirects.
        if unsafe { WinHttpSetOption(request.0, 63, &mut disable as *mut _ as *mut c_void, 4) } == 0 { return Err(error("redirect policy")); }
        if unsafe { WinHttpSendRequest(request.0, ptr::null(), 0, ptr::null(), 0, 0, 0) } == 0 { return Err(error("send")); }
        if unsafe { WinHttpReceiveResponse(request.0, ptr::null_mut()) } == 0 { return Err(error("receive")); }
        let mut status = 0u32;let mut length = 4u32;
        if unsafe { WinHttpQueryHeaders(request.0, 19 | 0x20000000, ptr::null(), &mut status as *mut _ as *mut c_void, &mut length, ptr::null_mut()) } == 0 { return Err(error("HTTP status")); }
        if status == 404 { return Ok(None); }
        if status != 200 { return Err(format!("Web lobby room lookup returned HTTP {status}.")); }
        let deadline = Instant::now() + Duration::from_secs(6);
        let mut body = Vec::new();let mut chunk = [0u8;4096];
        loop {
            if Instant::now() >= deadline { return Err("Web room lookup response timed out.".into()); }
            let mut read = 0u32;
            if unsafe { WinHttpReadData(request.0, chunk.as_mut_ptr() as *mut c_void, chunk.len() as u32, &mut read) } == 0 { return Err(error("response body")); }
            if read == 0 { break; }
            if read as usize > chunk.len() || body.len() + read as usize > 65536 { return Err("Web room lookup response exceeds 64 KiB.".into()); }
            body.extend_from_slice(&chunk[..read as usize]);
        }
        String::from_utf8(body).map(Some).map_err(|_| "Web room lookup returned invalid UTF-8.".into())
    }
}
