//! Native direct-IP profile for revolt_rvgl.
use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "revolt_rvgl";
pub const SPEC: GameSpec = GameSpec { id: GameId::RevoltRvgl, profile: PROFILE, policy: GamePolicy::GENERIC };
