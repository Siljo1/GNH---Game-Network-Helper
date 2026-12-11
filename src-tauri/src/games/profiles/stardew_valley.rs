//! Stardew Valley native LAN/IP co-op: Lidgren UDP on the HOST's port 24642.
//! Supplied native captures show ephemeral JOIN sockets, so the helper can use
//! the default server port on JOIN without modifying the game or its saves.
//! Paired GNH 0.7.129 counters and maintainer-confirmed shared gameplay validate the route.
use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "stardew_valley";
pub const PORT: u16 = 24642;
pub const LOCAL_BASE_PORT: u16 = PORT;
pub const SPEC: GameSpec = GameSpec {
    id: GameId::StardewValley,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn native_capture_profile_resolves_without_legacy_hooks_and_counts_only_its_game_port() {
        use crate::games::{resolve, route_contract, udp_flow_diag::UdpFlowDiagnostics};
        use std::time::{Duration, Instant};
        let game = resolve(" STARDEW_VALLEY ");
        assert_eq!(game.id, GameId::StardewValley);
        assert!(!game.policy.lithtech_family && !game.policy.directplay_local_interface_host);
        assert!(crate::games::batch_lan::resolve(game.id).is_none());
        assert!(route_contract::validate(game.id, "udp", LOCAL_BASE_PORT, &[PORT]).is_ok());
        assert!(route_contract::validate(game.id, "udp", 40000, &[PORT]).is_err());
        assert!(route_contract::validate(game.id, "mixed", LOCAL_BASE_PORT, &[PORT]).is_err());
        for host in [true, false] {
            let mut flow = UdpFlowDiagnostics::for_profile(PROFILE, host).unwrap();
            let now = Instant::now();
            flow.local_tx(PORT, 31, now);
            flow.local_rx(PORT, 1206, now);
            flow.local_tx(27015, 9999, now);
            let report = flow.report(now + Duration::from_secs(11), false).join("\n");
            assert!(report.contains(if host { "stardew_valley HOST port=24642" } else { "stardew_valley JOIN port=24642" }));
            assert!(report.contains("game->GNH packets=1 bytes=31"));
            assert!(report.contains("GNH->game socket-send packets=1 bytes=1206"));
            assert!(report.contains("BIDIRECTIONAL UDP OBSERVED"));
        }
    }
}
