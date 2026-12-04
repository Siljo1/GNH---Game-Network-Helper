//! Isolated profile policy for `carmageddon_tdr2000`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "carmageddon_tdr2000";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::CarmageddonTdr2000,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
