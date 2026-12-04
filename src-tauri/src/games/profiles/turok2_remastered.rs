//! Isolated profile for `turok2_remastered`.
use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "turok2_remastered";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Turok2Remastered,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
