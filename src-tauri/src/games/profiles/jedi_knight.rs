//! Isolated profile policy for `jedi_knight`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "jedi_knight";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::JediKnight,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
