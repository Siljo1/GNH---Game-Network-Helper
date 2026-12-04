//! Isolated TOCA Race Driver 2 (retail) profile. Native routes come from the supplied November captures.
use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "toca_race_driver2";
pub const SPEC: GameSpec = GameSpec { id: GameId::TocaRaceDriver2, profile: PROFILE, policy: GamePolicy::GENERIC };
