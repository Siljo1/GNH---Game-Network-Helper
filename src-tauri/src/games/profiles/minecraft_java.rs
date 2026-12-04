//! Isolated direct-IP policy for minecraft_java.
use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "minecraft_java";
pub const SPEC: GameSpec = GameSpec { id: GameId::MinecraftJava, profile: PROFILE, policy: GamePolicy::GENERIC };
