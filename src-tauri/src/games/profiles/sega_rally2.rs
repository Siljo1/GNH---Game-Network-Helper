//! Isolated profile policy for `sega_rally2`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "sega_rally2";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::SegaRally2,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
