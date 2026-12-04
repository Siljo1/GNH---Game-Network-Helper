//! Isolated profile policy for `wolf_et`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "wolf_et";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::WolfEt,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
