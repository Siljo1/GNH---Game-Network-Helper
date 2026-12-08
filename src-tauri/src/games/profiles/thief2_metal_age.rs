//! Thief 2 - The Metal Age co-op / multiplayer profile. Gameplay through GNH confirmed by paired 0.7.121 logs and user testing.
use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "thief2_metal_age";
pub const PORT: u16 = 5198;
pub const LOCAL_BASE_PORT: u16 = 40000;
pub const SPEC: GameSpec = GameSpec { id: GameId::Thief2MetalAge, profile: PROFILE, policy: GamePolicy::GENERIC };
