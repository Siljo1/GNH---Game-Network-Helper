//! Isolated profile policy for `myth3`.

use super::super::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "myth3";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Myth3,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
