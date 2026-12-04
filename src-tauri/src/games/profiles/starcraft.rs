//! Isolated profile policy for `starcraft`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "starcraft";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Starcraft,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
