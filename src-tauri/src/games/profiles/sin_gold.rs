//! Isolated profile for `sin_gold`.
use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "sin_gold";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::SinGold,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
