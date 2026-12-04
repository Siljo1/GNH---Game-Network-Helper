//! Isolated Crysis profile; native ports are grounded in the supplied captures.
use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "crysis";
pub const SPEC: GameSpec = GameSpec { id: GameId::Crysis, profile: PROFILE, policy: GamePolicy::GENERIC };
