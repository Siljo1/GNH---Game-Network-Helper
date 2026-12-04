//! Isolated profile policy for `ut99`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "ut99";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Ut99,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
