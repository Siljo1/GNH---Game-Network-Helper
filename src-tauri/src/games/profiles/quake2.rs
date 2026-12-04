//! Isolated profile policy for `quake2`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "quake2";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Quake2,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
