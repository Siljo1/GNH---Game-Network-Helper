//! Isolated Gothic 3 profile, added from paired native captures and upstream documentation.
use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "gothic3_coop";
pub const LOCAL_BASE_PORT: u16 = 34567;
pub const PORTS: &[u16] = &[34567];
pub const SPEC: GameSpec = GameSpec { id: GameId::Gothic3Together, profile: PROFILE, policy: GamePolicy::GENERIC };
