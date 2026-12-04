//! Isolated Original Call of Juarez LAN/direct-IP UDP 26000/26100.
//! Live two-PC gameplay packet/byte counters match in both directions.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "call_of_juarez";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::CallOfJuarez,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
