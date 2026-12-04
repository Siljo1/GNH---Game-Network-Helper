//! Isolated profile policy for `motocross_madness2`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "motocross_madness2";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::MotocrossMadness2,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
