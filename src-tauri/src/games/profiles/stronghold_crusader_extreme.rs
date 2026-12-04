//! Isolated profile policy for `stronghold_crusader_extreme`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "stronghold_crusader_extreme";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::StrongholdCrusaderExtreme,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
