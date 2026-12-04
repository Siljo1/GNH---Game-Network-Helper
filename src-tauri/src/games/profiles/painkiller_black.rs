//! Isolated profile policy for `painkiller_black` (Painkiller Black Edition).

use super::super::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "painkiller_black";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::PainkillerBlack,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
