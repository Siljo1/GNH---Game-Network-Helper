//! Silent Hill — UDP 25567.
use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "silent_hill";
pub const LOCAL_BASE_PORT: u16 = 25567;
pub const PORTS: &[u16] = &[LOCAL_BASE_PORT];
pub const SPEC: GameSpec = GameSpec {
    id: GameId::SilentHill,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};

