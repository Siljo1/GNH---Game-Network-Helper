//! Per-game protocol isolation layer.
//!
//! Every non-IPXWrapper frontend profile resolves to its own GameId and profile
//! module. Shared UDP/TCP relay mechanics stay in main.rs, but game-specific
//! switches are sourced only from the selected module. IPXWrapper titles remain
//! intentionally grouped in ipxwrapper.rs.

pub mod coop_lan;
pub mod hotd2_lobby;
pub mod borderlands;
pub mod ipx_path;
pub mod ipxwrapper;
pub mod profiles;
pub mod longbow2_ping;
pub mod longbow2_channel_ping;
pub mod udp_flow_diag;
pub mod route_contract;
pub mod captured_lan;
pub mod batch_lan;
pub mod batch_discovery;
pub mod batch_udp;
pub mod dp8_route;
pub mod dp8_session;
pub mod local_udp_target;
pub mod new_game_launch;
#[cfg(windows)]
pub mod crysis_coop;
#[cfg(windows)]
pub mod legacy_lan_route;
#[cfg(windows)]
pub mod overlapped_udp;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum GameId {
    BorderlandsPreSequel,
    Borderlands,
    Borderlands2,
    Borderlands3,
    SilentHill,
    Jazzpunk,
    MegaManX,
    HouseOfTheDead2,
    CruisnUsa,
    DiabloFirstPerson,
    Thug2Coop,
    PenumbraBlackPlague,
    PenumbraRequiem,
    Gothic3Together,
    SubnauticaNitrox,
    TheLongDarkSkyCoop,
    StardewValley,
    Longbow2,
    PenumbraOverture,
    Thief2MetalAge,
    GothicCoop,
    Gothic2Coop,
    ZedOnline,
    StuntRally,
    Prey2017Coop,
    RevoltRvgl,
    Wargus,
    Openclonk,

    SkyrimTogetherReborn,
    Darkwood,
    Timeshift,
    Cultures2,
    AlienNations,
    Gforce,
    HiddenDangerous2,
    AmnesiaDarkDescent,
    Jericho,
    Crysis,
    CncGenerals,
    CncGeneralsZeroHour,
    Battlefield1942,
    BattlefieldVietnam,
    Gta3Gtac,
    GtaViceCityGtac,
    GtaSanAndreasGtac,
    Gta4Gtac,
    CodenameEagle,
    Flatout2,
    Quake2,
    Quake3,
    Ut99,
    AgeOfMythology,
    AgeOfMythologyTitans,
    Battlezone,
    Battlefield2,
    CallOfDuty,
    CallOfDuty2,
    Descent3,
    EmpireEarth,
    Hexen2,
    Hexen2Portals,
    JediAcademy,
    Kingpin,
    MidtownMadness,
    MidtownMadness2,
    Mohaa,
    Nfs2,
    Nfs3,
    NfsHighStakes,
    NfsPorsche,
    NfsHp2,
    NfsUnderground,
    NfsUnderground2,
    NfsMostWanted,
    NfsProstreet,
    NfsShift,
    NfsRivals,
    Quake,
    Revolt,
    Rtcw,
    Rune,
    SeriousSamFe,
    SeriousSamSe,
    SoldierOfFortune,
    Starcraft,
    Tribes,
    Tribes2,
    Unreal,
    Ut2004,
    WolfEt,
    AliensVsPredator2,
    DeusEx,
    HalfLife,
    HalfLifeBlueShift,
    HalfLifeOpposingForce,
    Igi2,
    MedalOfHonorSpearhead,
    MedalOfHonorBreakthrough,
    Nolf,
    Nolf2,
    SoldierOfFortune2,
    AgeOfEmpires,
    AgeOfEmpires2,
    DungeonKeeper2,
    CncGeneralsZeroHourRemastered,
    RedAlert3,
    MidnightClubLa,
    Soldat,
    OpenSoldat,
    OpenKeeper,
    MotocrossMadness,
    MotocrossMadness2,
    SegaRally2,
    Toca2,
    Carmageddon2,
    Forsaken,
    Heroes3,
    Interstate76,
    Interstate76Nitro,
    Interstate82,
    Diablo2,
    StarTrekAwayTeam,
    StarWarsGb,
    StarWarsGbCloneCampaigns,
    StrongholdCrusader,
    TotalAnnihilation,
    Commandos,
    CommandosBcd,
    Blood2,
    Blood2Nightmare,
    CarmageddonTdr2000,
    ColinMcraeRally2,
    Outlaws,
    Swat3,
    RoadRash,
    RoadRash30thAnniversary,
    RiseOfTheTriadLudicrous,
    SinGold,
    SinReloaded,
    BloodRefreshedSupply,
    Turok2Remastered,
    OutlawsRemastered,
    Terraria,
    WormsWorldPartyRemastered,
    Claw,
    CrimsonSkies,
    Mechwarrior3,
    Mechwarrior4,
    Myth3,
    WheelOfTime,
    Swat4StetchkovSyndicate,
    FarCry,
    FarCry2,
    PainkillerBlack,
    SacredGold,
    Sacred2Gold,
    GunsGoreCannoli2,
    Openttd,
    AtomicBombermanFanRemake,
    MinecraftJava,
    AtomicBombermanAndreiAce,
    AtomicBombermanElraro,
    OpenAtomicBomberman97,
    BattleCity,
    KnightsAndMerchants,
    RollercoasterTycoon2,
    Simcity4,
    SimpsonsHitAndRun,
    LegoRacersStepOnIt,
    JazzJackrabbit2,
    BlackAndWhiteUltimate,
    Keeperfx,
    Devilutionx,
    MorrowindTes3mp,
    CallOfJuarezBoundInBlood,
    CallOfJuarez,
    BrothersInArmsEarnedInBlood,
    Sm64CoopDx,
    Srb2,
    Insane,
    Settlers4,
    Settlers3,
    Settlers2Rttr,
    Xiii,
    DirectplayGeneric,
    Custom,
    IpxWrapper,
    EmulatorMesen,
    EmulatorMesenS,
    EmulatorProject64,
    EmulatorDolphin,
    EmulatorKegaFusion,
    BmwM3Challenge,
    ZeroAd,
    Juiced,
    Fear2,
    Daikatana,
    DeltaForceBhd,
    DeltaForceBhdCoop,
    MidnightClub2,
    TocaRaceDriver2,
    TocaRaceDriver3,
    VampireRedemption,
    Unknown,
}


