//! Isolated profile policy for `soldier_of_fortune2`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "soldier_of_fortune2";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::SoldierOfFortune2,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
