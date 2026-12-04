//! Isolated profile policy for `age_of_empires2`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "age_of_empires2";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::AgeOfEmpires2,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
