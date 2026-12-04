//! BHD co-op campaign on the Joint Operations framework; independent room/profile.
use crate::games::{GameId,GamePolicy,GameSpec};
pub const PROFILE:&str="delta_force_bhd_coop";
pub const SPEC:GameSpec=GameSpec{id:GameId::DeltaForceBhdCoop,profile:PROFILE,policy:GamePolicy::GENERIC};
