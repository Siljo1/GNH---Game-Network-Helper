//! Isolated profile policy for `guns_gore_cannoli_2` (Guns, Gore & Cannoli 2).

use super::super::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "guns_gore_cannoli_2";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::GunsGoreCannoli2,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