#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct DirectPlayProfilePolicy {
    pub sanitize_public_wan_sockaddr: bool,
    pub preserve_enum_reply_sockaddr: bool,
    pub rewrite_nested_winsock_spdata: bool,
    pub virtual_tcp_identity: bool,
    pub virtual_udp_identity: bool,
    pub parallel_reverse_callbacks: bool,
    pub callback_history_fallback: bool,
    pub logical_service_port: u16,
    pub reverse_callback_source_port: u16,
}

pub fn isolated_directplay_policy(id: GameId) -> Option<DirectPlayProfilePolicy> {
    match id {
        GameId::Mechwarrior4 => Some(profiles::mechwarrior4::DIRECTPLAY_POLICY),
        GameId::Revolt => Some(profiles::revolt::DIRECTPLAY_POLICY),
        GameId::Insane => Some(profiles::insane::DIRECTPLAY_POLICY),
        GameId::AlienNations => Some(profiles::alien_nations::DIRECTPLAY_POLICY),
        _ => None,
    }
}

#[derive(Debug, Clone, Copy)]
pub struct GamePolicy {
    pub nfs_underground: bool,
    pub nfs_most_wanted: bool,
    pub nfs_prostreet: bool,
    pub nfs_shift: bool,
    pub dungeon_keeper2: bool,
    #[allow(dead_code)] // retained in isolated policy registry; current bridge path does not read this flag directly
    pub serious_sam_fe: bool,
    #[allow(dead_code)] // retained in isolated policy registry; current bridge path does not read this flag directly
    pub serious_sam_se: bool,
    #[allow(dead_code)] // retained in isolated policy registry; current bridge path does not read this flag directly
    pub openttd: bool,
    #[allow(dead_code)] // retained in isolated policy registry; current bridge path does not read this flag directly
    pub nolf: bool,
    pub nolf2: bool,
    #[allow(dead_code)] // retained in isolated policy registry; current bridge path does not read this flag directly
    pub avp2: bool,
    pub battlezone_anet: bool,
    pub interstate_anet: bool,
    pub swat3: bool,
    pub turok2: bool,
    pub directplay_local_interface_host: bool,
    pub exact_udp_local_ports: bool,
    pub lithtech_family: bool,
    pub preserve_host_source_port: bool,
    pub quake_datagram_candidate: bool,
 }

