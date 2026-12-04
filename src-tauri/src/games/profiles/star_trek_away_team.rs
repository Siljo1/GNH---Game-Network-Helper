//! Isolated profile policy for `star_trek_away_team`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "star_trek_away_team";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::StarTrekAwayTeam,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
