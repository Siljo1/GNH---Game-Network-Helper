//! Isolated profile policy for `stronghold_crusader`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "stronghold_crusader";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::StrongholdCrusader,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
