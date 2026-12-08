//! Route signatures for supported 32-bit LAN titles, including Longbow flight.
//! BiA uses 7778 as a private dispatch key, so Unreal/UT's 7777 route stays intact.
//! No packet payloads or files in the game directory are modified.

use crate::{append_u32_le, append_x86_jcc_rel32_placeholder, patch_x86_jcc_rel32, patch_nfs_mw_short_jumps};

pub const BIA_ROUTE_PORT: u16 = 7778;
pub const BIA_DISCOVERY_PORT: u16 = 8777;
pub const BIA_BEACON_PORT: u16 = 9777;
pub const BIA_DISCOVERY_HELPER_OFFSET: u16 = 2;
pub const BIA_VIRTUAL_HOST_IP: [u8; 4] = [127, 0, 0, 2];

pub fn native_ports(route: u16) -> Option<&'static [u16]> {
    if super::dp8_route::is_host(route) { return Some(&[]); }
    if let Some(route) = super::batch_lan::by_key(route) { return Some(route.udp); }
    match route {
        super::profiles::black_and_white_ultimate::ROUTE_PORT => Some(super::profiles::black_and_white_ultimate::NATIVE_PORTS),
        BIA_ROUTE_PORT => Some(&[7777, 7778, BIA_DISCOVERY_PORT]),
        // Longbow lobby TCP and mission UDP share this native destination.
        // JOIN UDP is ephemeral; only the remote destination is redirected.
        26210 => Some(&[26210]),
        // PC1's live HOST binds 26100. Keep the earlier 26000 preset as a
        // separate channel; sorted native ports map to helper base/base+1.
        26000 => Some(&[26000, 26100]),
        27632 => Some(&[27632]),
        _ => None,
    }
}

pub fn bind_ports(route: u16, join: bool) -> Option<&'static [u16]> {
    if route == 55010 { return Some(&[34297,34298,34347]); }
    if route == BIA_ROUTE_PORT {
        // HOST also isolates its own browser's 9777 so it cannot consume
        // replies intended for helper peers on other 127.0.0.X addresses.
        // Its working game sockets retain their previous binds. JOIN's browser
        // also listens on fixed 9777; isolate it so physical-LAN announcements
        // cannot populate the list.
        Some(if join { &[7777, 7778, BIA_DISCOVERY_PORT, BIA_BEACON_PORT] }
             else { &[BIA_DISCOVERY_PORT, BIA_BEACON_PORT] })
    } else {
        native_ports(route)
    }
}

pub fn matches(label: &str, route: u16) -> bool {
    if super::batch_lan::matches(label, route) { return true; }
    if route == super::profiles::black_and_white_ultimate::ROUTE_PORT {
        return super::profiles::black_and_white_ultimate::is_game_name(label);
    }
    matches!((label.trim(), route),
        ("Jane's Longbow 2", 26210)
        | ("Brothers in Arms: Earned in Blood", BIA_ROUTE_PORT)
        | ("Call of Juarez", 26000)
        | ("Call of Juarez: Bound in Blood", 27632))
}

pub fn append_helper_port_store(code: &mut Vec<u8>, route: u16, helper: u16) -> Result<(), String> {
    if route == 55019 { return super::dp8_route::store_helper_port(code,helper); }
    if super::dp8_route::is_host(route) { code.extend_from_slice(&[0x0f,0xb7,0x50,2,0x66,0x89,0x55,0xf2]); return Ok(()); }
    let ports = native_ports(route).ok_or_else(|| "Unknown legacy LAN route.".to_string())?;
    let mut done_jumps = Vec::new();
    for (index, port) in ports.iter().enumerate() {
        let proxy = helper.checked_add(index as u16)
            .ok_or_else(|| "Legacy LAN helper port range exceeds 65535.".to_string())?;
        code.extend_from_slice(&[0x66, 0x81, 0x78, 0x02]); // original sockaddr EAX
        code.extend_from_slice(&port.to_be_bytes());
        let next = code.len(); code.extend_from_slice(&[0x75, 0]);
        code.extend_from_slice(&[0x66, 0xC7, 0x45, 0xF2]); // private sockaddr [ebp-16]
        code.extend_from_slice(&proxy.to_be_bytes());
        let done = code.len(); code.extend_from_slice(&[0xEB, 0]);
        done_jumps.push(done);
        let next_label = code.len();
        patch_nfs_mw_short_jumps(code, &[next], next_label)?;
    }
    let done = code.len();
    patch_nfs_mw_short_jumps(code, &done_jumps, done)
}

