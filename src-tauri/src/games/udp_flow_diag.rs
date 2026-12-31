//! Passive socket-boundary counters for the new native-IP game profiles.
//! Control packets and rendezvous traffic never enter these counters.

use std::collections::BTreeMap;
use std::time::{Duration, Instant};

#[derive(Default)]
struct PortFlow {
    tx_packets: u64,
    tx_bytes: u64,
    rx_packets: u64,
    rx_bytes: u64,
    previous_tx: u64,
    previous_rx: u64,
    last_tx: Option<Instant>,
    last_rx: Option<Instant>,
    bidirectional_announced: bool,
}

pub struct UdpFlowDiagnostics {
    profile: &'static str,
    role: &'static str,
    ports: BTreeMap<u16, PortFlow>,
    started: Instant,
    last_report: Instant,
    empty_announced: bool,
}

impl UdpFlowDiagnostics {
    pub fn for_profile(profile: &str, is_host: bool) -> Option<Self> {
        let insane_ports = if profile == "insane" {
            (2300_u16..=2400).chain(std::iter::once(47624)).collect::<Vec<_>>()
        } else {
            Vec::new()
        };
        let (profile, allowed): (&'static str, &[u16]) = match profile {
            "borderlands_pre_sequel" => ("borderlands_pre_sequel", super::profiles::borderlands_pre_sequel::PORTS),
            "borderlands" => ("borderlands", super::profiles::borderlands::PORTS),
            "borderlands_2" => ("borderlands_2", super::profiles::borderlands_2::PORTS),
            "borderlands_3" => ("borderlands_3", super::profiles::borderlands_3::PORTS),
            "subnautica_nitrox" => ("subnautica_nitrox", &[super::profiles::subnautica_nitrox::PORT]),
            "the_long_dark" => ("the_long_dark", &[super::profiles::the_long_dark::PORT]),
            "house_of_the_dead_2" => ("house_of_the_dead_2", super::profiles::house_of_the_dead_2::PORTS),
            "stardew_valley" => ("stardew_valley", &[super::profiles::stardew_valley::PORT]),
            "longbow2" => ("longbow2", &[super::profiles::longbow2::PORT]),
            "penumbra_overture" => ("penumbra_overture", &[super::profiles::penumbra_overture::PORT]),
            "thief2_metal_age" => ("thief2_metal_age", &[super::profiles::thief2_metal_age::PORT]),
            "gothic_coop" => ("gothic_coop", &[super::profiles::gothic_coop::PORT]),
            "gothic2_coop" => ("gothic2_coop", &[super::profiles::gothic2_coop::PORT]),
            "cultures2" => ("cultures2", &super::batch_lan::CULTURES_PORTS),
            "alien_nations" => ("alien_nations", &[2400,47624]),
            "soldat" => ("soldat", &[23073]),
            "opensoldat" => ("opensoldat", &[23073]),
            "openkeeper" => ("openkeeper", &[7575]),
            "midnight_club_la" => ("midnight_club_la", &[31000]),
            "gforce" => ("gforce", &[44139]),
            "hidden_dangerous2" => ("hidden_dangerous2", &[2302,31567,31568,31569,31570]),
            "amnesia_dark_descent" => ("amnesia_dark_descent", &[27960]),
            "jericho" => ("jericho", &[28100,28199]),
            "crysis" => ("crysis", &[64087]),
            "bmw_m3_challenge" => ("bmw_m3_challenge", &[34297,34298]),
            "zero_ad" => ("zero_ad", &[20595]),
            "juiced" => ("juiced", &[8666,8667]),
            "fear2" => ("fear2", &[27888]),
            "daikatana" => ("daikatana", &[27992]),
            "delta_force_bhd_coop" => ("delta_force_bhd_coop", &[32768]),
            "delta_force_bhd" => ("delta_force_bhd", &[17479,21575]),
            "midnight_club2" => ("midnight_club2", &[9741]),
            "toca_race_driver2" => ("toca_race_driver2", &[10975,10976]),
            "toca_race_driver3" => ("toca_race_driver3", &[3658,40777]),
            "vampire_redemption" => ("vampire_redemption", &[27960,47624]),
            "keeperfx" => ("keeperfx", &[5556]),
            "sm64coopdx" => ("sm64coopdx", &[7777]),
            "srb2" => ("srb2", &[5029]),
            "settlers4" => ("settlers4", &[3000, 3105]),
            "morrowind_tes3mp" => ("morrowind_tes3mp", &[25565]),
            "call_of_juarez" => ("call_of_juarez", &[26000, 26100]),
            "call_of_juarez_bound_in_blood" => ("call_of_juarez_bound_in_blood", &[27632]),
            "brothers_in_arms_earned_in_blood" => ("brothers_in_arms_earned_in_blood", &[7777, 7778, 8777]),
            "emulator_dolphin" => ("emulator_dolphin", &[2626]),
            "rise_of_the_triad_ludicrous" => ("rise_of_the_triad_ludicrous", &[5069]),
            "turok2_remastered" => ("turok2_remastered", &[5069]),
            "blood_refreshed_supply" => ("blood_refreshed_supply", &[5069]),
            "outlaws_remastered" => ("outlaws_remastered", &[5069]),
            "sin_gold" => ("sin_gold", &[27015]),
            "prey_2017_coop" => ("prey_2017_coop", &[super::profiles::prey_2017_coop::PORT]),
            "sin_reloaded" => ("sin_reloaded", &[28010]),
            "insane" => ("insane", &insane_ports),
            _ => return None,
        };
        let now = Instant::now();
        Some(Self {
            profile,
            role: if is_host { "HOST" } else { "JOIN" },
            ports: allowed.iter().map(|port| (*port, PortFlow::default())).collect(),
            started: now,
            last_report: now,
            empty_announced: false,
        })
    }

