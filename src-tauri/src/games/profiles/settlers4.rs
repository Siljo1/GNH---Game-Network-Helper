//! Gold Edition direct-address profile. Confirmed in a two-PC GNH session.
//!
//! Native capture confirms an ephemeral UDP sender and a fixed :3105 receiver
//! on each PC. Isolate the selected native adapter's bind(:0/:3105) calls so
//! helper/game injection stays within loopback on Windows in both directions.
//! Keep S4's advertised self IP identical to the peer IP seen by the other PC.
//! The legacy secondary :3000 preset remains available for later game phases.

use crate::games::{GameId, GamePolicy, GameSpec};
use std::collections::HashMap;
use std::net::Ipv4Addr;
use std::sync::atomic::{AtomicU32, Ordering};

pub const PROFILE: &str = "settlers4";
pub const ROUTE_PORT: u16 = 3105;
pub const SECONDARY_PORT: u16 = 3000;
pub const NAME: &str = "The Settlers IV: Gold Edition";
// S4 explicitly discards 127.0.0.1 while enumerating its own interfaces.
// Reserve it for the JOIN helper; use an address S4 retains for the HOST.
pub const HOST_GAME_IP: Ipv4Addr = Ipv4Addr::new(127, 0, 0, 10);
static ACTIVE_GAME_IP: AtomicU32 = AtomicU32::new(0);

/// The native-address bind hook applies to TCP as well as UDP :3105. Keep
/// optional TCP injection on that same game identity. The legacy :3000 socket
/// is not rewritten by that hook and retains its configured local target.
pub fn host_tcp_ip(game_name: &str, configured: Ipv4Addr, port: u16) -> Ipv4Addr {
    if game_name.trim().eq_ignore_ascii_case(NAME) && port == ROUTE_PORT {
        HOST_GAME_IP
    } else {
        configured
    }
}

/// TCP and UDP encode the same JOIN identity. Present one peer address to the
/// game on both transports instead of making a TCP peer look like the HOST.
pub fn host_tcp_source(game_name: &str, port: u16, peer_id: u32) -> Option<Ipv4Addr> {
    if game_name.trim().eq_ignore_ascii_case(NAME) && port == ROUTE_PORT && peer_id != 0 {
        Some(game_bind_ip(false, peer_id))
    } else {
        None
    }
}

pub fn game_bind_ip(is_host: bool, channel: u32) -> Ipv4Addr {
    if is_host { return HOST_GAME_IP; }
    // The JOIN and HOST must independently derive the same JOIN identity.
    // Keep JOINs in 127.128.0.0/9, away from the HOST and helper listeners.
    let mixed = channel ^ (channel >> 23);
    Ipv4Addr::new(127, 128 | ((mixed >> 16) as u8 & 127), (mixed >> 8) as u8, mixed as u8)
}

pub fn set_active_game_ip(ip: Option<Ipv4Addr>) {
    ACTIVE_GAME_IP.store(ip.map(u32::from).unwrap_or(0), Ordering::SeqCst);
}

pub fn active_game_ip() -> Option<Ipv4Addr> {
    match ACTIVE_GAME_IP.load(Ordering::SeqCst) {
        0 => None,
        value => Some(Ipv4Addr::from(value)),
    }
}

#[cfg(test)]
mod tcp_target_tests {
    use super::*;
    use std::net::{TcpListener, TcpStream, SocketAddr};
    use std::time::Duration;

