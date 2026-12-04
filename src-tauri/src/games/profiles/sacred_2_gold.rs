//! Isolated profile policy for `sacred_2_gold` (Sacred 2 Gold).

use super::super::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "sacred_2_gold";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Sacred2Gold,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
