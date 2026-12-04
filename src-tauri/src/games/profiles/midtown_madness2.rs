//! Isolated profile policy for `midtown_madness2`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "midtown_madness2";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::MidtownMadness2,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
