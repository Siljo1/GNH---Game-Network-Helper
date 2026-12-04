//! Skyrim Special Edition: isolated profile for its cooperative mod.
use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "skyrim_together_reborn";
pub const SPEC: GameSpec = GameSpec { id: GameId::SkyrimTogetherReborn, profile: PROFILE, policy: GamePolicy::GENERIC };
