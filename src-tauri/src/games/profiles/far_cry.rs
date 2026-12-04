//! Isolated profile policy for `far_cry` (Far Cry).

use super::super::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "far_cry";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::FarCry,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
