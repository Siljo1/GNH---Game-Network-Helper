//! Isolated identity for the existing flatout2 transport and hooks.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "flatout2";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Flatout2,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
