//! Isolated profile policy for `diablo2`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "diablo2";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Diablo2,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
