//! Isolated identity for the existing gta_san_andreas_gtac transport and hooks.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "gta_san_andreas_gtac";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::GtaSanAndreasGtac,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
