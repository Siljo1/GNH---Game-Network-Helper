//! Isolated profile policy for `tribes2`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "tribes2";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Tribes2,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
