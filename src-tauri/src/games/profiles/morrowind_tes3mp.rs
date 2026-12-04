//! Isolated TES3MP client/server UDP 25565; JOIN helper UDP 40000.
//! Live two-PC helper counters match in both directions; the user reports the session works.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "morrowind_tes3mp";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::MorrowindTes3mp,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
