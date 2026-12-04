//! Isolated identity for the existing gta_3_gtac transport and hooks.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "gta_3_gtac";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Gta3Gtac,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
