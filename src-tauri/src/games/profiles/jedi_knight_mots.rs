//! Isolated profile policy for `jedi_knight_mots`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "jedi_knight_mots";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::JediKnightMots,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
