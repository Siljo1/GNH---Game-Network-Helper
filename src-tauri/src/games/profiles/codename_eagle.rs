//! Isolated identity for the existing codename_eagle transport and hooks.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "codename_eagle";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::CodenameEagle,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
