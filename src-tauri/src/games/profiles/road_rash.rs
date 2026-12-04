//! Isolated profile policy for `road_rash`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "road_rash";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::RoadRash,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
