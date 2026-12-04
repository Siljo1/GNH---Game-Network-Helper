//! Isolated DevilutionX Client-Server TCP 6112.
//! Live two-PC session verification is pending.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "devilutionx";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Devilutionx,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