    #[test]
    fn tcp_matches_the_isolated_3105_bind_without_moving_legacy_3000() {
        let native = Ipv4Addr::new(192,0,2,10);
        assert_eq!(host_tcp_ip(NAME,native,ROUTE_PORT),HOST_GAME_IP);
        assert_eq!(host_tcp_ip(NAME,native,SECONDARY_PORT),native);
        assert_eq!(host_tcp_ip("Another game",native,ROUTE_PORT),native);
        assert_eq!(host_tcp_source(NAME,ROUTE_PORT,12345),Some(game_bind_ip(false,12345)));
        assert_eq!(host_tcp_source(NAME,SECONDARY_PORT,12345),None);
        assert_eq!(host_tcp_source("Another game",ROUTE_PORT,12345),None);
        assert_eq!(host_tcp_source(NAME,ROUTE_PORT,0),None);
        let server = TcpListener::bind((HOST_GAME_IP,ROUTE_PORT)).unwrap();
        let target = SocketAddr::from((host_tcp_ip(NAME,native,ROUTE_PORT),ROUTE_PORT));
        let client = TcpStream::connect_timeout(&target,Duration::from_secs(2)).unwrap();
        let (accepted,_) = server.accept().unwrap();
        assert_eq!(client.peer_addr().unwrap().ip(),HOST_GAME_IP);
        assert_eq!(accepted.local_addr().unwrap().ip(),HOST_GAME_IP);
    }
}

/// x86 stdcall bind wrapper for S4_Main.exe's selected native adapter only.
/// Preserve the native fixed/ephemeral port and caller-owned sockaddr. Both
/// S4 LAN receive :3105 and send :0 sockets need the same loopback interface.
pub fn make_bind_stub(
    original_bind: u32,
    native_ip: Ipv4Addr,
    game_ip: Ipv4Addr,
    telemetry: u32,
) -> Result<Vec<u8>, String> {
    fn jcc(code: &mut Vec<u8>, condition: u8) -> usize {
        let pos = code.len();
        code.extend_from_slice(&[0x0F, condition, 0, 0, 0, 0]);
        pos
    }
    fn patch(code: &mut [u8], pos: usize, target: usize) {
        let delta = (target as i32) - (pos as i32 + 6);
        code[pos + 2..pos + 6].copy_from_slice(&delta.to_le_bytes());
    }
    fn call_bind(code: &mut Vec<u8>, original: u32) {
        code.push(0xB8);
        code.extend_from_slice(&original.to_le_bytes());
        code.extend_from_slice(&[0xFF, 0xD0, 0x8B, 0xE5, 0x5D, 0xC2, 0x0C, 0]);
    }
    if !game_ip.is_loopback() || native_ip.is_loopback() || native_ip.is_unspecified() {
        return Err("Settlers IV bind isolation requires a native adapter and a loopback game address.".to_string());
    }
    let mut code = Vec::with_capacity(192);
    let mut exits = Vec::new();
    code.extend_from_slice(&[0x55, 0x8B, 0xEC, 0x83, 0xEC, 0x10]);
    code.extend_from_slice(&[0x8B, 0x45, 0x0C, 0x85, 0xC0]);
    exits.push(jcc(&mut code, 0x84)); // null name
    code.extend_from_slice(&[0x83, 0x7D, 0x10, 0x10]);
    exits.push(jcc(&mut code, 0x8C)); // signed namelen < 16
    code.extend_from_slice(&[0x66, 0x83, 0x38, 0x02]);
    exits.push(jcc(&mut code, 0x85)); // not AF_INET
    code.extend_from_slice(&[0x81, 0x78, 0x04]);
    code.extend_from_slice(&native_ip.octets());
    exits.push(jcc(&mut code, 0x85)); // another adapter / INADDR_ANY
    code.extend_from_slice(&[0x66, 0x83, 0x78, 0x02, 0]);
    let ephemeral = jcc(&mut code, 0x84);
    code.extend_from_slice(&[0x66, 0x81, 0x78, 0x02]);
    code.extend_from_slice(&ROUTE_PORT.to_be_bytes());
    exits.push(jcc(&mut code, 0x85)); // neither :0 nor :3105
    let rewrite = code.len();
    code.extend_from_slice(&[0xF0, 0xFF, 0x05]);
    code.extend_from_slice(&telemetry.to_le_bytes());
    code.extend_from_slice(&[0x8B, 0x10, 0x89, 0x55, 0xF0]);
    code.extend_from_slice(&[0xC7, 0x45, 0xF4]);
    code.extend_from_slice(&game_ip.octets());
    code.extend_from_slice(&[0x8B, 0x50, 0x08, 0x89, 0x55, 0xF8]);
    code.extend_from_slice(&[0x8B, 0x50, 0x0C, 0x89, 0x55, 0xFC]);
    code.extend_from_slice(&[0xFF, 0x75, 0x10, 0x8D, 0x55, 0xF0, 0x52, 0xFF, 0x75, 0x08]);
    call_bind(&mut code, original_bind);
    let original = code.len();
    for arg in [0x10_u8, 0x0C, 0x08] { code.extend_from_slice(&[0xFF, 0x75, arg]); }
    call_bind(&mut code, original_bind);
    for exit in exits { patch(&mut code, exit, original); }
    patch(&mut code, ephemeral, rewrite);
    Ok(code)
}

