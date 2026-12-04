//! Isolated profile policy for `toca2`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "toca2";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Toca2,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
