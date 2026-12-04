//! Isolated profile policy for `tribes`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "tribes";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Tribes,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
