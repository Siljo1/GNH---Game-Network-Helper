//! Native emulator netplay through the GNH tunnel; live gameplay verification pending.
use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "emulator_mesen_s";
pub const SPEC: GameSpec = GameSpec { id: GameId::EmulatorMesenS, profile: PROFILE, policy: GamePolicy::GENERIC };
