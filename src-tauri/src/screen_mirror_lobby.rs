//! Screen Mirror HOST heartbeat/close only. Retains HTTPS form/auth semantics
//! without starting PowerShell while the game runs. Other lobby modes are unchanged.
pub struct HostLobby { client: Option<platform::Client> }
impl HostLobby {
    pub fn new() -> Self { Self { client: None } }
    pub fn post(&mut self, endpoint: &str, code: &str, secret: &str) -> Result<(), String> {
        let (path, body) = form(endpoint, code, secret)?;
        if self.client.is_none() { self.client = Some(platform::Client::new()?); }
        let result = self.client.as_mut().unwrap().post(&path, &body);
        if result.is_err() { self.client = None; }
        result
    }
}
fn encode(value: &str) -> String {
    let mut out = String::new();
    const HEX: &[u8] = b"0123456789ABCDEF";
    for byte in value.bytes() {
        if byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.' | b'~') { out.push(byte as char); }
        else { out.push('%'); out.push(HEX[(byte >> 4) as usize] as char); out.push(HEX[(byte & 15) as usize] as char); }
    }
    out
}
fn form(endpoint: &str, code: &str, secret: &str) -> Result<(String, Vec<u8>), String> {
    if !matches!(endpoint, "room_heartbeat.php" | "room_close.php") { return Err("Unsupported Screen Mirror HOST endpoint.".into()); }
    if code.len() != 6 || !code.bytes().all(|b| b.is_ascii_alphanumeric()) || secret.is_empty() { return Err("Incomplete Screen Mirror HOST room credentials.".into()); }
    let mut body = format!("code={}&secret={}", encode(code), encode(secret));
    if endpoint == "room_heartbeat.php" { body.push_str("&status=open"); }
    Ok((format!("/ab/api/{endpoint}"), body.into_bytes()))
}
#[cfg(not(windows))]
mod platform {
    pub struct Client;
    impl Client {
        pub fn new() -> Result<Self, String> { Err("Screen Mirror native HTTPS lobby requires Windows.".into()) }
        pub fn post(&mut self, _: &str, _: &[u8]) -> Result<(), String> { Err("Screen Mirror native HTTPS lobby requires Windows.".into()) }
    }
}
#[cfg(windows)]
mod platform {
    use std::{ffi::c_void, io, ptr};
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
    fn wide(value: &str) -> Vec<u16> { value.encode_utf16().chain(Some(0)).collect() }
    fn error(action: &str) -> String { format!("Screen Mirror HTTPS {action} failed: {}", io::Error::last_os_error()) }
    struct Owned(Handle);
    impl Owned {
        fn checked(handle: Handle, action: &str) -> Result<Self, String> { if handle.is_null() { Err(error(action)) } else { Ok(Self(handle)) } }
    }
    impl Drop for Owned { fn drop(&mut self) { unsafe { WinHttpCloseHandle(self.0); } } }
    pub struct Client { connect: Owned, _session: Owned }
    impl Client {
        pub fn new() -> Result<Self, String> {
            // Automatic proxy uses the user's supported Windows proxy setup.
            // These synchronous calls run on the existing background lobby thread.
            let agent = wide("GameNetworkHelper/0.7.081");
            let session = Owned::checked(unsafe { WinHttpOpen(agent.as_ptr(), 4, ptr::null(), ptr::null(), 0) }, "session")?;
            if unsafe { WinHttpSetTimeouts(session.0, 3000, 3000, 3000, 3000) } == 0 { return Err(error("timeouts")); }
            let host = wide("www.siljo-planet.net");
            let connect = Owned::checked(unsafe { WinHttpConnect(session.0, host.as_ptr(), 443, 0) }, "connect")?;
            Ok(Self { connect, _session: session })
        }
        pub fn post(&mut self, path: &str, body: &[u8]) -> Result<(), String> {
            let verb = wide("POST"); let path = wide(path);
            let request = Owned::checked(unsafe { WinHttpOpenRequest(self.connect.0, verb.as_ptr(), path.as_ptr(), ptr::null(), ptr::null(), ptr::null(), 0x00800000) }, "request")?;
            // Never forward room credentials through an HTTP redirect. Default
            // WinHTTP TLS certificate and hostname verification remain enabled.
            let mut disable = 2u32; // WINHTTP_DISABLE_REDIRECTS
            if unsafe { WinHttpSetOption(request.0, 63, &mut disable as *mut _ as *mut c_void, 4) } == 0 { return Err(error("redirect policy")); }
            let headers = wide("Content-Type: application/x-www-form-urlencoded\r\n");
            let length = u32::try_from(body.len()).map_err(|_| "Screen Mirror HTTPS form is too large.")?;
            if unsafe { WinHttpSendRequest(request.0, headers.as_ptr(), (headers.len() - 1) as u32, body.as_ptr() as *const c_void, length, length, 0) } == 0 { return Err(error("send")); }
            if unsafe { WinHttpReceiveResponse(request.0, ptr::null_mut()) } == 0 { return Err(error("receive")); }
            let mut status = 0u32; let mut size = 4u32;
            if unsafe { WinHttpQueryHeaders(request.0, 19 | 0x20000000, ptr::null(), &mut status as *mut _ as *mut c_void, &mut size, ptr::null_mut()) } == 0 { return Err(error("HTTP status")); }
            if !(200..300).contains(&status) { return Err(format!("Screen Mirror HTTPS request returned HTTP {status}.")); }
            let mut total = 0usize; let mut chunk = [0u8; 4096];
            loop {
                let mut read = 0u32;
                if unsafe { WinHttpReadData(request.0, chunk.as_mut_ptr() as *mut c_void, chunk.len() as u32, &mut read) } == 0 { return Err(error("response body")); }
                if read == 0 { break; }
                if read as usize > chunk.len() { return Err("Screen Mirror HTTPS invalid read length.".into()); }
                total += read as usize;
                if total > 65536 { return Err("Screen Mirror HTTPS response exceeds 64 KiB.".into()); }
            }
            Ok(())
        }
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn heartbeat_and_close_preserve_api_form_semantics() {
        assert_eq!(form("room_heartbeat.php", "AB12CD", "x+& =č").unwrap(), ("/ab/api/room_heartbeat.php".into(), b"code=AB12CD&secret=x%2B%26%20%3D%C4%8D&status=open".to_vec()));
        assert_eq!(form("room_close.php", "AB12CD", "secret").unwrap().1, b"code=AB12CD&secret=secret");
    }
    #[test]
    fn endpoints_and_credentials_are_bounded_to_host_operations() {
        assert!(form("https://elsewhere.invalid", "AB12CD", "secret").is_err());
        assert!(form("room_close.php", "bad", "secret").is_err());
        assert!(form("room_close.php", "AB12CD", "").is_err());
        assert!(form("room_close.php", "AB&2CD", "secret").is_err());
    }
}
