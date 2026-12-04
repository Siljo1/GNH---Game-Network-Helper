//! Isolated Brothers in Arms: Earned in Blood Unreal game UDP 7777/7778 and LAN beacon UDP 8777/9777.
//! Two-PC testing confirmed LAN discovery, successful join and matching gameplay
//! packet/byte counters. Preserve the native browser source :9777 and peer IPs.

use crate::games::{GameId, GamePolicy, GameSpec};
use std::collections::HashMap;
use std::net::{Ipv4Addr, SocketAddrV4};

pub const PROFILE: &str = "brothers_in_arms_earned_in_blood";
pub const DISCOVERY_PORT: u16 = 8777;
pub const BEACON_PORT: u16 = 9777;

/// Give each relayed browser a different local IP and the native beacon port.
/// The caller commits the IP only after a successful bind. This also catches
/// responders that use fixed :9777 instead of echoing an ephemeral source port.
pub fn host_query_endpoint(used: &HashMap<u32, Ipv4Addr>, channel: u32) -> Option<SocketAddrV4> {
    if channel == 0 { return None; }
    let ip = used.get(&channel).copied().or_else(|| (2_u8..=254)
        .map(|octet| Ipv4Addr::new(127, 0, 0, octet))
        .find(|candidate| !used.values().any(|ip| ip == candidate)))?;
    Some(SocketAddrV4::new(ip, BEACON_PORT))
}

pub const SPEC: GameSpec = GameSpec {
    id: GameId::BrothersInArmsEarnedInBlood,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
