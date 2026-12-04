//! Isolated profile policy for `commandos_bcd`.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "commandos_bcd";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::CommandosBcd,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
