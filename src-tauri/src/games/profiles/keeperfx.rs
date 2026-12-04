//! KeeperFX ENET/UDP 5556, independently selected from original Dungeon Keeper IPX.
//! JOIN connects to the helper on UDP 40000. Two-PC admission/gameplay was
//! confirmed with matching HOST/JOIN native UDP packet and byte counters.

use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "keeperfx";
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Keeperfx,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
