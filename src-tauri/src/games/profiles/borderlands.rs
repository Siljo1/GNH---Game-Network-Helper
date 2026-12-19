//! Borderlands LAN profile. UDP discovery and the play socket have distinct routes.
use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "borderlands";
pub const PORTS: &[u16] = &[7777, 14001];
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Borderlands,
    profile: PROFILE,
    policy: GamePolicy { exact_udp_local_ports: true, ..GamePolicy::GENERIC },
};
