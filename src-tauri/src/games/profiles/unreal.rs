//! Isolated profile policy for `unreal`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "unreal";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Unreal,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
