use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "opensoldat";
pub const SPEC: GameSpec = GameSpec { id: GameId::OpenSoldat, profile: PROFILE, policy: GamePolicy::GENERIC };
