use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "terraria";
pub const PORT: u16 = 7777;
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Terraria,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
