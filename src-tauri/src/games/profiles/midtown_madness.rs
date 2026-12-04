//! Isolated profile policy for `midtown_madness`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "midtown_madness";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::MidtownMadness,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