pub fn append_helper_source(
    code: &mut Vec<u8>, route: u16, helper: u16, counter: u32, last_ip: u32,
) -> Result<(), String> {
    if super::dp8_route::is_host(route) { return super::dp8_route::restore_host_source(code,counter); }
    if route == 55019 { return super::dp8_route::restore_range_source(code,helper,counter,last_ip); }
    if super::batch_lan::repaired_route(route) {
        return append_batch_helper_source(code, route, helper, counter, last_ip);
    }
    let ports = native_ports(route).ok_or_else(|| "Unknown legacy LAN route.".to_string())?;
    let discovery_done = if route == BIA_ROUTE_PORT {
        let proxy = helper.checked_add(BIA_DISCOVERY_HELPER_OFFSET)
            .ok_or_else(|| "BiA discovery helper port exceeds 65535.".to_string())?;
        code.extend_from_slice(&[0x66, 0x83, 0x3A, 0x02]);
        let family = code.len(); code.extend_from_slice(&[0x75, 0]);
        code.extend_from_slice(&[0x81, 0x7A, 0x04, 127, 0, 0, 1]);
        let peer = code.len(); code.extend_from_slice(&[0x75, 0]);
        code.extend_from_slice(&[0x66, 0x81, 0x7A, 0x02]);
        code.extend_from_slice(&proxy.to_be_bytes());
        let port = code.len(); code.extend_from_slice(&[0x75, 0]);
        // Discovery has its own peer identity. A REPORT reply can arrive before
        // any game connection, and refreshing the list must not change last_ip
        // for the established 7777/7778 connection.
        code.extend_from_slice(&[0xC7, 0x42, 0x04]);
        code.extend_from_slice(&BIA_VIRTUAL_HOST_IP);
        code.extend_from_slice(&[0x66, 0xC7, 0x42, 0x02]);
        code.extend_from_slice(&BIA_DISCOVERY_PORT.to_be_bytes());
        code.extend_from_slice(&[0xFF, 0x05]); append_u32_le(code, counter);
        let done = code.len(); code.extend_from_slice(&[0xE9, 0, 0, 0, 0]);
        let game_source = code.len();
        patch_nfs_mw_short_jumps(code, &[family, peer, port], game_source)?;
        Some(done)
    } else { None };
    // An explicit helper connection never redirected a native address, so its
    // last_ip remains zero. Keep its helper source port unchanged: changing
    // :40000 to :7777, for example, breaks the peer the client connected to.
    // In nested hooks the inner layer leaves this untouched for the outer IAT
    // layer, which owns the original directed address.
    code.extend_from_slice(&[0x8B, 0x0D]); append_u32_le(code, last_ip);
    code.extend_from_slice(&[0x85, 0xC9]);
    let no_ip = append_x86_jcc_rel32_placeholder(code, 0x84);
    code.extend_from_slice(&[0x83, 0xF9, 0xFF]);
    let directed = code.len(); code.extend_from_slice(&[0x75, 0]);
    // A redirected broadcast has an original IP but must appear as a concrete
    // server. All supported destinations for this virtual IP are hooked too.
    code.extend_from_slice(&[0xB9, 127, 0, 0, 2]);
    let source_ready = code.len();
    patch_nfs_mw_short_jumps(code, &[directed], source_ready)?;
    code.extend_from_slice(&[0x66, 0x83, 0x3A, 0x02]); // AF_INET, sockaddr EDX
    let family = append_x86_jcc_rel32_placeholder(code, 0x85);
    code.extend_from_slice(&[0x81, 0x7A, 0x04, 127, 0, 0, 1]);
    let peer = append_x86_jcc_rel32_placeholder(code, 0x85);
    let mut done_jumps = Vec::new();
    let game_ports = if route == BIA_ROUTE_PORT { &ports[..2] } else { ports };
    for (index, port) in game_ports.iter().enumerate() {
        let proxy = helper.checked_add(index as u16)
            .ok_or_else(|| "Legacy LAN helper port range exceeds 65535.".to_string())?;
        code.extend_from_slice(&[0x66, 0x81, 0x7A, 0x02]);
        code.extend_from_slice(&proxy.to_be_bytes());
        let next = code.len(); code.extend_from_slice(&[0x75, 0]);
        code.extend_from_slice(&[0x66, 0xC7, 0x42, 0x02]);
        code.extend_from_slice(&port.to_be_bytes());
        code.extend_from_slice(&[0x89, 0x4A, 0x04]);
        code.extend_from_slice(&[0xFF, 0x05]); append_u32_le(code, counter);
        let done = code.len(); code.extend_from_slice(&[0xEB, 0]);
        done_jumps.push(done);
        let next_label = code.len();
        patch_nfs_mw_short_jumps(code, &[next], next_label)?;
    }
    let done = code.len();
    patch_x86_jcc_rel32(code, no_ip, done)?;
    patch_x86_jcc_rel32(code, family, done)?;
    patch_x86_jcc_rel32(code, peer, done)?;
    if let Some(jump) = discovery_done {
        let delta = i32::try_from(done as i64 - jump as i64 - 5)
            .map_err(|_| "BiA discovery source jump exceeds 32-bit range.".to_string())?;
        code[jump + 1..jump + 5].copy_from_slice(&delta.to_le_bytes());
    }
    patch_nfs_mw_short_jumps(code, &done_jumps, done)
}

