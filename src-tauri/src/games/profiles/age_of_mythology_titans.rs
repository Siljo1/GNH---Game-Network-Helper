//! Isolated profile policy for `age_of_mythology_titans`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "age_of_mythology_titans";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::AgeOfMythologyTitans,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
