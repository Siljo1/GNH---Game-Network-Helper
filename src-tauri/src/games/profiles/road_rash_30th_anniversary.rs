//! Isolated profile for `road_rash_30th_anniversary`.
use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "road_rash_30th_anniversary";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::RoadRash30thAnniversary,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
