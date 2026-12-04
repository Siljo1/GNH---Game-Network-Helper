use std::collections::HashMap;
/* PRODUCTION_ITEMS */

fn old_config(profile: &str, port: &str) -> AppConfig {
    AppConfig {
        direct_profile: profile.into(), direct_protocol: "mixed".into(),
        direct_udp_ports: port.into(), direct_bind_ip: "::1".into(),
        direct_target_ip: "fd00::1".into(), direct_local_base_port: 40000,
        data_transport: "tcp".into(), room_code: "ABC123".into(),
        direct_game_executables: HashMap::from([(profile.into(), "D:\\Custom\\game.exe".into())]),
        direct_game_arguments: HashMap::from([(profile.into(), "custom options".into())]),
        ..AppConfig::default()
    }
}

#[test]
fn old_saved_ports_migrate_to_the_captured_ipv4_routes() {
    for (profile, old, port) in [
        ("rise_of_the_triad_ludicrous", "5029", 5069),
        ("turok2_remastered", "5029", 5069),
        ("blood_refreshed_supply", "5029", 5069),
        ("outlaws_remastered", "5029", 5069),
        ("sin_gold", "22450", 27015),
        ("sin_reloaded", "5029", 28010),
    ] {
        let mut cfg = old_config(profile, old);
        let paths = cfg.direct_game_executables.clone();
        let arguments = cfg.direct_game_arguments.clone();
        normalize_captured_lan_config(&mut cfg);
        assert_eq!(cfg.direct_udp_ports, port.to_string());
        assert_eq!(cfg.direct_local_base_port, port);
        assert_eq!(cfg.direct_protocol, "udp");
        assert_eq!(cfg.data_transport, "udp");
        assert_eq!(cfg.direct_bind_ip, "127.0.0.1");
        assert_eq!(cfg.direct_target_ip, "127.0.0.1");
        assert_eq!(cfg.direct_game_executables, paths);
        assert_eq!(cfg.direct_game_arguments, arguments);
        assert_eq!(cfg.room_code, "ABC123");
        assert!(cfg.captured_lan_defaults_v1);
    }
}

#[test]
fn rott_stays_ipv4_after_runtime_config_is_changed_to_ipv6() {
    let mut cfg = old_config("rise_of_the_triad_ludicrous", "5069");
    cfg.captured_lan_defaults_v1 = true;
    normalize_captured_lan_config(&mut cfg);
    assert_eq!(cfg.direct_bind_ip, "127.0.0.1");
    assert_eq!(cfg.direct_target_ip, "127.0.0.1");
    assert_eq!(cfg.direct_local_base_port, 5069);
}

#[test]
fn explicit_ports_and_later_intentional_5029_values_survive() {
    let mut cfg = old_config("turok2_remastered", "54321");
    normalize_captured_lan_config(&mut cfg);
    assert_eq!(cfg.direct_udp_ports, "54321");
    cfg.direct_udp_ports = "5029".into();
    normalize_captured_lan_config(&mut cfg);
    assert_eq!(cfg.direct_udp_ports, "5029");
    assert_eq!(cfg.direct_local_base_port, 5069);
}

#[test]
fn existing_game_routes_are_not_reconfigured() {
    for profile in ["quake3", "road_rash", "road_rash_30th_anniversary", "emulator_dolphin", "custom"] {
        let mut cfg = old_config(profile, "9999");
        normalize_captured_lan_config(&mut cfg);
        assert_eq!(cfg.direct_udp_ports, "9999");
        assert_eq!(cfg.direct_local_base_port, 40000);
        assert_eq!(cfg.direct_protocol, "mixed");
        assert_eq!(cfg.data_transport, "tcp");
        assert_eq!(cfg.direct_bind_ip, "::1");
        assert_eq!(cfg.direct_target_ip, "fd00::1");
    }
}

