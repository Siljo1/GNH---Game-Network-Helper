//! Subnautica manual IPv4 co-op. Native captures and upstream code agree on UDP 11000.
//! The game/mod is launched normally; no save/config/binary edits or native hooks.
use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "subnautica_nitrox";
pub const PORT: u16 = 11000;
pub const LOCAL_BASE_PORT: u16 = PORT;
pub const SPEC: GameSpec = GameSpec {
    id: GameId::SubnauticaNitrox, profile: PROFILE, policy: GamePolicy::GENERIC,
};
