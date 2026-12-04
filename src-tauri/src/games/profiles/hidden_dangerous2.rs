//! Isolated Hidden & Dangerous 2 profile; native ports are grounded in the supplied captures.
use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "hidden_dangerous2";
pub const SPEC: GameSpec = GameSpec { id: GameId::HiddenDangerous2, profile: PROFILE, policy: GamePolicy::GENERIC };
