//! Isolated Midnight Club II (retail) profile. Native routes come from the supplied November captures.
use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "midnight_club2";
pub const SPEC: GameSpec = GameSpec { id: GameId::MidnightClub2, profile: PROFILE, policy: GamePolicy::GENERIC };
