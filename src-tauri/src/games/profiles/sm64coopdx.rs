//! Isolated Direct Connection profile for sm64coopdx (UDP 7777).

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "sm64coopdx";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Sm64CoopDx,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
