//! Isolated direct-IP policy for open_atomic_bomberman_97.
use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "open_atomic_bomberman_97";
pub const SPEC: GameSpec = GameSpec { id: GameId::OpenAtomicBomberman97, profile: PROFILE, policy: GamePolicy::GENERIC };
