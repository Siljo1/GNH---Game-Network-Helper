//! Isolated TOCA Race Driver 3 (retail) profile. Native routes come from the supplied November captures.
use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "toca_race_driver3";
pub const SPEC: GameSpec = GameSpec { id: GameId::TocaRaceDriver3, profile: PROFILE, policy: GamePolicy::GENERIC };
