//! Isolated profile policy for `mechwarrior3`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "mechwarrior3";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Mechwarrior3,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
