//! Isolated profile policy for `total_annihilation`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "total_annihilation";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::TotalAnnihilation,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
