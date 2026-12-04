//! Isolated Cultures 2 profile; native ports are grounded in the supplied captures.
use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "cultures2";
pub const SPEC: GameSpec = GameSpec { id: GameId::Cultures2, profile: PROFILE, policy: GamePolicy::GENERIC };
