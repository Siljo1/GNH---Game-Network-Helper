//! Isolated profile identity for `colin_mcrae_rally2`.
//!
//! GNH 0.6.338 routes this title through the frontend IPXWrapper profile.
//! The Rust GameSpec remains available for profile resolution, but no Colin-specific
//! DirectPlay payload policy is active in the shared DirectPlay bridge.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "colin_mcrae_rally2";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::ColinMcraeRally2,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
