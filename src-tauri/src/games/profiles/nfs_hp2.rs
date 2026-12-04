//! Isolated profile policy for `nfs_hp2`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "nfs_hp2";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::NfsHp2,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
