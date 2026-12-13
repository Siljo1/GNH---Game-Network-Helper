//! Isolated Diablo First Person profile, added from paired native captures and upstream documentation.
use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "diablo_first_person";
pub const LOCAL_BASE_PORT: u16 = 6112;
pub const PORTS: &[u16] = &[6112];
pub const SPEC: GameSpec = GameSpec { id: GameId::DiabloFirstPerson, profile: PROFILE, policy: GamePolicy::GENERIC };
