//! Isolated profile policy for `half_life_blue_shift`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "half_life_blue_shift";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::HalfLifeBlueShift,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
