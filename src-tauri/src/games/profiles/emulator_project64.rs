//! Native emulator netplay through the GNH tunnel; live gameplay verification pending.
use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "emulator_project64";
pub const SPEC: GameSpec = GameSpec { id: GameId::EmulatorProject64, profile: PROFILE, policy: GamePolicy::GENERIC };
