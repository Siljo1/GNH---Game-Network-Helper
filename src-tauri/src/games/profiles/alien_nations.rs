//! Isolated Alien Nations profile; native ports are grounded in the supplied captures.
use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "alien_nations";
pub fn is_game_name(name: &str) -> bool { name.trim() == "Alien Nations" }
// Enumeration callbacks and new player channels can fail independently of
// an already admitted session. Keep their reason in the log without marking
// the still-running room/transport as a fatal bridge failure.
pub fn channel_failure_kind(name: &str) -> &'static str {
    if is_game_name(name) { "channel-warning" } else { "error" }
}
pub const SPEC: GameSpec = GameSpec { id: GameId::AlienNations, profile: PROFILE, policy: GamePolicy::GENERIC };
pub const DIRECTPLAY_POLICY: crate::games::DirectPlayProfilePolicy = crate::games::DirectPlayProfilePolicy {
    sanitize_public_wan_sockaddr: true, preserve_enum_reply_sockaddr: false,
    rewrite_nested_winsock_spdata: true, virtual_tcp_identity: false, virtual_udp_identity: false,
    parallel_reverse_callbacks: false, callback_history_fallback: false,
    logical_service_port: 2400, reverse_callback_source_port: 2400,
};

// The native capture has HOST TCP 2347 / UDP 2351 and JOIN TCP 2382 / UDP
// 2305, but outgoing UDP uses separate ephemeral sockets. Read each endpoint's
// listening UDP port from its own DirectPlay SPData before it is virtualized.
fn local_udp_port(message: &[u8]) -> Option<u16> {
    if message.len() < 60 || message.get(4..6) != Some(&[2,0][..])
        || message.get(20..24) != Some(&b"play"[..])
        || !matches!(crate::directplay_header_command(message,20),Some(0x0013 | 0x0015 | 0x0029)) { return None; }
    let tcp = u16::from_be_bytes([message[6],message[7]]);
    if !(2300..=2400).contains(&tcp) { return None; }
    let mut found = None;
    for at in 28..=message.len()-32 {
        let pair = &message[at..at+32];
        if pair[..2] != [2,0] || pair[16..18] != [2,0]
            || u16::from_be_bytes([pair[2],pair[3]]) != tcp
            || pair[8..16].iter().chain(pair[24..32].iter()).any(|byte|*byte!=0) { continue; }
        let udp = u16::from_be_bytes([pair[18],pair[19]]);
        if !(2300..=2400).contains(&udp) { continue; }
        if found.is_some_and(|known|known!=udp) { return None; }
        found = Some(udp);
    }
    found
}

pub fn observe_local_udp_port(pending: &mut Vec<u8>, bytes: &[u8]) -> Option<u16> {
    if pending.len().saturating_add(bytes.len()) > 512*1024 { pending.clear(); return None; }
    pending.extend_from_slice(bytes);
    let mut result = None;
    while pending.len() >= 4 {
        let Some(size) = crate::directplay_tcp_message_size(pending) else { pending.clear(); break; };
        if pending.len() < size { break; }
        result = local_udp_port(&pending[..size]).or(result);
        pending.drain(..size);
    }
    result
}

/// Learn HOST's native listener from its own enumeration reply before the
/// remote helper replaces that address with :2400. A sequential scan may
/// spend its entire timeout on closed ports before reaching e.g. :2393.
pub fn observe_host_tcp_port(pending: &mut Vec<u8>, bytes: &[u8]) -> Option<u16> {
    if pending.len().saturating_add(bytes.len()) > 512*1024 { pending.clear(); return None; }
    pending.extend_from_slice(bytes);
    let mut result = None;
    while pending.len() >= 4 {
        let Some(size) = crate::directplay_tcp_message_size(pending) else { pending.clear(); break; };
        if pending.len() < size { break; }
        let message = &pending[..size];
        if message.len() >= 28 && message.get(4..6) == Some(&[2,0][..])
            && message.get(20..24) == Some(&b"play"[..])
            && crate::directplay_header_command(message,20) == Some(1) {
            let port = u16::from_be_bytes([message[6],message[7]]);
            if (2300..2400).contains(&port) { result = Some(port); }
        }
        pending.drain(..size);
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;
    fn frame(tcp:u16,udp:u16,command:u16)->Vec<u8> {
        let mut bytes=vec![0;396];bytes[..4].copy_from_slice(&(0xfab0_0000_u32|396).to_le_bytes());
        bytes[4..6].copy_from_slice(&[2,0]);bytes[6..8].copy_from_slice(&tcp.to_be_bytes());
        bytes[20..24].copy_from_slice(b"play");bytes[24..26].copy_from_slice(&command.to_le_bytes());bytes[26..28].copy_from_slice(&14_u16.to_le_bytes());
        // The native SUPERENUM record is not word-aligned (also seen at 185).
        for (at,port) in [(238,tcp),(254,udp)] {bytes[at..at+2].copy_from_slice(&[2,0]);bytes[at+2..at+4].copy_from_slice(&port.to_be_bytes());}
        bytes
    }
    #[test] fn enumeration_finds_a_high_native_host_listener_across_tcp_splits() {
        let mut reply=frame(2393,2351,1);reply.truncate(140);
        reply[..4].copy_from_slice(&(0xfab0_0000_u32|140).to_le_bytes());
        for cut in 0..reply.len() {
            let mut pending=Vec::new();assert_eq!(observe_host_tcp_port(&mut pending,&reply[..cut]),None);
            assert_eq!(observe_host_tcp_port(&mut pending,&reply[cut..]),Some(2393));assert!(pending.is_empty());
        }
        assert_eq!(observe_host_tcp_port(&mut Vec::new(),&frame(2393,2351,0x15)),None);
        assert_eq!(observe_host_tcp_port(&mut Vec::new(),&frame(2400,2351,1)),None);
        assert_eq!(observe_host_tcp_port(&mut Vec::new(),&frame(47624,2351,1)),None);
    }
    #[test] fn listening_udp_is_independent_of_tcp_and_ephemeral_senders() {
        for (tcp,udp,command) in [(2347,2351,0x0029),(2382,2305,0x0015),(2382,2305,0x0013)] {
            let bytes=frame(tcp,udp,command);
            for cut in 0..bytes.len() {
                let mut pending=Vec::new();assert_eq!(observe_local_udp_port(&mut pending,&bytes[..cut]),None);
                assert_eq!(observe_local_udp_port(&mut pending,&bytes[cut..]),Some(udp));assert!(pending.is_empty());
            }
            assert_eq!(local_udp_port(&bytes),Some(udp));
        }
    }
    #[test] fn unrelated_records_truncated_packets_and_ambiguous_ports_are_not_guessed() {
        assert_eq!(local_udp_port(&frame(2347,2351,1)),None);
        assert_eq!(local_udp_port(&frame(2347,47624,0x29)),None);
        let original=frame(2347,2351,0x29);
        for cut in 0..270 {assert_eq!(local_udp_port(&original[..cut]),None);}
        let mut bad=original.clone();bad[240..242].copy_from_slice(&2382_u16.to_be_bytes());assert_eq!(local_udp_port(&bad),None);
        let mut bad=original.clone();bad[270..302].copy_from_slice(&original[238..270]);bad[288..290].copy_from_slice(&2352_u16.to_be_bytes());assert_eq!(local_udp_port(&bad),None);
    }
}
