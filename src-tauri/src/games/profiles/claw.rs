//! Isolated profile policy for `claw`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "claw";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Claw,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
