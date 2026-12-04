//! Isolated identity for the existing gta_vice_city_gtac transport and hooks.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "gta_vice_city_gtac";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::GtaViceCityGtac,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
