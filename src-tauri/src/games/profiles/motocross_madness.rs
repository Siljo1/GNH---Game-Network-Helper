//! Isolated profile policy for `motocross_madness`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "motocross_madness";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::MotocrossMadness,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
