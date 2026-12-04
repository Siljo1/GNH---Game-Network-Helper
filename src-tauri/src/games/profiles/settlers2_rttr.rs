//! Isolated profile policy for `settlers2_rttr`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "settlers2_rttr";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Settlers2Rttr,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
