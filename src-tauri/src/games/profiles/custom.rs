//! Isolated profile policy for `custom`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "custom";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Custom,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
