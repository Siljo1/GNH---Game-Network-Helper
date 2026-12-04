//! Isolated profile policy for `nfs_porsche`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "nfs_porsche";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::NfsPorsche,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
