//! Isolated profile policy for `mohaa`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "mohaa";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Mohaa,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
