//! Isolated profile for `rise_of_the_triad_ludicrous`.
use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "rise_of_the_triad_ludicrous";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::RiseOfTheTriadLudicrous,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