#[test]
fn cultures_roles_upgrade_the_old_single_port_without_losing_saved_launch_settings() {
    let mut cfg = old_config("cultures2", "2302");
    cfg.captured_lan_defaults_v1 = true;
    cfg.direct_game_ports = HashMap::from([
        ("cultures2".into(), "2302".into()),
        ("cultures2:host".into(), "2302".into()),
        ("cultures2:join".into(), "2302".into()),
        ("crysis:join".into(), "64087".into()),
    ]);
    let paths = cfg.direct_game_executables.clone();
    let arguments = cfg.direct_game_arguments.clone();
    for _ in 0..2 {
        normalize_captured_lan_config(&mut cfg);
        assert_eq!(cfg.direct_udp_ports, "2302-2400");
        for key in ["cultures2", "cultures2:host", "cultures2:join"] {
            assert_eq!(cfg.direct_game_ports[key], "2302-2400");
        }
        assert_eq!(cfg.direct_game_ports["crysis:join"], "64288");
        assert_eq!(cfg.direct_game_executables, paths);
        assert_eq!(cfg.direct_game_arguments, arguments);
    }
}

#[test]
fn zero_ad_uses_its_native_join_port_and_keeps_saved_paths_and_role_arguments() {
    let mut cfg = old_config("zero_ad", "20595");
    let paths = cfg.direct_game_executables.clone();
    let arguments = cfg.direct_game_arguments.clone();
    normalize_captured_lan_config(&mut cfg);
    assert_eq!(cfg.direct_local_base_port, 20595);
    assert_eq!(cfg.direct_udp_ports, "20595");
    assert_eq!(cfg.direct_bind_ip, "127.0.0.1");
    assert_eq!(cfg.direct_target_ip, "127.0.0.1");
    assert_eq!(cfg.direct_protocol, "udp");
    assert_eq!(cfg.direct_game_executables, paths);
    assert_eq!(cfg.direct_game_arguments, arguments);
    assert_eq!(cfg.room_code, "ABC123");
}

#[test]
fn crysis_migrates_from_the_disabled_udp_test_to_native_code_transport() {
    let mut cfg=old_config("crysis","64087");
    cfg.direct_game_ports.insert("crysis:host".into(),"64087".into());
    cfg.direct_game_ports.insert("crysis:join".into(),"64087".into());
    cfg.direct_game_arguments.insert("crysis:host".into(),"+coop_relay_enable 0 +coop_cloud 0 +sv_port 64087".into());
    cfg.direct_game_arguments.insert("crysis:join".into(),"+coop_relay_enable 0 +coop_cloud 0".into());
    cfg.direct_game_arguments.insert("quake2:host".into(),"+custom preset".into());
    let paths=cfg.direct_game_executables.clone();
    for _ in 0..2 {
        normalize_captured_lan_config(&mut cfg);
        assert_eq!(cfg.direct_protocol,"tcp");assert_eq!(cfg.data_transport,"tcp");
        assert_eq!(cfg.direct_udp_ports,"64288");assert_eq!(cfg.direct_local_base_port,64288);
        assert_eq!(cfg.direct_game_ports["crysis:host"],"64288");assert_eq!(cfg.direct_game_ports["crysis:join"],"64288");
        assert_eq!(cfg.direct_game_arguments["crysis:host"],"+sv_port 64087");assert_eq!(cfg.direct_game_arguments["crysis:join"],"");
        assert_eq!(cfg.direct_game_arguments["quake2:host"],"+custom preset");assert_eq!(cfg.direct_game_executables,paths);
    }
}

#[test]
fn hd2_completes_the_four_port_native_block_without_changing_custom_settings() {
    let mut cfg=old_config("hidden_dangerous2","2302,31567-31568");
    cfg.direct_game_ports.insert("hidden_dangerous2:host".into(),"2302, 31567, 31568".into());
    cfg.direct_game_ports.insert("hidden_dangerous2:join".into(),"2302,31567-31568".into());
    cfg.direct_game_ports.insert("custom:host".into(),"54321".into());
    let args=cfg.direct_game_arguments.clone();let paths=cfg.direct_game_executables.clone();
    normalize_captured_lan_config(&mut cfg);
    assert_eq!(cfg.direct_udp_ports,"2302,31567-31570");
    for key in ["hidden_dangerous2:host","hidden_dangerous2:join"] {assert_eq!(cfg.direct_game_ports[key],"2302,31567-31570");}
    assert_eq!(cfg.direct_game_ports["custom:host"],"54321");assert_eq!(cfg.direct_game_arguments,args);assert_eq!(cfg.direct_game_executables,paths);
}
