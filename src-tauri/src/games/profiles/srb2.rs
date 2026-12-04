//! Isolated Sonic Robo Blast 2 profile (UDP 5029).

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "srb2";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Srb2,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
