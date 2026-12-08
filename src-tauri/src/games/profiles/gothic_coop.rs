//! Gothic co-op / multiplayer profile. Gameplay through GNH confirmed by paired 0.7.121 logs and user testing.
use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "gothic_coop";
pub const PORT: u16 = 1234;
pub const LOCAL_BASE_PORT: u16 = 1234;
pub const SPEC: GameSpec = GameSpec { id: GameId::GothicCoop, profile: PROFILE, policy: GamePolicy::GENERIC };
