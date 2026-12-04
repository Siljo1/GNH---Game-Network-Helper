//! Isolated Delta Force: Black Hawk Down profile. Native routes come from the supplied November captures.
use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "delta_force_bhd";
pub const SPEC: GameSpec = GameSpec { id: GameId::DeltaForceBhd, profile: PROFILE, policy: GamePolicy::GENERIC };
