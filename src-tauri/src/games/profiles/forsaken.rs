//! Isolated profile policy for `forsaken`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "forsaken";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Forsaken,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
