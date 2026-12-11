#[test]
fn survival_coop_routes_are_distinct_loopback_udp_contracts_with_real_payload_counters() {
    use std::time::{Duration, Instant};
    for (profile, id, port) in [
        ("subnautica_nitrox", games::GameId::SubnauticaNitrox, 11000),
        ("the_long_dark", games::GameId::TheLongDarkSkyCoop, 37855),
    ] {
        let game = games::resolve(profile);
        assert_eq!(game.id,id);
        assert!(!game.policy.lithtech_family && !game.policy.directplay_local_interface_host);
        assert!(games::batch_lan::resolve(id).is_none());
        assert!(games::route_contract::validate(id,"udp",port,&[port]).is_ok());
        assert!(games::route_contract::validate(id,"mixed",port,&[port]).is_err());
        assert!(games::route_contract::validate(id,"udp",40000,&[port]).is_err());
        assert!(games::route_contract::validate(id,"udp",port,&[port+1]).is_err());
        for host in [true,false] {
            let mut flow=games::udp_flow_diag::UdpFlowDiagnostics::for_profile(profile,host).unwrap();
            let now=Instant::now();flow.local_tx(port,61,now);flow.local_rx(port,1200,now);
            flow.local_tx(47584,12345,now);
            let report=flow.report(now+Duration::from_secs(11),false).join("\n");
            assert!(report.contains(&format!("{profile} {} port={port}",if host {"HOST"} else {"JOIN"})));
            assert!(report.contains("game->GNH packets=1 bytes=61"));
            assert!(report.contains("GNH->game socket-send packets=1 bytes=1200"));
            assert!(report.contains("BIDIRECTIONAL UDP OBSERVED"));
        }
    }
}

#[test]
fn optional_skycoop_voice_uses_its_native_port_without_changing_other_profile_policies() {
    let sky=games::resolve("the_long_dark");
    assert!(sky.policy.exact_udp_local_ports);
    // VoicePort is zero/disabled upstream by default. An explicitly enabled
    // voice port can be added without an offset that would miss the mod's port.
    assert!(games::route_contract::validate(sky.id,"udp",37855,&[37855,37850]).is_ok());
    assert!(!games::resolve("subnautica_nitrox").policy.exact_udp_local_ports);
    assert!(!games::resolve("stardew_valley").policy.exact_udp_local_ports);
    assert!(!games::resolve("prey_2017_coop").policy.exact_udp_local_ports);
}
