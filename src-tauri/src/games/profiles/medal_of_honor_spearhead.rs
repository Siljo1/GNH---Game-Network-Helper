//! Isolated profile policy for `medal_of_honor_spearhead`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "medal_of_honor_spearhead";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::MedalOfHonorSpearhead,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
