//! Startup contracts for game-session routes and the new emulator presets.
//! Fail before opening sockets when a stale/mismatched profile would omit a
//! native game channel or point its fixed JOIN command at the wrong proxy.

use super::GameId;

pub fn validate(id: GameId, protocol: &str, local_base: u16, native_ports: &[u16]) -> Result<(), String> {
    let (name, expected, base, required): (&str, &str, Option<u16>, &[u16]) = match id {
        GameId::RedAlert3 => ("Red Alert 3","udp",None,&[8086,8087,8088,8089,8090,8091,8092,8093,8094,8095]),
        GameId::CncGeneralsZeroHourRemastered => ("Zero Hour Remastered","udp",None,&[8086,8088]),
        GameId::OpenKeeper => ("OpenKeeper","mixed",Some(7575),&[7575,7576,7577,7578]),
        GameId::Soldat => ("Soldat","udp",Some(40000),&[23073]),
        GameId::OpenSoldat => ("OpenSoldat","udp",Some(23073),&[23073]),
        GameId::MidnightClubLa => ("Midnight Club: Los Angeles","udp",Some(31000),&[31000]),
        GameId::BorderlandsPreSequel => ("Borderlands - The Pre-Sequel", "udp", Some(super::borderlands::GAME_PORT), super::profiles::borderlands_pre_sequel::PORTS),
        GameId::Borderlands => ("Borderlands (Classic)", "udp", Some(super::borderlands::GAME_PORT), super::profiles::borderlands::PORTS),
        GameId::Borderlands2 => ("Borderlands 2", "udp", Some(super::borderlands::GAME_PORT), super::profiles::borderlands_2::PORTS),
        GameId::Borderlands3 => ("Borderlands 3", "udp", Some(super::borderlands::GAME_PORT), super::profiles::borderlands_3::PORTS),
        GameId::SilentHill => ("Silent Hill", "udp", Some(super::profiles::silent_hill::LOCAL_BASE_PORT), super::profiles::silent_hill::PORTS),
        GameId::Jazzpunk => ("Jazzpunk: Director's Cut", "tcp", Some(super::profiles::jazzpunk::LOCAL_BASE_PORT), super::profiles::jazzpunk::PORTS),
        GameId::MegaManX => ("Mega Man X", "udp", Some(super::profiles::mega_man_x::LOCAL_BASE_PORT), super::profiles::mega_man_x::PORTS),
        GameId::HouseOfTheDead2 => ("The House of the Dead 2", "udp", Some(super::profiles::house_of_the_dead_2::LOCAL_BASE_PORT), super::profiles::house_of_the_dead_2::PORTS),
        GameId::CruisnUsa => ("Cruis'n USA", "tcp", Some(super::profiles::cruisinusa::LOCAL_BASE_PORT), super::profiles::cruisinusa::PORTS),
        GameId::DiabloFirstPerson => ("Diablo First Person", "tcp", Some(super::profiles::diablo_first_person::LOCAL_BASE_PORT), super::profiles::diablo_first_person::PORTS),
        GameId::Thug2Coop => ("Tony Hawk's Underground 2", "mixed", Some(super::profiles::thug2_coop::LOCAL_BASE_PORT), super::profiles::thug2_coop::PORTS),
        GameId::PenumbraBlackPlague => ("Penumbra: Black Plague", "udp", Some(super::profiles::penumbra_black_plague::LOCAL_BASE_PORT), super::profiles::penumbra_black_plague::PORTS),
        GameId::PenumbraRequiem => ("Penumbra: Requiem", "udp", Some(super::profiles::penumbra_requiem::LOCAL_BASE_PORT), super::profiles::penumbra_requiem::PORTS),
        GameId::Gothic3Together => ("Gothic 3", "udp", Some(super::profiles::gothic3_coop::LOCAL_BASE_PORT), super::profiles::gothic3_coop::PORTS),
        GameId::SubnauticaNitrox => ("Subnautica", "udp", Some(super::profiles::subnautica_nitrox::LOCAL_BASE_PORT), &[super::profiles::subnautica_nitrox::PORT]),
        GameId::TheLongDarkSkyCoop => ("The Long Dark", "udp", Some(super::profiles::the_long_dark::LOCAL_BASE_PORT), &[super::profiles::the_long_dark::PORT]),
        GameId::StardewValley => ("Stardew Valley", "udp", Some(super::profiles::stardew_valley::LOCAL_BASE_PORT), &[super::profiles::stardew_valley::PORT]),
        GameId::Longbow2 => ("Jane's Longbow 2", "mixed", Some(super::profiles::longbow2::LOCAL_BASE_PORT), &[super::profiles::longbow2::PORT]),
        GameId::PenumbraOverture => ("Penumbra: Overture", "udp", Some(super::profiles::penumbra_overture::LOCAL_BASE_PORT), &[super::profiles::penumbra_overture::PORT]),
        GameId::Thief2MetalAge => ("Thief 2 - The Metal Age", "udp", Some(super::profiles::thief2_metal_age::LOCAL_BASE_PORT), &[super::profiles::thief2_metal_age::PORT]),
        GameId::GothicCoop => ("Gothic", "udp", Some(super::profiles::gothic_coop::LOCAL_BASE_PORT), &[super::profiles::gothic_coop::PORT]),
        GameId::Gothic2Coop => ("Gothic 2", "udp", Some(super::profiles::gothic2_coop::LOCAL_BASE_PORT), &[super::profiles::gothic2_coop::PORT]),
        GameId::ZedOnline => ("Zed Online", "tcp", Some(8000), &[8000,8001,8002,8003,8004,8005,8006,8007,8008,8009]),
        GameId::StuntRally => ("Stunt Rally", "udp", Some(40000), &[4243]),
        GameId::Prey2017Coop => ("Prey (2017)", "udp", Some(super::profiles::prey_2017_coop::LOCAL_BASE_PORT), &[super::profiles::prey_2017_coop::PORT]),
        GameId::RevoltRvgl => ("Re-volt RVGL", "udp", Some(40000), &[2310]),
        GameId::Wargus => ("Wargus", "udp", Some(6660), &[6660]),
        GameId::Openclonk => ("OpenClonk", "tcp", Some(11111), &[11111,11112]),
        GameId::MinecraftJava => ("Minecraft Java Edition", "tcp", Some(25565), &[25565]),
        GameId::Insane => ("1NSANE", "directplay", Some(2300), &[]),
        GameId::AlienNations => ("Alien Nations", "directplay", Some(2300), &[]),
        GameId::Cultures2 => ("Cultures 2", "udp", Some(40000), &super::batch_lan::CULTURES_PORTS),
        GameId::HiddenDangerous2 => ("Hidden & Dangerous 2", "udp", Some(40000), &[2302,31567,31568,31569,31570]),
        GameId::Gforce => ("G-Force", "udp", Some(40000), &[44139]),
        GameId::AmnesiaDarkDescent => ("Amnesia: The Dark Descent", "udp", Some(27960), &[27960]),
        GameId::Timeshift => ("TimeShift", "udp", Some(40000), &[7777]),
        GameId::Darkwood => ("Darkwood", "mixed", Some(7777), &[7777,7778]),
        GameId::SkyrimTogetherReborn => ("The Elder Scrolls V: Skyrim Special Edition", "udp", Some(40000), &[10578]),
        GameId::Jericho => ("Clive Barker's Jericho", "udp", Some(40000), &[28100,28199]),
        GameId::DeltaForceBhdCoop => ("Delta Force: Black Hawk Down Coop", "udp", Some(40000), &[32768]),
        GameId::Crysis => ("Crysis", "tcp", Some(64288), &[64288]),
        GameId::Srb2 => ("Sonic Robo Blast 2", "udp", Some(40000), &[5029]),
        GameId::Settlers4 => ("The Settlers IV: Gold Edition", "mixed", Some(3000), &[3000,3105]),
        GameId::Sm64CoopDx => ("Super Mario 64", "udp", Some(40000), &[7777]),
        // Ordinary TCP listeners use their native port, not the UDP base.
        GameId::Devilutionx => ("Diablo / DevilutionX", "tcp", None, &[6112]),
        GameId::Terraria => ("Terraria", "tcp", None, &[super::profiles::terraria::PORT]),
        GameId::WormsWorldPartyRemastered => (
            "Worms World Party Remastered", "mixed", Some(super::profiles::worms_world_party_remastered::CAPTURE_PORT),
            &[super::profiles::worms_world_party_remastered::GAME_PORT, super::profiles::worms_world_party_remastered::DISCOVERY_PORT],
        ),
        GameId::MorrowindTes3mp => ("The Elder Scrolls III: Morrowind", "udp", Some(40000), &[25565]),
        GameId::CallOfJuarezBoundInBlood => ("Call of Juarez: Bound in Blood", "udp", Some(40000), &[27632]),
        GameId::CallOfJuarez => ("Call of Juarez", "udp", Some(40000), &[26000,26100]),
        GameId::BrothersInArmsEarnedInBlood => ("Brothers in Arms: Earned in Blood", "udp", Some(40000), &[7777,7778,8777]),
        // Jazz2's native socket adapter owns its fixed local endpoints.
        GameId::JazzJackrabbit2 => ("Jazz Jackrabbit 2", "tcp", None, &[10052]),
        GameId::Keeperfx => ("Dungeon Keeper / KeeperFX", "udp", Some(40000), &[5556]),
        GameId::BlackAndWhiteUltimate => ("Black & White: Ultimate", "tcp", Some(40000), &[2611,2612,6014]),
        GameId::EmulatorMesen => ("NES / Mesen", "tcp", None, &[2000]),
        GameId::EmulatorMesenS => ("SNES / Mesen-S", "tcp", None, &[2000]),
        GameId::EmulatorProject64 => ("Project64 / AQZ TCP", "tcp", None, &[6400]),
        GameId::EmulatorDolphin => ("Dolphin", "udp", Some(40000), &[2626]),
        GameId::EmulatorKegaFusion => ("Kega Fusion EX", "udp", Some(5394), &[5394]),
        _ => return Ok(()),
    };
    if protocol != expected {
        return Err(format!("{name} requires this GNH profile's {expected} transport. Restore its default protocol before starting."));
    }
    if base.is_some_and(|port| port != local_base) {
        return Err(format!("{name} requires JOIN helper base {} to match its game route. Restore this profile's defaults.", base.unwrap()));
    }
    if required.iter().any(|port| !native_ports.contains(port))
        || (matches!(id, GameId::Insane | GameId::AlienNations) && (2300..=2400).any(|port| !native_ports.contains(&port))) {
        return Err(format!("{name} is missing a required native game port in the GNH tunnel. Restore this profile's default port list."));
    }
    Ok(())
}

