//! Isolated profile policy for `soldier_of_fortune`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "soldier_of_fortune";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::SoldierOfFortune,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
