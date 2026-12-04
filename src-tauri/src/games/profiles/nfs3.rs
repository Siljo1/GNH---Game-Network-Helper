//! Isolated profile policy for `nfs3`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "nfs3";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Nfs3,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
