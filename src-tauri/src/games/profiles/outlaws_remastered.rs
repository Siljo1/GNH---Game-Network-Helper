//! Isolated profile for `outlaws_remastered`.
use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "outlaws_remastered";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::OutlawsRemastered,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
