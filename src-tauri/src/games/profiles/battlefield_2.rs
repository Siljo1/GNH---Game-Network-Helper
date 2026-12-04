//! Isolated profile policy for `battlefield_2`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "battlefield_2";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Battlefield2,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
