//! Native emulator netplay through the GNH tunnel; live gameplay verification pending.
use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "emulator_kega_fusion";
pub const SPEC: GameSpec = GameSpec { id: GameId::EmulatorKegaFusion, profile: PROFILE, policy: GamePolicy::GENERIC };
