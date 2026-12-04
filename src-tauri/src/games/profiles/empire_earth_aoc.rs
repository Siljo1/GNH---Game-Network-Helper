//! Isolated profile policy for `empire_earth_aoc`.
//!
//! The Art of Conquest is the single Empire Earth-family frontend profile.
//! This profile stays isolated. A native two-PC capture verifies
//! UDP 33334 for game/session traffic and TCP 33335-33336 for the TCP side, so
//! the helper keeps the strict split instead of opening both protocols on all
//! three ports.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "empire_earth_aoc";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::EmpireEarth,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
