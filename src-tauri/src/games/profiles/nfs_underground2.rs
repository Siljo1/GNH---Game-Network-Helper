//! Isolated profile policy for `nfs_underground2`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "nfs_underground2";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::NfsUnderground2,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
