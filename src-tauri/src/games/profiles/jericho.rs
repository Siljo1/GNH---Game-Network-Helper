//! Isolated Clive Barker's Jericho profile; native ports are grounded in the supplied captures.
use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "jericho";
pub const SPEC: GameSpec = GameSpec { id: GameId::Jericho, profile: PROFILE, policy: GamePolicy::GENERIC };
