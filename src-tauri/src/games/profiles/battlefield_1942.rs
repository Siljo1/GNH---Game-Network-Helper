//! Isolated identity for the existing battlefield_1942 transport and hooks.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "battlefield_1942";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Battlefield1942,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