/// S4 resolves LAN Winsock functions dynamically. Wrap only S4_Main.exe's
/// GetProcAddress IAT, and substitute only the two exact WS2_32 exports.
/// The system API and other modules remain untouched.
pub fn make_resolver_stub(original_get_proc: u32, winsock_module: u32, original_bind: u32, bind_stub: u32, original_lookup: u32, lookup_stub: u32) -> Vec<u8> {
    let mut code = vec![0x55, 0x8B, 0xEC, 0xFF, 0x75, 0x0C, 0xFF, 0x75, 0x08, 0xB8];
    code.extend_from_slice(&original_get_proc.to_le_bytes());
    code.extend_from_slice(&[0xFF, 0xD0, 0x81, 0x7D, 0x08]);
    code.extend_from_slice(&winsock_module.to_le_bytes());
    let wrong_module = code.len(); code.extend_from_slice(&[0x75, 0]);
    code.push(0x3D);
    code.extend_from_slice(&original_bind.to_le_bytes());
    let try_lookup = code.len(); code.extend_from_slice(&[0x75, 0]);
    code.push(0xB8); code.extend_from_slice(&bind_stub.to_le_bytes());
    let bind_done = code.len(); code.extend_from_slice(&[0xEB, 0]);
    let lookup = code.len();
    code.push(0x3D); code.extend_from_slice(&original_lookup.to_le_bytes());
    let wrong_function = code.len(); code.extend_from_slice(&[0x75, 0]);
    code.push(0xB8); code.extend_from_slice(&lookup_stub.to_le_bytes());
    let done = code.len();
    code.extend_from_slice(&[0x8B, 0xE5, 0x5D, 0xC2, 0x08, 0]);
    for jump in [wrong_function, wrong_module, bind_done] { code[jump + 1] = (done - jump - 2) as u8; }
    code[try_lookup + 1] = (lookup - try_lookup - 2) as u8;
    code
}

