//! Isolated profile policy for `blood2_nightmare`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "blood2_nightmare";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Blood2Nightmare,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
