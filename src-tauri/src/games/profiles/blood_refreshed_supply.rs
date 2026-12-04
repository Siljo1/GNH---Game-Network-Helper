//! Isolated profile for `blood_refreshed_supply`.
use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "blood_refreshed_supply";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::BloodRefreshedSupply,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
