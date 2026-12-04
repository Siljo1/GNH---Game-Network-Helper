//! Native direct-IP profile for wargus.
use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "wargus";
pub const SPEC: GameSpec = GameSpec { id: GameId::Wargus, profile: PROFILE, policy: GamePolicy::GENERIC };
