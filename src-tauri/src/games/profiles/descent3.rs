//! Isolated profile policy for `descent3`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "descent3";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Descent3,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