/// Browser refreshes must not replace the peer address used by a connected
/// gameplay socket. Seed the first query with the virtual HOST, then retain
/// the actual directed peer until another directed gameplay send replaces it.
pub fn append_batch_telemetry(code: &mut Vec<u8>, route: u16, last_ip: u32, last_port: u32) -> Result<(), String> {
    if route == 55026 {
        code.extend_from_slice(&[0xc7,5]);append_u32_le(code,last_ip);code.extend_from_slice(&[127,0,0,1]);
        code.extend_from_slice(&[0x0f,0xb7,0x50,2,0x89,0x15]);append_u32_le(code,last_port);return Ok(());
    }
    if matches!(route,55019|55020|55022) {
        // DP8 can enumerate its own bound JOIN address. Keep HOST distinct.
        code.extend_from_slice(&[0xc7,0x05]);append_u32_le(code,last_ip);
        code.extend_from_slice(&if super::dp8_route::uses_peer_identity(route) { super::dp8_route::VIRTUAL_HOST } else { super::batch_lan::VIRTUAL_HOST_IP.octets() });
        code.extend_from_slice(&[0x0f,0xb7,0x50,0x02,0x89,0x15]);append_u32_le(code,last_port);
        return Ok(());
    }
    let ports = native_ports(route).ok_or("Unknown captured LAN route")?;
    let mut initialize = Vec::new();
    for &port in ports {
        if super::batch_lan::query_only_port(route, port) {
            code.extend_from_slice(&[0x66, 0x81, 0x78, 0x02]);
            code.extend_from_slice(&port.to_be_bytes());
            initialize.push(append_x86_jcc_rel32_placeholder(code, 0x84));
        }
    }
    code.extend_from_slice(&[0x81, 0x78, 0x04, 0xff, 0xff, 0xff, 0xff]);
    initialize.push(append_x86_jcc_rel32_placeholder(code, 0x84));
    code.extend_from_slice(&[0x8b, 0x50, 0x04, 0x89, 0x15]);
    append_u32_le(code, last_ip);
    code.extend_from_slice(&[0x0f, 0xb7, 0x50, 0x02, 0x89, 0x15]);
    append_u32_le(code, last_port);
    code.extend_from_slice(&[0x39, 0xc0]); // cmp eax,eax: keep original sockaddr
    let stored = append_x86_jcc_rel32_placeholder(code, 0x84);
    let initialize_label = code.len();
    for jump in initialize { patch_x86_jcc_rel32(code, jump, initialize_label)?; }
    code.extend_from_slice(&[0x83, 0x3d]); append_u32_le(code, last_ip); code.push(0);
    let already_known = append_x86_jcc_rel32_placeholder(code, 0x85);
    code.extend_from_slice(&[0xc7, 0x05]); append_u32_le(code, last_ip);
    code.extend_from_slice(&if super::dp8_route::uses_peer_identity(route) { super::dp8_route::VIRTUAL_HOST } else { super::batch_lan::VIRTUAL_HOST_IP.octets() });
    code.extend_from_slice(&[0x0f, 0xb7, 0x50, 0x02, 0x89, 0x15]); append_u32_le(code, last_port);
    let done = code.len();
    patch_x86_jcc_rel32(code, stored, done)?;
    patch_x86_jcc_rel32(code, already_known, done)
}

