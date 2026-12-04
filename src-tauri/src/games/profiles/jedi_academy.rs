//! Isolated profile policy for `jedi_academy`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "jedi_academy";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::JediAcademy,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
