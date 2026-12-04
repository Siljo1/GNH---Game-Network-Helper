//! Isolated identity for the existing cnc_generals_zero_hour transport and hooks.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "cnc_generals_zero_hour";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::CncGeneralsZeroHour,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