    pub fn set_game_ports(&mut self, ports: &[u16]) {
        self.ports = ports.iter().filter(|port| **port != 0)
            .map(|port| (*port, PortFlow::default())).collect();
    }

    pub fn local_tx(&mut self, port: u16, size: usize, now: Instant) {
        if size == 0 { return; }
        // Alien Nations receives on its advertised DP port but sends from a
        // separate ephemeral socket. Both socket boundaries belong to the
        // same helper channel; discovery stays on its own 47624 counter.
        let port = if self.profile == "alien_nations" && port != 47624 { 2400 } else { port };
        if let Some(flow) = self.ports.get_mut(&port) {
            flow.tx_packets = flow.tx_packets.saturating_add(1);
            flow.tx_bytes = flow.tx_bytes.saturating_add(size as u64);
            flow.last_tx = Some(now);
        }
    }

    pub fn local_rx(&mut self, port: u16, size: usize, now: Instant) {
        if size == 0 { return; }
        let port = if self.profile == "alien_nations" && port != 47624 { 2400 } else { port };
        if let Some(flow) = self.ports.get_mut(&port) {
            flow.rx_packets = flow.rx_packets.saturating_add(1);
            flow.rx_bytes = flow.rx_bytes.saturating_add(size as u64);
            flow.last_rx = Some(now);
        }
    }

