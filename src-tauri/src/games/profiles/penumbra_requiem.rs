//! Isolated Penumbra: Requiem profile, added from paired native captures and upstream documentation.
use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "penumbra_requiem";
pub const LOCAL_BASE_PORT: u16 = 7790;
pub const PORTS: &[u16] = &[7790];
pub const SPEC: GameSpec = GameSpec { id: GameId::PenumbraRequiem, profile: PROFILE, policy: GamePolicy::GENERIC };
