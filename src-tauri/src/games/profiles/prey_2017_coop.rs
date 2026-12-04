//! Prey Co-op v0.2.3 / protocol 247: one IPv4 UDP campaign session.
//! Chairloader loads the installed mod alongside the platform's Prey.exe.
//! HOST uses the native game menu; JOIN enters the helper endpoint manually.
use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "prey_2017_coop";
pub const PORT: u16 = 27015;
pub const LOCAL_BASE_PORT: u16 = 40000;
pub const SPEC: GameSpec = GameSpec {
    id: GameId::Prey2017Coop,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};
