//! Native direct-IP profile for zed_online.
use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "zed_online";
pub const SPEC: GameSpec = GameSpec { id: GameId::ZedOnline, profile: PROFILE, policy: GamePolicy::GENERIC };
