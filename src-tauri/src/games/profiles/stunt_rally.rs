//! Native direct-IP profile for stunt_rally.
use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "stunt_rally";
pub const SPEC: GameSpec = GameSpec { id: GameId::StuntRally, profile: PROFILE, policy: GamePolicy::GENERIC };