/// Only the verified S4 LAN gethostbyname(gethostname()) call may see this
/// private hostent. Preserve Winsock-owned memory and all other DNS results.
/// The selected adapter must actually occur in the original IPv4 address list.
pub fn make_self_lookup_stub(original_lookup: u32, return_address: u32, native_ip: Ipv4Addr, hostent: u32, telemetry: u32) -> Vec<u8> {
    fn jump(code: &mut Vec<u8>, condition: u8) -> usize {
        let pos = code.len(); code.extend_from_slice(&[0x0F, condition, 0, 0, 0, 0]); pos
    }
    fn patch(code: &mut [u8], pos: usize, target: usize) {
        let delta = target as i32 - pos as i32 - 6;
        code[pos + 2..pos + 6].copy_from_slice(&delta.to_le_bytes());
    }
    let mut code = vec![0x55, 0x8B, 0xEC, 0xFF, 0x75, 0x08, 0xB8];
    code.extend_from_slice(&original_lookup.to_le_bytes());
    code.extend_from_slice(&[0xFF, 0xD0, 0x85, 0xC0]);
    let mut exits = vec![jump(&mut code, 0x84)];
    code.extend_from_slice(&[0x81, 0x7D, 0x04]); code.extend_from_slice(&return_address.to_le_bytes());
    exits.push(jump(&mut code, 0x85));
    code.extend_from_slice(&[0x66, 0x83, 0x78, 0x08, 0x02]);
    exits.push(jump(&mut code, 0x85));
    code.extend_from_slice(&[0x66, 0x83, 0x78, 0x0A, 0x04]);
    exits.push(jump(&mut code, 0x85));
    code.extend_from_slice(&[0x8B, 0x50, 0x0C, 0x85, 0xD2]);
    exits.push(jump(&mut code, 0x84));
    // At most 32 addresses: the native S4 enumeration uses the same bound.
    code.push(0x51); // save loop bound separately; API return remains in EAX
    code.push(0xB9); code.extend_from_slice(&32_u32.to_le_bytes());
    let scan = code.len();
    code.extend_from_slice(&[0x83, 0x3A, 0]);
    let no_address = jump(&mut code, 0x84);
    code.push(0x50); // preserve original hostent while inspecting this IP
    code.extend_from_slice(&[0x8B, 0x02, 0x81, 0x38]); code.extend_from_slice(&native_ip.octets());
    code.push(0x58); // POP preserves CMP flags
    let matched = jump(&mut code, 0x84);
    code.extend_from_slice(&[0x83, 0xC2, 0x04, 0x49]);
    let again = jump(&mut code, 0x85);
    let exhausted = code.len();
    code.push(0x59);
    let no_match = code.len(); code.extend_from_slice(&[0xE9, 0, 0, 0, 0]);
    let rewrite = code.len();
    code.push(0x59);
    code.extend_from_slice(&[0x8B, 0x10, 0x89, 0x15]); code.extend_from_slice(&hostent.to_le_bytes());
    code.extend_from_slice(&[0x8B, 0x50, 0x04, 0x89, 0x15]); code.extend_from_slice(&(hostent + 4).to_le_bytes());
    code.extend_from_slice(&[0xF0, 0xFF, 0x05]); code.extend_from_slice(&telemetry.to_le_bytes());
    code.push(0xB8); code.extend_from_slice(&hostent.to_le_bytes());
    let done = code.len();
    code.extend_from_slice(&[0x8B, 0xE5, 0x5D, 0xC2, 0x04, 0]);
    for exit in exits { patch(&mut code, exit, done); }
    patch(&mut code, no_address, exhausted);
    patch(&mut code, matched, rewrite);
    patch(&mut code, again, scan);
    let delta = done as i32 - no_match as i32 - 5;
    code[no_match + 1..no_match + 5].copy_from_slice(&delta.to_le_bytes());
    code
}

pub fn host_proxy_ip(peers: &HashMap<u32, Ipv4Addr>, channel: u32) -> Option<Ipv4Addr> {
    peers.get(&channel).copied().or_else(|| {
        let candidate = game_bind_ip(false, channel);
        // Never resolve a rare folded-ID collision by choosing another alias:
        // that would disagree with the address already advertised by this JOIN.
        if peers.values().any(|used| *used == candidate) { None } else { Some(candidate) }
    })
}

pub const SPEC: GameSpec = GameSpec {
    id: GameId::Settlers4,
    profile: PROFILE,
    policy: GamePolicy {
        exact_udp_local_ports: true,
        ..GamePolicy::GENERIC
    },
};

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fixed_reply_port_peers_have_distinct_stable_addresses() {
        let mut peers = HashMap::new();
        for channel in 1..=253 {
            let ip = host_proxy_ip(&peers, channel).unwrap();
            assert!(ip.is_loopback());
            assert_eq!(ip, game_bind_ip(false, channel));
            assert_ne!(ip, HOST_GAME_IP);
            assert!(!peers.values().any(|current| *current == ip));
            peers.insert(channel, ip);
            assert_eq!(host_proxy_ip(&peers, channel), Some(ip));
        }
        let collision = (1 << 23) | 5;
        assert_eq!(game_bind_ip(false, collision), game_bind_ip(false, 4));
        assert_eq!(host_proxy_ip(&peers, collision), None);
    }
}
