//! Isolated profile policy for `xiii`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "xiii";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Xiii,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
