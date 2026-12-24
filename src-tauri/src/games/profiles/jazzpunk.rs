//! Jazzpunk: Director's Cut — TCP 27960.
use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "jazzpunk";
pub const LOCAL_BASE_PORT: u16 = 27960;
pub const PORTS: &[u16] = &[LOCAL_BASE_PORT];
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Jazzpunk,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};

