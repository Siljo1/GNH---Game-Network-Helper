//! Isolated Penumbra: Black Plague profile, added from paired native captures and upstream documentation.
use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "penumbra_black_plague";
pub const LOCAL_BASE_PORT: u16 = 7790;
pub const PORTS: &[u16] = &[7790];
pub const SPEC: GameSpec = GameSpec { id: GameId::PenumbraBlackPlague, profile: PROFILE, policy: GamePolicy::GENERIC };
