//! Isolated profile policy for `rtcw`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "rtcw";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Rtcw,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
