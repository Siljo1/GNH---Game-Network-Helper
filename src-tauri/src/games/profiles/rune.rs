//! Isolated profile policy for `rune`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "rune";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Rune,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
