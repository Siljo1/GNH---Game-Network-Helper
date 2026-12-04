//! Isolated Amnesia: The Dark Descent profile; native ports are grounded in the supplied captures.
use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "amnesia_dark_descent";
pub const SPEC: GameSpec = GameSpec { id: GameId::AmnesiaDarkDescent, profile: PROFILE, policy: GamePolicy::GENERIC };
