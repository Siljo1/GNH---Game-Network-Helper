//! Mega Man X — UDP 7777.
use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "mega_man_x";
pub const LOCAL_BASE_PORT: u16 = 7777;
pub const PORTS: &[u16] = &[LOCAL_BASE_PORT];
pub const SPEC: GameSpec = GameSpec {
    id: GameId::MegaManX,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};

