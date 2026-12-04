//! Isolated profile policy for `nfs2`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "nfs2";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Nfs2,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
