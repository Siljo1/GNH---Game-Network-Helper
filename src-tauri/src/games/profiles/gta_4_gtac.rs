//! Isolated identity for the existing gta_4_gtac transport and hooks.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "gta_4_gtac";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Gta4Gtac,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
