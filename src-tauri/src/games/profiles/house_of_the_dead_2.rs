//! The House of the Dead 2 — UDP 27015.
use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "house_of_the_dead_2";
pub const LOCAL_BASE_PORT: u16 = 27015;
pub const PORTS: &[u16] = &[LOCAL_BASE_PORT];
pub const SPEC: GameSpec = GameSpec {
    id: GameId::HouseOfTheDead2,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};

