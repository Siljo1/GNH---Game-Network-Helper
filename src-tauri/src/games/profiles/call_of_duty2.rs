//! Isolated profile policy for `call_of_duty2`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "call_of_duty2";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::CallOfDuty2,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
