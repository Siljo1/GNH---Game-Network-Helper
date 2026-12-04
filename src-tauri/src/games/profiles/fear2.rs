//! Isolated F.E.A.R. 2: Project Origin profile. Native routes come from the supplied November captures.
use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "fear2";
pub const SPEC: GameSpec = GameSpec { id: GameId::Fear2, profile: PROFILE, policy: GamePolicy::GENERIC };
