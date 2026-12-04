//! Isolated BMW M3 Challenge profile. Native routes come from the supplied November captures.
use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "bmw_m3_challenge";
pub const SPEC: GameSpec = GameSpec { id: GameId::BmwM3Challenge, profile: PROFILE, policy: GamePolicy::GENERIC };
