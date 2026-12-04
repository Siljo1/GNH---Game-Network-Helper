//! Isolated profile policy for `directplay_generic`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "directplay_generic";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::DirectplayGeneric,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
