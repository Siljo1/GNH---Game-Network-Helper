//! Native direct-IP profile for openclonk.
use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "openclonk";
pub const SPEC: GameSpec = GameSpec { id: GameId::Openclonk, profile: PROFILE, policy: GamePolicy::GENERIC };
