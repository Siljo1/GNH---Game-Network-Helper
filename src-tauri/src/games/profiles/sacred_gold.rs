//! Isolated profile policy for `sacred_gold` (Sacred Gold).

use super::super::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "sacred_gold";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::SacredGold,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
