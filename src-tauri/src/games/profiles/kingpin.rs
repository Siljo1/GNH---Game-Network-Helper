//! Isolated profile policy for `kingpin`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "kingpin";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Kingpin,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
