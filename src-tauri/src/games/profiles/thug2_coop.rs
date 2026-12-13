//! Isolated Tony Hawk's Underground 2 profile, added from paired native captures and upstream documentation.
use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "thug2_coop";
pub const LOCAL_BASE_PORT: u16 = 5153;
pub const PORTS: &[u16] = &[5153, 5154];
pub const SPEC: GameSpec = GameSpec { id: GameId::Thug2Coop, profile: PROFILE, policy: GamePolicy::GENERIC };

// Native game UDP is separate from the co-op mod's story synchronization TCP.
pub const UDP_PORTS: &[u16] = &[5153];
pub const TCP_PORTS: &[u16] = &[5154];

pub fn transport_ports(id: GameId) -> Option<(&'static [u16], &'static [u16])> {
    if id == GameId::Thug2Coop { Some((TCP_PORTS, UDP_PORTS)) } else { None }
}