fn append_batch_helper_source(code: &mut Vec<u8>, route: u16, helper: u16, counter: u32, last_ip: u32) -> Result<(), String> {
    let ports = native_ports(route).ok_or("Unknown captured LAN route")?;
    // last_ip=0 means the game connected directly to the helper address. Its
    // connected socket must continue receiving that exact helper IP and port.
    code.extend_from_slice(&[0x83, 0x3d]); append_u32_le(code, last_ip); code.push(0);
    let direct_helper = append_x86_jcc_rel32_placeholder(code, 0x84);
    code.extend_from_slice(&[0x66, 0x83, 0x3a, 0x02]);
    let family = append_x86_jcc_rel32_placeholder(code, 0x85);
    code.extend_from_slice(&[0x81, 0x7a, 0x04, 127, 0, 0, 1]);
    let other_source = append_x86_jcc_rel32_placeholder(code, 0x85);
    let mut finished = vec![direct_helper, family, other_source];
    for (index, &port) in ports.iter().enumerate() {
        let proxy = helper.checked_add(index as u16).ok_or("Captured helper port overflow")?;
        code.extend_from_slice(&[0x66, 0x81, 0x7a, 0x02]); code.extend_from_slice(&proxy.to_be_bytes());
        let next = append_x86_jcc_rel32_placeholder(code, 0x85);
        code.extend_from_slice(&[0x66, 0xc7, 0x42, 0x02]); code.extend_from_slice(&port.to_be_bytes());
        if super::batch_lan::query_only_port(route, port) || matches!(route,55019|55020|55022) {
            code.push(0xb9); code.extend_from_slice(&if super::dp8_route::uses_peer_identity(route) { super::dp8_route::VIRTUAL_HOST } else { super::batch_lan::VIRTUAL_HOST_IP.octets() });
        } else {
            code.extend_from_slice(&[0x8b, 0x0d]); append_u32_le(code, last_ip);
        }
        code.extend_from_slice(&[0x89, 0x4a, 0x04, 0xff, 0x05]); append_u32_le(code, counter);
        code.extend_from_slice(&[0x39, 0xc0]);
        finished.push(append_x86_jcc_rel32_placeholder(code, 0x84));
        let next_label = code.len(); patch_x86_jcc_rel32(code, next, next_label)?;
    }
    let done = code.len();
    for jump in finished { patch_x86_jcc_rel32(code, jump, done)?; }
    Ok(())
}
