//! Isolated Juiced (retail) profile. Native routes come from the supplied November captures.
use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "juiced";
pub const SPEC: GameSpec = GameSpec { id: GameId::Juiced, profile: PROFILE, policy: GamePolicy::GENERIC };
