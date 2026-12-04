//! Isolated profile policy for `heroes3`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "heroes3";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Heroes3,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
