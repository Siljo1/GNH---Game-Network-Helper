//! Isolated profile policy for `crimson_skies`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "crimson_skies";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::CrimsonSkies,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