impl GamePolicy {
    pub const GENERIC: Self = Self {
        nfs_underground: false,
        nfs_most_wanted: false,
        nfs_prostreet: false,
        nfs_shift: false,
        dungeon_keeper2: false,
        serious_sam_fe: false,
        serious_sam_se: false,
        openttd: false,
        nolf: false,
        nolf2: false,
        avp2: false,
        battlezone_anet: false,
        interstate_anet: false,
        swat3: false,
        turok2: false,
        directplay_local_interface_host: false,
        exact_udp_local_ports: false,
        lithtech_family: false,
        preserve_host_source_port: false,
        quake_datagram_candidate: false,
    };
}

#[derive(Debug, Clone, Copy)]
pub struct GameSpec {
    pub id: GameId,
    pub profile: &'static str,
    pub policy: GamePolicy,
}

#[derive(Debug, Clone, Copy)]
pub struct ResolvedGame {
    pub id: GameId,
    pub policy: GamePolicy,
}

pub fn is_road_rash(id: GameId) -> bool {
    matches!(id, GameId::RoadRash | GameId::RoadRash30thAnniversary)
}

#[cfg(test)]
mod added_game_tests {
    use super::*;

    #[test]
    fn anniversary_selects_the_existing_road_rash_transport() {
        assert!(is_road_rash(resolve("road_rash").id));
        assert!(is_road_rash(resolve("road_rash_30th_anniversary").id));
        assert!(!is_road_rash(resolve("sin_gold").id));
    }

    #[test]
    fn turok_remaster_does_not_inherit_the_retail_cd_socket_policy() {
        assert_eq!(resolve("turok2").id, GameId::Unknown);
        assert!(profiles::resolve("turok2").is_none());
        let remaster = resolve("turok2_remastered");
        assert_eq!(remaster.id, GameId::Turok2Remastered);
        assert!(!remaster.policy.turok2);
        assert!(!remaster.policy.exact_udp_local_ports);
    }

    #[test]
    fn all_seven_additions_have_distinct_registered_profiles() {
        let ids: std::collections::HashSet<_> = [
            "road_rash_30th_anniversary", "rise_of_the_triad_ludicrous",
            "sin_gold", "sin_reloaded", "blood_refreshed_supply",
            "turok2_remastered", "outlaws_remastered",
        ].iter().map(|key| {
            let game = resolve(key);
            assert_ne!(game.id, GameId::Unknown);
            game.id
        }).collect();
        assert_eq!(ids.len(), 7);
    }
}

pub fn is_native_emulator(id: GameId) -> bool {
    matches!(id, GameId::EmulatorMesen | GameId::EmulatorMesenS | GameId::EmulatorProject64
        | GameId::EmulatorDolphin | GameId::EmulatorKegaFusion)
}

pub fn resolve(profile: &str) -> ResolvedGame {
    let normalized = profile.trim().to_ascii_lowercase();
    if ipxwrapper::contains(&normalized) {
        return ResolvedGame { id: GameId::IpxWrapper, policy: GamePolicy::GENERIC };
    }
    if let Some(spec) = profiles::resolve(&normalized) {
        debug_assert_eq!(spec.profile, normalized);
        return ResolvedGame { id: spec.id, policy: spec.policy };
    }
    ResolvedGame { id: GameId::Unknown, policy: GamePolicy::GENERIC }
}

pub mod openclonk_reference;

#[cfg(test)]
mod four_games_121_tests {
    use super::*;
    #[test]
    fn new_games_have_separate_identities_exact_contracts_and_no_legacy_policy_leak() {
        let profiles = [
            ("penumbra_overture", GameId::PenumbraOverture, 40000, 7777),
            ("thief2_metal_age", GameId::Thief2MetalAge, 40000, 5198),
            ("gothic_coop", GameId::GothicCoop, 1234, 1234),
            ("gothic2_coop", GameId::Gothic2Coop, 1234, 1234),
        ];
        let mut ids = std::collections::HashSet::new();
        for (profile, id, base, port) in profiles {
            let game = resolve(profile); assert_eq!(game.id, id); assert!(ids.insert(id));
            assert!(route_contract::validate(id, "udp", base, &[port]).is_ok());
            assert!(route_contract::validate(id, "tcp", base, &[port]).is_err());
            assert!(route_contract::validate(id, "udp", base, &[port + 1]).is_err());
            assert!(!game.policy.lithtech_family && !game.policy.directplay_local_interface_host);
            let flow = udp_flow_diag::UdpFlowDiagnostics::for_profile(profile, false); assert!(flow.is_some());
        }
        assert_eq!(batch_lan::resolve(GameId::Thief2MetalAge).unwrap().key, 55027);
        assert!(batch_lan::resolve(GameId::GothicCoop).is_none());
        assert!(batch_lan::resolve(GameId::Gothic2Coop).is_none());
    }
}
