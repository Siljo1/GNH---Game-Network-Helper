//! Isolated profile policy for `medal_of_honor_breakthrough`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "medal_of_honor_breakthrough";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::MedalOfHonorBreakthrough,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
