//! Isolated 0 A.D. Empires Ascendant profile. Native routes come from the supplied November captures.
use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "zero_ad";
pub const SPEC: GameSpec = GameSpec { id: GameId::ZeroAd, profile: PROFILE, policy: GamePolicy::GENERIC };
