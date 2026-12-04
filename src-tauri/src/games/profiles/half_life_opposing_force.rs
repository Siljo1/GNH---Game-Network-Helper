//! Isolated profile policy for `half_life_opposing_force`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "half_life_opposing_force";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::HalfLifeOpposingForce,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
