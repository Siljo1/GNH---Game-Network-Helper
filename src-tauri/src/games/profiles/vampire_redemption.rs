//! Isolated Vampire: The Masquerade - Redemption profile. Native routes come from the supplied November captures.
use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "vampire_redemption";
pub const SPEC: GameSpec = GameSpec { id: GameId::VampireRedemption, profile: PROFILE, policy: GamePolicy::GENERIC };

pub const GAME_PORT: u16 = 27960;
pub const DISCOVERY_PORT: u16 = 4994;
pub fn is_game_name(name: &str) -> bool { name.trim() == "Vampire: The Masquerade - Redemption" }
pub fn native_udp_port(executable: &std::path::Path) -> u16 {
    if executable.file_name().is_some_and(|name| name.eq_ignore_ascii_case("Vampire.exe")) { GAME_PORT } else { 0 }
}
