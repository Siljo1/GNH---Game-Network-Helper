//! Isolated profile policy for `swat4_stetchkov_syndicate` (SWAT 4: The Stetchkov Syndicate).

use super::super::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "swat4_stetchkov_syndicate";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Swat4StetchkovSyndicate,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
