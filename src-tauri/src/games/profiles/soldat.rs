use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "soldat";
pub const SPEC: GameSpec = GameSpec { id: GameId::Soldat, profile: PROFILE, policy: GamePolicy::GENERIC };
