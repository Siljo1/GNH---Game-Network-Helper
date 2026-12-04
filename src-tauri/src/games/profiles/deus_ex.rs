//! Isolated profile policy for `deus_ex`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "deus_ex";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::DeusEx,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
