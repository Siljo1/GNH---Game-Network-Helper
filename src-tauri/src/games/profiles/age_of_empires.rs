//! Isolated profile policy for `age_of_empires`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "age_of_empires";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::AgeOfEmpires,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
