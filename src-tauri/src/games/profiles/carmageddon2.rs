//! Isolated profile policy for `carmageddon2`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "carmageddon2";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Carmageddon2,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
