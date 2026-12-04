//! Isolated profile policy for `nfs_high_stakes`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "nfs_high_stakes";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::NfsHighStakes,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
