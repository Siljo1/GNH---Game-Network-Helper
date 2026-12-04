//! Isolated profile policy for `age_of_mythology`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "age_of_mythology";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::AgeOfMythology,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
