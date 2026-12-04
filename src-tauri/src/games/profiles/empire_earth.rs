//! Isolated profile policy for `empire_earth`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "empire_earth";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::EmpireEarth,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
