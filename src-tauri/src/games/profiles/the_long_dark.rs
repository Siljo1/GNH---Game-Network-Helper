//! The Long Dark manual IPv4 co-op. Native captures and upstream code agree on UDP 37855.
//! The game/mod is launched normally; no save/config/binary edits or native hooks.
use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "the_long_dark";
pub const PORT: u16 = 37855;
pub const LOCAL_BASE_PORT: u16 = PORT;
pub const SPEC: GameSpec = GameSpec {
    id: GameId::TheLongDarkSkyCoop, profile: PROFILE, policy: GamePolicy { exact_udp_local_ports: true, ..GamePolicy::GENERIC },
};
