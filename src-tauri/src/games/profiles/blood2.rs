//! Isolated profile policy for `blood2`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "blood2";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Blood2,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
