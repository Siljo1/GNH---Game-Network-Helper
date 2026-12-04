//! Isolated profile for `sin_reloaded`.
use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "sin_reloaded";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::SinReloaded,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
