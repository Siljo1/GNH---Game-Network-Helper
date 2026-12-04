//! Native emulator netplay through the GNH tunnel; live gameplay verification pending.
use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "emulator_dolphin";
pub const SPEC: GameSpec = GameSpec { id: GameId::EmulatorDolphin, profile: PROFILE, policy: GamePolicy::GENERIC };
