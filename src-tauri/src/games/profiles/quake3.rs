//! Isolated profile policy for `quake3`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "quake3";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Quake3,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
