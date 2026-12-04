//! Isolated profile policy for `ut2004`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "ut2004";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Ut2004,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
