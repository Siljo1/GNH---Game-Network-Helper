//! Isolated profile policy for `far_cry_2` (Far Cry 2).

use super::super::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "far_cry_2";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::FarCry2,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