/// Validate the same helper range passed to the native LAN launch command.
pub fn validate_helper_port_range(native_count: usize, bind_ports: &[u16], helper_base: u16) -> Result<(), String> {
    let last_offset = native_count.checked_sub(1).and_then(|n| u16::try_from(n).ok())
        .ok_or_else(|| "Legacy LAN route has no valid native port range.".to_string())?;
    if helper_base == 0 { return Err("Direct IP route-hook ports must be non-zero.".to_string()); }
    let end = helper_base.checked_add(last_offset)
        .ok_or_else(|| "Legacy LAN helper port range exceeds 65535.".to_string())?;
    if bind_ports.iter().any(|port| (helper_base..=end).contains(port)) {
        return Err("Choose helper ports separate from the game's native LAN ports.".to_string());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_session_requires_the_right_transport_and_all_native_channels() {
        let cases: &[(GameId,&str,u16,&[u16])] = &[
            (GameId::SubnauticaNitrox,"udp",11000,&[11000]),
            (GameId::TheLongDarkSkyCoop,"udp",37855,&[37855]),
            (GameId::StardewValley,"udp",24642,&[24642]),
            (GameId::Longbow2,"mixed",40000,&[26210]),
            (GameId::Prey2017Coop,"udp",40000,&[27015]),
            (GameId::Cultures2,"udp",40000,&super::super::batch_lan::CULTURES_PORTS),
            (GameId::HiddenDangerous2,"udp",40000,&[2302,31567,31568,31569,31570]),
            (GameId::Gforce,"udp",40000,&[44139]),
            (GameId::AmnesiaDarkDescent,"udp",27960,&[27960]),
            (GameId::Timeshift,"udp",40000,&[7777]),
            (GameId::Darkwood,"mixed",7777,&[7777,7778]),
            (GameId::SkyrimTogetherReborn,"udp",40000,&[10578]),
            (GameId::Jericho,"udp",40000,&[28100,28199]),
            (GameId::SilentHill,"udp",25567,&[25567]),
            (GameId::Jazzpunk,"tcp",27960,&[27960]),
            (GameId::MegaManX,"udp",7777,&[7777]),
            (GameId::HouseOfTheDead2,"udp",27015,&[27015]),
            (GameId::CruisnUsa,"tcp",47630,&[47630]),
            (GameId::Crysis,"tcp",64288,&[64288]),
            (GameId::EmulatorMesen,"tcp",40000,&[2000]),
            (GameId::EmulatorMesenS,"tcp",40000,&[2000]),
            (GameId::EmulatorProject64,"tcp",40000,&[6400]),
            (GameId::EmulatorDolphin,"udp",40000,&[2626]),
            (GameId::EmulatorKegaFusion,"udp",5394,&[5394]),
            (GameId::Srb2,"udp",40000,&[5029]),
            (GameId::Settlers4,"mixed",3000,&[3000,3105]),
            (GameId::Sm64CoopDx,"udp",40000,&[7777]),
            (GameId::Devilutionx,"tcp",40000,&[6112]),
            (GameId::Terraria,"tcp",40000,&[7777]),
            (GameId::WormsWorldPartyRemastered,"mixed",40172,&[17011,17012]),
            (GameId::MorrowindTes3mp,"udp",40000,&[25565]),
            (GameId::CallOfJuarezBoundInBlood,"udp",40000,&[27632]),
            (GameId::CallOfJuarez,"udp",40000,&[26000,26100]),
            (GameId::BrothersInArmsEarnedInBlood,"udp",40000,&[7777,7778,8777]),
            (GameId::JazzJackrabbit2,"tcp",40000,&[10052]),
            (GameId::Keeperfx,"udp",40000,&[5556]),
            (GameId::BlackAndWhiteUltimate,"tcp",40000,&[2611,2612,6014]),
        ];
        for &(id,protocol,base,ports) in cases {
            assert!(validate(id,protocol,base,ports).is_ok(),"{id:?}");
            assert!(validate(id,if protocol=="udp"{"tcp"}else{"udp"},base,ports).is_err(),"{id:?}");
            assert!(validate(id,protocol,base,&ports[1..]).is_err(),"{id:?}");
        }
        let ports: Vec<_> = (2300..=2400).collect();
        for id in [GameId::Insane, GameId::AlienNations] {
            assert!(validate(id,"directplay",2300,&ports).is_ok());
            assert!(validate(id,"directplay",2300,&ports[..100]).is_err());
            assert!(validate(id,"udp",2300,&ports).is_err());
            assert!(validate(id,"directplay",40000,&ports).is_err());
        }
        for &(id,protocol,base,ports) in &cases[..6] {
            assert!(validate(id,protocol,base+1,ports).is_err(),"{id:?}");
        }
    }

    #[test]
    fn local_proxy_validation_is_scoped_and_tcp_does_not_depend_on_udp_base() {
        assert!(validate(GameId::Srb2,"udp",2300,&[5029]).is_err());
        assert!(validate(GameId::BlackAndWhiteUltimate,"tcp",2300,&[2611,2612,6014]).is_err());
        assert!(validate(GameId::Devilutionx,"tcp",2300,&[6112]).is_ok());
        assert!(validate(GameId::JazzJackrabbit2,"tcp",2300,&[10052]).is_ok());
        assert!(validate(GameId::EmulatorDolphin,"udp",2626,&[2626]).is_err());
        assert!(validate(GameId::EmulatorDolphin,"udp",40000,&[40000]).is_err());
        assert!(validate(GameId::EmulatorMesen,"tcp",40000,&[8888]).is_err());
        assert!(validate(GameId::EmulatorMesenS,"tcp",40000,&[8888]).is_err());
        assert!(validate(GameId::EmulatorKegaFusion,"udp",40000,&[5394]).is_err());
        assert!(validate(GameId::EmulatorProject64,"tcp",2300,&[6400]).is_ok());
        assert!(validate(GameId::Custom,"mixed",45000,&[12345]).is_ok());
        assert!(validate(GameId::Quake2,"udp",40001,&[27910]).is_ok());
    }

}
