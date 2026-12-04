//! Isolated policy for the Wheel of Time dedicated-server LAN relay.

use super::super::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "wheel_of_time";

pub const SPEC: GameSpec = GameSpec {
    id: GameId::WheelOfTime,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
