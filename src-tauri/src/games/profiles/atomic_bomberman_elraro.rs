//! Isolated direct-IP policy for atomic_bomberman_elraro.
use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "atomic_bomberman_elraro";
pub const SPEC: GameSpec = GameSpec { id: GameId::AtomicBombermanElraro, profile: PROFILE, policy: GamePolicy::GENERIC };
