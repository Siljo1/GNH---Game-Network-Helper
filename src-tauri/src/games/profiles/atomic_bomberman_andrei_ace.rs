//! Isolated direct-IP policy for atomic_bomberman_andrei_ace.
use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "atomic_bomberman_andrei_ace";
pub const SPEC: GameSpec = GameSpec { id: GameId::AtomicBombermanAndreiAce, profile: PROFILE, policy: GamePolicy::GENERIC };
