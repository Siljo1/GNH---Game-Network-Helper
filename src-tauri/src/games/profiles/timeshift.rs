//! TimeShift: isolated profile for its cooperative mod.
use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "timeshift";
pub const SPEC: GameSpec = GameSpec { id: GameId::Timeshift, profile: PROFILE, policy: GamePolicy::GENERIC };
