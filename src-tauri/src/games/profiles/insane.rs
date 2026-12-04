//! Isolated profile for 1NSANE's original TCP/IP DirectPlay path.

use crate::games::{DirectPlayProfilePolicy, GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "insane";

pub fn is_game_name(name: &str) -> bool {
    name.trim().eq_ignore_ascii_case("1NSANE")
}

pub fn is_game_udp_port(port: u16) -> bool {
    (2300..=2400).contains(&port)
}

/// Keep the native remote UDP service independent of the local UDP source and
/// the :2400 socket identity presented to DirectPlay. The supplied two-PC trace
/// has HOST source 2345 and JOIN source 2350, so a symmetric-port guess fails.
#[derive(Default)]
pub struct UdpRoute {
    host_port: Option<u16>,
}

impl UdpRoute {
    pub fn observe_host_source(&mut self, port: u16) -> bool {
        if !is_game_udp_port(port) || self.host_port == Some(port) {
            return false;
        }
        self.host_port = Some(port);
        true
    }

    pub fn destination(&self, local_source: u16, fallback: u16) -> u16 {
        self.host_port.unwrap_or_else(|| {
            if is_game_udp_port(local_source) { local_source } else { fallback }
        })
    }
}

/// Read the JOIN's own original ADDFORWARDREQUEST before the normal transport
/// rewrite. PlayerInfo.FixedSize and all variable-field bounds are validated
/// before reading Winsock SPData's second (UDP) SOCKADDR_IN. No bytes change.
fn addforward_udp_port(payload: &[u8]) -> Option<u16> {
    let signature = (20..payload.len().min(96).saturating_sub(7)).find(|offset| {
        payload.get(*offset..*offset + 4) == Some(&b"play"[..])
            && crate::directplay_header_command(payload, *offset) == Some(0x0013)
    })?;
    let start = signature - 20;
    let limit = payload.len().checked_sub(48)?.min(start + 160);
    let canonical = start + 48;
    let candidates = std::iter::once(canonical)
        .chain((start + 28..=limit).step_by(4).filter(|offset| *offset != canonical));
    for record in candidates {
        if record + 48 > payload.len() { continue; }
        let read = |offset: usize| -> usize {
            let p = record + offset;
            u32::from_le_bytes([payload[p], payload[p + 1], payload[p + 2], payload[p + 3]]) as usize
        };
        let size = read(0);
        let sp_size = read(20);
        if size < 48 || read(36) != 48 || sp_size < 32 { continue; }
        let Some(record_end) = record.checked_add(size).filter(|end| *end <= payload.len()) else { continue; };
        let Some(sp) = record.checked_add(48)
            .and_then(|p| p.checked_add(read(12)))
            .and_then(|p| p.checked_add(read(16))) else { continue; };
        let Some(sp_end) = sp.checked_add(sp_size).filter(|end| *end <= record_end) else { continue; };
        if read(24) > record_end - sp_end { continue; }
        if payload.get(sp..sp + 2) != Some(&[2, 0][..])
            || payload.get(sp + 16..sp + 18) != Some(&[2, 0][..]) { continue; }
        let port = u16::from_be_bytes([payload[sp + 18], payload[sp + 19]]);
        if is_game_udp_port(port) { return Some(port); }
    }
    None
}

pub fn observe_local_udp_port(pending: &mut Vec<u8>, chunk: &[u8]) -> Option<u16> {
    pending.extend_from_slice(chunk);
    let mut observed = None;
    while pending.len() >= 4 {
        let Some(size) = crate::directplay_tcp_message_size(pending) else {
            observed = addforward_udp_port(pending).or(observed);
            pending.clear();
            break;
        };
        if pending.len() < size { break; }
        observed = addforward_udp_port(&pending[..size]).or(observed);
        pending.drain(..size);
    }
    observed
}

pub const SPEC: GameSpec = GameSpec {
    id: GameId::Insane,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};

pub const DIRECTPLAY_POLICY: DirectPlayProfilePolicy = DirectPlayProfilePolicy {
    sanitize_public_wan_sockaddr: true,
    preserve_enum_reply_sockaddr: false,
    rewrite_nested_winsock_spdata: true,
    virtual_tcp_identity: false,
    virtual_udp_identity: false,
    parallel_reverse_callbacks: false,
    callback_history_fallback: false,
    logical_service_port: 2400,
    reverse_callback_source_port: 2400,
};

#[cfg(test)]
mod tests {
    use super::*;

    fn admission() -> Vec<u8> {
        let mut packet = vec![0; 128];
        packet[..4].copy_from_slice(&(0xFAB0_0000_u32 | 128).to_le_bytes());
        packet[4..6].copy_from_slice(&2_u16.to_le_bytes());
        packet[6..8].copy_from_slice(&2300_u16.to_be_bytes());
        packet[20..24].copy_from_slice(b"play");
        packet[24..26].copy_from_slice(&0x0013_u16.to_le_bytes());
        packet[26..28].copy_from_slice(&14_u16.to_le_bytes());
        packet[48..52].copy_from_slice(&80_u32.to_le_bytes());
        packet[56..60].copy_from_slice(&0x543F1443_u32.to_le_bytes());
        packet[68..72].copy_from_slice(&32_u32.to_le_bytes());
        packet[84..88].copy_from_slice(&48_u32.to_le_bytes());
        for (offset, port) in [(96, 2300_u16), (112, 2350_u16)] {
            packet[offset..offset + 2].copy_from_slice(&2_u16.to_le_bytes());
            packet[offset + 2..offset + 4].copy_from_slice(&port.to_be_bytes());
        }
        packet
    }

    #[test]
    fn asymmetric_native_ports_are_not_routed_symmetrically() {
        let mut route = UdpRoute::default();
        assert_eq!(route.destination(2350, 2400), 2350);
        assert!(route.observe_host_source(2345));
        assert_eq!(route.destination(2350, 2400), 2345);
        assert_eq!(route.destination(49152, 2400), 2345);
        assert!(!route.observe_host_source(2345));
        for invalid in [0, 2299, 2401, 47624, 65535] {
            assert!(!route.observe_host_source(invalid));
            assert_eq!(route.destination(2350, 2400), 2345);
        }
        assert!(route.observe_host_source(2346));
        assert_eq!(route.destination(2350, 2400), 2346);
    }

    #[test]
    fn local_udp_port_is_known_before_any_udp_packet_and_across_every_tcp_split() {
        let packet = admission();
        for cut in 1..packet.len() {
            let mut pending = Vec::new();
            assert_eq!(observe_local_udp_port(&mut pending, &packet[..cut]), None);
            assert_eq!(observe_local_udp_port(&mut pending, &packet[cut..]), Some(2350));
            assert!(pending.is_empty());
        }
        let mut pending = Vec::new();
        let stream = [packet.clone(), packet.clone()].concat();
        assert_eq!(observe_local_udp_port(&mut pending, &stream), Some(2350));
        assert_eq!(packet, admission());
        assert!(pending.is_empty());
    }

    #[test]
    fn malformed_player_records_and_non_admission_packets_do_not_set_a_route() {
        let packet = admission();
        for size in 0..packet.len() {
            assert_eq!(addforward_udp_port(&packet[..size]), None);
        }
        for (offset, bytes) in [
            (24, vec![8, 0]),
            (48, u32::MAX.to_le_bytes().to_vec()),
            (60, u32::MAX.to_le_bytes().to_vec()),
            (64, u32::MAX.to_le_bytes().to_vec()),
            (68, 16_u32.to_le_bytes().to_vec()),
            (72, 1_u32.to_le_bytes().to_vec()),
            (84, 47_u32.to_le_bytes().to_vec()),
            (112, vec![23, 0]),
            (114, 47624_u16.to_be_bytes().to_vec()),
        ] {
            let mut malformed = packet.clone();
            malformed[offset..offset + bytes.len()].copy_from_slice(&bytes);
            assert_eq!(addforward_udp_port(&malformed), None);
        }
    }
}
