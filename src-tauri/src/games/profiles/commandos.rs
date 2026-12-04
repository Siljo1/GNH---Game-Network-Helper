//! Isolated profile policy for `commandos`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "commandos";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Commandos,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
