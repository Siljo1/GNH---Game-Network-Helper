
#[cfg(test)]
mod coop_132_contracts {
    use super::*;

    #[test]
    fn new_coop_profiles_repair_stale_transport_and_keep_game_endpoints_local() {
        use games::GameId;
        let cases = [
            ("borderlands_pre_sequel", GameId::BorderlandsPreSequel, "udp", "7777,14001", 7777, vec![7777,14001]),
            ("borderlands", GameId::Borderlands, "udp", "7777,14001", 7777, vec![7777,14001]),
            ("borderlands_2", GameId::Borderlands2, "udp", "7777,14001", 7777, vec![7777,14001]),
            ("borderlands_3", GameId::Borderlands3, "udp", "7777,8675,14001", 7777, vec![7777,8675,14001]),
            ("diablo_first_person", GameId::DiabloFirstPerson, "tcp", "6112", 6112, vec![6112]),
            ("thug2_coop", GameId::Thug2Coop, "mixed", "5153,5154", 5153, vec![5153,5154]),
            ("penumbra_black_plague", GameId::PenumbraBlackPlague, "udp", "7790", 7790, vec![7790]),
            ("penumbra_requiem", GameId::PenumbraRequiem, "udp", "7790", 7790, vec![7790]),
            ("gothic3_coop", GameId::Gothic3Together, "udp", "34567", 34567, vec![34567]),
        ];
        for (profile, id, protocol, ports, base, native) in cases {
            let mut cfg = AppConfig { direct_profile:profile.into(), direct_protocol:"directplay".into(),
                direct_udp_ports:"1234".into(), direct_local_base_port:40000,
                direct_bind_ip:"192.0.2.10".into(), direct_target_ip:"192.0.2.20".into(), ..AppConfig::default() };
            cfg.direct_game_executables.insert(profile.into(), "E:\\chosen launcher.exe".into());
            cfg.direct_game_arguments.insert(format!("{profile}:join"), "--my-arguments".into());
            normalize_captured_lan_config(&mut cfg);
            assert_eq!(games::resolve(profile).id, id);
            assert_eq!(cfg.direct_protocol, protocol); assert_eq!(cfg.direct_udp_ports, ports);
            assert_eq!(cfg.direct_local_base_port, base);
            assert_eq!(cfg.direct_bind_ip,"127.0.0.1"); assert_eq!(cfg.direct_target_ip,"127.0.0.1");
            assert_eq!(cfg.direct_game_executables[profile],"E:\\chosen launcher.exe");
            assert_eq!(cfg.direct_game_arguments[&format!("{profile}:join")],"--my-arguments");
            assert!(games::route_contract::validate(id,protocol,base,&native).is_ok());
            assert!(games::route_contract::validate(id,protocol,40001,&native).is_err());
            assert!(games::route_contract::validate(id,protocol,base,&[]).is_err());
        }
    }

    #[test]
    fn thug2_story_sync_tcp_never_becomes_an_extra_udp_listener() {
        use games::{GameId,profiles::thug2_coop};
        let (tcp,udp)=thug2_coop::transport_ports(GameId::Thug2Coop).unwrap();
        assert_eq!(tcp,&[5154]); assert_eq!(udp,&[5153]); assert!(!udp.contains(&5154));
        for id in [GameId::DiabloFirstPerson,GameId::PenumbraBlackPlague,GameId::PenumbraRequiem,GameId::Gothic3Together,GameId::Longbow2,GameId::Devilutionx] {
            assert!(thug2_coop::transport_ports(id).is_none());
        }
        assert!(games::route_contract::validate(GameId::Thug2Coop,"udp",5153,&[5153,5154]).is_err());
        assert!(games::route_contract::validate(GameId::Thug2Coop,"mixed",5153,&[5153]).is_err());
    }

    #[test]
    fn the_new_coop_normalizer_does_not_change_custom_routes() {
        let mut cfg=AppConfig { direct_profile:"custom".into(),direct_protocol:"tcp".into(),
            direct_udp_ports:"4444".into(),direct_local_base_port:4321,
            direct_bind_ip:"192.0.2.10".into(),direct_target_ip:"192.0.2.20".into(),..AppConfig::default() };
        normalize_captured_lan_config(&mut cfg);
        assert_eq!(cfg.direct_protocol,"tcp"); assert_eq!(cfg.direct_udp_ports,"4444");
        assert_eq!(cfg.direct_local_base_port,4321);assert_eq!(cfg.direct_bind_ip,"192.0.2.10");assert_eq!(cfg.direct_target_ip,"192.0.2.20");
    }
}
