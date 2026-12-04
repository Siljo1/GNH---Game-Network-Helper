//! Isolated profile policy for `half_life`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "half_life";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::HalfLife,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
