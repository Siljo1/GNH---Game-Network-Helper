//! Isolated identity for the existing battlefield_vietnam transport and hooks.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "battlefield_vietnam";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::BattlefieldVietnam,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
