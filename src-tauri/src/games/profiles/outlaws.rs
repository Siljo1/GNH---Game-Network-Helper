//! Isolated profile policy for `outlaws`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "outlaws";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Outlaws,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