    pub fn report(&mut self, now: Instant, final_report: bool) -> Vec<String> {
        if !final_report && now.saturating_duration_since(self.last_report) < Duration::from_secs(10) {
            return Vec::new();
        }
        self.last_report = now;
        let mut output = Vec::new();
        let any_traffic = self.ports.values().any(|flow| flow.tx_packets != 0 || flow.rx_packets != 0);
        if !any_traffic {
            if final_report || !self.empty_announced {
                output.push(format!(
                    "GNH UDP FLOW [{} {}{}]: no local game UDP payload observed after {} s. P2P readiness alone is not game traffic.",
                    self.profile, self.role, if final_report { " FINAL" } else { "" },
                    now.saturating_duration_since(self.started).as_secs(),
                ));
                self.empty_announced = true;
            }
            return output;
        }
        for (port, flow) in self.ports.iter_mut() {
            if flow.tx_packets == 0 && flow.rx_packets == 0 { continue; }
            // Keep active traffic and the final totals, without repeating the
            // same idle counters every ten seconds after a tested session ends.
            if !final_report && flow.tx_packets == flow.previous_tx && flow.rx_packets == flow.previous_rx {
                continue;
            }
            let idle = |last: Option<Instant>| last
                .map(|value| format!("{} ms", now.saturating_duration_since(value).as_millis()))
                .unwrap_or_else(|| "never".to_string());
            output.push(format!(
                "GNH UDP FLOW [{} {} port={}{}]: game->GNH packets={} bytes={} (+{} packets); GNH->game socket-send packets={} bytes={} (+{} packets); tx-idle={} rx-idle={}.",
                self.profile, self.role, port, if final_report { " FINAL" } else { "" },
                flow.tx_packets, flow.tx_bytes, flow.tx_packets.saturating_sub(flow.previous_tx),
                flow.rx_packets, flow.rx_bytes, flow.rx_packets.saturating_sub(flow.previous_rx),
                idle(flow.last_tx), idle(flow.last_rx),
            ));
            flow.previous_tx = flow.tx_packets;
            flow.previous_rx = flow.rx_packets;
            if flow.tx_packets > 0 && flow.rx_packets > 0 && !flow.bidirectional_announced {
                flow.bidirectional_announced = true;
                output.push(format!(
                    "GNH BIDIRECTIONAL UDP OBSERVED [{} {} port={}]: game socket payloads crossed the helper in both directions. This does not by itself prove session admission or exclude additional native-LAN traffic.",
                    self.profile, self.role, port,
                ));
            }
        }
        output
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn prey_counts_native_game_payloads_without_treating_proxy_or_control_as_game_traffic() {
        let mut diag = UdpFlowDiagnostics::for_profile("prey_2017_coop", false).unwrap();
        let now = diag.started;
        diag.local_tx(40000, 1200, now);
        diag.local_rx(3011, 1200, now);
        assert!(diag.report(now + Duration::from_secs(10), false)[0].contains("no local game UDP payload"));
        diag.local_tx(27015, 1200, now);
        assert!(!diag.report(now + Duration::from_secs(20), false).iter().any(|line| line.contains("BIDIRECTIONAL")));
        diag.local_rx(27015, 32, now);
        let messages = diag.report(now + Duration::from_secs(30), false);
        assert!(messages[0].contains("game->GNH packets=1 bytes=1200"));
        assert!(messages[0].contains("socket-send packets=1 bytes=32"));
        assert!(messages[1].contains("BIDIRECTIONAL UDP OBSERVED [prey_2017_coop JOIN port=27015]"));
    }

    #[test]
    fn longbow_flight_counts_native_26210_after_lobby_while_helper_ports_cannot_confirm_it() {
        for host in [true,false] {
            let mut diag=UdpFlowDiagnostics::for_profile("longbow2",host).unwrap();let now=diag.started;
            diag.local_tx(40000,99,now);diag.local_rx(3011,99,now);
            assert!(diag.report(now+Duration::from_secs(10),false)[0].contains("no local game UDP payload"));
            diag.local_tx(26210,120,now+Duration::from_secs(12));
            assert!(!diag.report(now+Duration::from_secs(20),false).iter().any(|line|line.contains("BIDIRECTIONAL")));
            diag.local_rx(26210,132,now+Duration::from_secs(22));
            let messages=diag.report(now+Duration::from_secs(30),false);
            assert!(messages[0].contains("game->GNH packets=1 bytes=120"));
            assert!(messages[0].contains("socket-send packets=1 bytes=132"));
            assert!(messages[1].contains("BIDIRECTIONAL UDP OBSERVED [longbow2"));
            assert!(messages[1].contains("port=26210]"));
        }
    }

    #[test]
    fn new_profiles_report_socket_payloads_and_alien_asymmetric_ports_share_one_channel() {
        for (profile,port) in [("cultures2",2302),("gforce",44139),("hidden_dangerous2",31568),
            ("amnesia_dark_descent",27960),("jericho",28100),("crysis",64087)] {
            let mut diag=UdpFlowDiagnostics::for_profile(profile,false).unwrap();let now=diag.started;
            diag.local_tx(port,42,now);diag.local_rx(port,73,now);
            let lines=diag.report(now+Duration::from_secs(10),false);
            assert!(lines.iter().any(|line|line.contains("BIDIRECTIONAL")),"{profile}");
        }
        let mut alien=UdpFlowDiagnostics::for_profile("alien_nations",true).unwrap();let now=alien.started;
        alien.local_tx(51472,42,now);alien.local_rx(47624,73,now);
        assert!(!alien.report(now+Duration::from_secs(10),false).iter().any(|line|line.contains("BIDIRECTIONAL")));
        alien.local_rx(2351,73,now);
        assert!(alien.report(now+Duration::from_secs(20),false).iter().any(|line|line.contains("BIDIRECTIONAL")));
    }

    #[test]
    fn one_direction_and_unrelated_ports_cannot_confirm_a_path() {
        let mut diag = UdpFlowDiagnostics::for_profile("srb2", false).unwrap();
        let now = diag.started;
        diag.local_tx(5029, 42, now);
        diag.local_rx(7777, 42, now);
        diag.local_rx(5029, 0, now);
        let messages = diag.report(now + Duration::from_secs(10), false);
        assert!(!messages.iter().any(|line| line.contains("BIDIRECTIONAL")));
        assert!(messages[0].contains("socket-send packets=0"));
    }

    #[test]
    fn dolphin_host_injection_is_not_a_reply_or_session_confirmation() {
        let mut diag = UdpFlowDiagnostics::for_profile("emulator_dolphin", true).unwrap();
        let now = diag.started;
        diag.local_rx(2626, 28, now);
        // The JOIN proxy port is not a native HOST game port.
        diag.local_tx(40000, 28, now);
        let sent_only = diag.report(now + Duration::from_secs(10), false);
        assert_eq!(sent_only.len(), 1);
        assert!(sent_only[0].contains("game->GNH packets=0"));
        assert!(sent_only[0].contains("socket-send packets=1 bytes=28"));
        assert!(!sent_only[0].contains("BIDIRECTIONAL"));
        diag.local_tx(2626, 32, now + Duration::from_secs(11));
        let replied = diag.report(now + Duration::from_secs(20), false);
        assert_eq!(replied.len(), 2);
        assert!(replied[1].contains("BIDIRECTIONAL UDP OBSERVED"));
        assert!(replied[1].contains("does not by itself prove session admission"));
    }

    #[test]
    fn counters_survive_windows_and_confirmation_is_emitted_once() {
        let mut diag = UdpFlowDiagnostics::for_profile("settlers4", true).unwrap();
        let now = diag.started;
        diag.local_rx(3105, 20, now);
        diag.local_tx(3105, 35, now);
        assert!(diag.report(now + Duration::from_secs(9), false).is_empty());
        let first = diag.report(now + Duration::from_secs(10), false);
        assert_eq!(first.len(), 2);
        let next = diag.report(now + Duration::from_secs(20), false);
        assert!(next.is_empty());
        diag.local_tx(3105, 10, now + Duration::from_secs(21));
        let resumed = diag.report(now + Duration::from_secs(30), false);
        assert_eq!(resumed.len(), 1);
        assert!(resumed[0].contains("packets=2 bytes=45 (+1 packets)"));
        assert!(!resumed[0].contains("BIDIRECTIONAL"));
        let final_lines = diag.report(now + Duration::from_secs(31), true);
        assert!(final_lines[0].contains("FINAL"));
        assert!(final_lines[0].contains("packets=2 bytes=45 (+0 packets)"));
    }
}
