//! Isolated G-Force profile; native ports are grounded in the supplied captures.
use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "gforce";
pub const SPEC: GameSpec = GameSpec { id: GameId::Gforce, profile: PROFILE, policy: GamePolicy::GENERIC };
