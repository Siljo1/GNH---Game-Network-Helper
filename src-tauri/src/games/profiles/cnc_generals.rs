//! Isolated identity for the existing cnc_generals transport and hooks.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "cnc_generals";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::CncGenerals,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
