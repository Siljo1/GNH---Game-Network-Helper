//! Darkwood: isolated profile for its cooperative mod.
use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "darkwood";
pub const SPEC: GameSpec = GameSpec { id: GameId::Darkwood, profile: PROFILE, policy: GamePolicy::GENERIC };
