//! Isolated Daikatana profile. Native routes come from the supplied November captures.
use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "daikatana";
pub const SPEC: GameSpec = GameSpec { id: GameId::Daikatana, profile: PROFILE, policy: GamePolicy::GENERIC };
