//! Isolated profile policy for `call_of_duty`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "call_of_duty";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::CallOfDuty,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
