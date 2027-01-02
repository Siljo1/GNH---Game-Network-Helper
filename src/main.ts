import { crysisCoopArguments } from "./crysis-coop";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { open } from "@tauri-apps/plugin-dialog";
import "./style.css";
import "./appearance.css";
import { initAppearance } from "./appearance";
import { initRelayHostPanel } from "./relay-host-panel";
import { attachServerPresets, type ServerPresetConfig } from "./server-presets";
import { forumHelpUrl } from "./forum-help";
import { applyScreenMirrorEvent, type ScreenMirrorState, type ScreenMirrorEvent } from "./screen-mirror-state";
import { chatOverlayProfiles, chatOverlayRequest } from "./chat-overlay-config";
import { resolveAutoJoin, lookupRoomWithHostWait, normalizeJoinCode, type AutoJoinResult, type AutoJoinSelection } from "./auto-join";

type NetAdapter = { name: string; desc: string; };
type DirectRole = "host" | "join";

type AppConfig = {
  relay_key: string;
  relay_url: string;
  update_manifest_url: string;
  update_check_on_startup: boolean;
  logging_enabled: boolean;
  custom_path_cleanup_done: boolean;
  captured_lan_defaults_v1: boolean;
  chat_overlay_enabled: Record<string, boolean>;
  chat_overlay_nick: string;
  data_transport: string;
  pcem_udp_path: string;
  udp_relay_host: string;
  udp_relay_port: number;
  pcem_path: string;
  emulator_profile: string;
  screen_mirror_upnp_enabled: boolean;
  dosbox_root: string;
  dosbox_profile: string;
  launch_dosbox_game: boolean;
  bridge_backend: string;
  helper_udp_port: number;
  pcem_udp_port: number;
  adapter_name: string;
  network_mode: string;
  room_code: string;
  game_name: string;
  room_public: boolean;
  app_mode: string;
  direct_role: string;
  direct_profile: string;
  direct_protocol: string;
  direct_udp_ports: string;
  direct_game_executables: Record<string, string>;
  direct_game_arguments: Record<string, string>;
  direct_game_auto_launch: Record<string, boolean>;
  direct_game_ports: Record<string, string>;
  direct_iso_images: Record<string, string>;
  direct_server_executables: Record<string, string>;
  direct_server_arguments: Record<string, string>;
  direct_server_argument_presets: ServerPresetConfig["direct_server_argument_presets"];
  direct_server_argument_preset: Record<string, string>;
  direct_use_dedicated_server: Record<string, boolean>;
  direct_add_hosts_entries: Record<string, boolean>;
  direct_upnp_enabled: Record<string, boolean>;
  direct_local_base_port: number;
  direct_bind_ip: string;
  direct_target_ip: string;
  launch_pcem: boolean;
  launch_direct_game: boolean;
  pcem_ip: string;
  peer_ip: string;
  capture_ip: boolean;
  capture_arp: boolean;
  capture_ipx: boolean;
  forward_to_relay: boolean;
  inject_received: boolean;
};

type RelayNodeInfo = {
  key: string;
  name: string;
  host: string;
  relay_url: string;
  ws_url: string;
  udp_port: number;
  port_min: number;
  port_max: number;
};

type RelayCatalog = {
  ok: boolean;
  default: string;
  nodes: Record<string, RelayNodeInfo>;
};

type UpdateCheckResult = {
  current_version: string;
  current_display_version: string;
  latest_version: string;
  latest_display_version: string;
  available: boolean;
  notes: string;
  pub_date: string;
};

type BridgeEvent = {
  kind: string;
  message: string;
  peers: number;
  cap_packets: number;
  cap_bytes: number;
  relay_tx: number;
  relay_rx: number;
  injected: number;
  dropped: number;
  relay_rtt_ms: number;
  link_mode: string;
};


type DosboxProfileInfo = { key: string; name: string; network_mode: string; input_port: number; video_port: number; max_players: number; };
type DosboxProfileInstallResult = { installed: number; existing: number; cfg_dir: string; };
type DosboxSessionInfo = {
  code: string;
  game_key: string;
  game_name: string;
  network_mode: string;
  relay_host: string;
  relay_port: number;
  video_port: number;
  max_players: number;
  ini_path: string;
  online: boolean;
  screen_mirror_session_id: number | null;
};

const defaultConfig: AppConfig = {
  "direct_server_argument_presets": {
    "quake2": [
      {
        "id": "cb857d70-24d6-4182-8e2c-3e1dd0b3afa6",
        "name": "+set game eraser +set bot_num 2 +skill 0 +bot_auto_skill 1 +timelimit 0 +fraglim",
        "arguments": "+set dedicated 2 +exec server.cfg"
      }
    ]
  },
  "direct_server_argument_preset": {
    "quake2": ""
  },
  "relay_key": "si",
  "relay_url": "wss://www.siljo-planet.net/pcem",
  "update_manifest_url": "https://www.siljo-planet.net/gnh/update-installer.json",
  "update_check_on_startup": true,
  "logging_enabled": true,
  "custom_path_cleanup_done": true,
  "chat_overlay_enabled": {
    "road_rash_30th_anniversary": false,
    "rise_of_the_triad_ludicrous": false,
    "sin_gold": false,
    "sin_reloaded": false,
    "blood_refreshed_supply": false,
    "turok2_remastered": false,
    "outlaws_remastered": false
  },
  "chat_overlay_nick": "",
  "data_transport": "udp",
  "pcem_udp_path": "p2p",
  "udp_relay_host": "relay.siljo-planet.net",
  "udp_relay_port": 3011,
  "emulator_profile": "pcem",
  "screen_mirror_upnp_enabled": false,
  "pcem_path": "D:\\DosBox\\PCem\\PCem.exe",
  "dosbox_root": "D:\\DosBox",
  "dosbox_profile": "whacky",
  "launch_dosbox_game": true,
  "bridge_backend": "localhost",
  "helper_udp_port": 49000,
  "pcem_udp_port": 49001,
  "adapter_name": "",
  "network_mode": "both",
  "room_code": "",
  "game_name": "MechWarrior 4: Mercenaries",
  "room_public": true,
  "app_mode": "direct_game",
  "direct_role": "host",
  "direct_profile": "mechwarrior4",
  "direct_protocol": "directplay",
  "direct_udp_ports": "2300-2400",
  "direct_game_executables": {
    "emulator_mesen": "D:\\DosBox\\Nintendo NES\\Mesen.exe",
    "emulator_mesen_s": "D:\\DosBox\\Nintendo SNES\\Mesen-S.exe",
    "emulator_project64": "D:\\DosBox\\Nintendo N64\\Project64.exe",
    "emulator_dolphin": "D:\\DosBox\\Nintendo WII\\Dolphin.exe",
    "emulator_kega_fusion": "D:\\DosBox\\Sega Emulator\\Fusion EX.exe",
    "devilutionx": "D:\\Games\\devilutionx\\devilutionx.exe",
    "morrowind_tes3mp": "D:\\Games\\Morrowind\\tes3mp.Win64.release.0.8.1\\tes3mp.exe",
    "call_of_juarez_bound_in_blood": "D:\\Games\\Call of Juarez Bound in Blood\\CoJBiBGame_x86.exe",
    "call_of_juarez": "D:\\Games\\Call of Juarez\\CoJ.exe",
    "brothers_in_arms_earned_in_blood": "D:\\Games\\Brothers in Arms - Earned in Blood\\System\\EiB.exe",
    "sm64coopdx": "D:\\Games\\Super Mario 64\\sm64coopdx.exe",
    "srb2": "D:\\Games\\SRB2 v2.2\\srb2win.exe",
    "insane": "D:\\Games\\1NSANE\\Game.exe",
    "settlers4": "D:\\Games\\Settlers 4 Gold\\S4.exe",
    "take_no_prisoners": "D:\\Games\\take_no_prisoners\\TNP.EXE",
    "medal_of_honor_spearhead": "D:\\Games\\Medal of Honor\\launch_openmohaa_spearhead.exe",
    "nfs_hp2": "D:\\Games\\NFS6\\NFSHP2.exe",
    "soldier_of_fortune": "D:\\Games\\Soldier of Fortune\\SoF.exe",
    "motorhead": "D:\\Games\\Motorhead\\motor.exe",
    "midtown_madness": "D:\\Games\\mm1\\midtown.exe",
    "openttd": "D:\\Games\\OpenTTD\\openttd.exe",
    "settlers2_rttr": "D:\\Games\\Settlers2\\s25client.exe",
    "carmageddon2": "D:\\Games\\CARMA2\\carma2_HW.exe",
    "ignition": "D:\\Games\\IGNITION\\ign_3dfx.exe",
    "interstate76_nitro": "D:\\Games\\I76 Nitro Pack\\nitro.exe",
    "motocross_madness2": "D:\\Games\\mcm2\\MCM2.EXE",
    "xiii": "D:\\Games\\XIII\\System\\XIII.exe",
    "nfs_shift": "D:\\Games\\nfs13\\SHIFT.exe",
    "moto_racer": "D:\\Games\\mr1\\MOTO.EXE",
    "call_of_duty": "D:\\Games\\Call Of Duty 1\\CoDMP.exe",
    "dark_colony": "D:\\Games\\Dark_Colony\\dc16.exe",
    "delta_force2": "D:\\Games\\df2\\Df2.exe",
    "get_medieval": "D:\\Games\\Get Medieval\\MEDIEVAL.EXE",
    "serious_sam_se": "D:\\Games\\Serious Sam The Second Encounter\\Bin\\SeriousSam.exe",
    "ultimate_race_pro": "D:\\Games\\ultimate_race_pro\\ULTIM@TE RACE PRO.EXE",
    "unreal": "D:\\Games\\UnrealGold\\System\\Unreal.exe",
    "carmageddon_tdr2000": "D:\\Games\\Carmageddon_TDR_2000\\tdr2000.exe",
    "half_life_opposing_force": "D:\\Games\\Half-Life\\xash3d.exe",
    "nfs3": "D:\\Games\\nfs3\\nfs3.exe",
    "rival_realms": "D:\\Games\\Rival Realms\\RIVAL.EXE",
    "hyperblade": "D:\\Games\\HyperBlade\\HyperX-XP.exe",
    "dungeon_keeper2": "D:\\Games\\Dungeon Keeper 2\\DKII-DX.exe",
    "cnc_generals_zero_hour_remastered": "D:\\Games\\Zero Hour Remastered\\GameData\\ZeroHourRemastered64.exe",
    "red_alert3": "D:\\Games\\C&C - Red Alert 3\\RA3\\RA3.exe",
    "midnight_club_la": "D:\\Games\\Midnight Club\\LAR\\LARecompLauncher.exe",
    "soldat": "D:\\Games\\Soldat\\soldat.exe",
    "opensoldat": "D:\\Games\\OpenSoldat\\OpenSoldat.exe",
    "openkeeper": "D:\\Games\\Dungeon Keeper 2\\bin\\OpenKeeper.bat",
    "future_cop_lapd": "D:\\Games\\Futurcop LAPD\\FCopLAPD.exe",
    "mohaa": "D:\\Games\\Medal of Honor\\launch_openmohaa_base.exe",
    "nfs_underground2": "D:\\Games\\NFS8\\SPEED2.EXE",
    "forsaken": "D:\\Games\\Forsaken\\projectx-1.18.2547-WIN32.exe",
    "red_alert2": "D:\\Games\\ccra2yr\\Ra2.exe",
    "star_trek_away_team": "D:\\Games\\Star Trek Away Team\\Star Trek.exe",
    "claw": "D:\\Games\\claw\\CLAW.EXE",
    "empire_earth_aoc": "D:\\Games\\Empire Earth Gold\\Empire Earth - The Art of Conquest\\EE-AOC.exe",
    "laser_arena": "D:\\Games\\laserarena\\LaserArena.exe",
    "moto_racer2": "D:\\Games\\Mracer2\\MotoRacer2.exe",
    "starcraft": "D:\\Games\\Starcraft\\StarCraft.exe",
    "motocross_madness": "D:\\Games\\mcm\\mcm.exe",
    "jedi_knight_mots": "D:\\Games\\Star Wars Jedi Knight - Mysteries of the Sith\\JKM.EXE",
    "quakeworld": "D:\\Games\\Quake\\ezquake.exe",
    "wolf_et": "D:\\Games\\Wolfenstein Enemy Territory\\etl.exe",
    "crimson_skies": "D:\\Games\\Crimson\\crimson.exe",
    "swat3": "D:\\Games\\SWAT 3\\swat.exe",
    "age_of_mythology_titans": "D:\\Games\\aow\\aomx.exe",
    "gta2": "D:\\Games\\GTA2\\gta2manager.exe",
    "aliens_vs_predator2": "D:\\Games\\avp2\\AVP_CustomLauncher.exe",
    "revolt": "D:\\Games\\Re-Volt\\revolt.exe",
    "kingpin": "D:\\Games\\Kingpin\\kingpin.exe",
    "commandos_bcd": "D:\\Games\\Commandos - Beyond the Call of Duty\\coman_mp.exe",
    "stronghold_crusader": "D:\\Games\\Stronghold Crusader Extreme HD\\Stronghold Crusader.exe",
    "half_life": "D:\\Games\\Half-Life\\xash3d.exe",
    "half_life_blue_shift": "D:\\Games\\Half-Life\\xash3d.exe",
    "mechwarrior3": "D:\\Games\\Mechwarrior 3\\Mech3.exe",
    "outlaws": "D:\\Games\\Outlaws\\olwin.exe",
    "quake3": "D:\\Games\\Quake3\\ioquake3.x86_64.exe",
    "speed_demons": "D:\\Games\\Speed Demons\\Speedd3d.exe",
    "age_of_mythology": "D:\\Games\\aow\\aom.exe",
    "tribes2": "D:\\Games\\Tribes2\\GameData\\Tribes2.exe",
    "deus_ex": "D:\\Games\\DeusEx\\System\\deusex.exe",
    "ut99": "D:\\Games\\Unreal Tournament\\System\\UnrealTournament.exe",
    "warcraft2_bne": "D:\\Games\\Warcraft II BNE\\Warcraft II BNE_dx.exe",
    "atomic_bomberman": "D:\\Games\\BOMBRMAN\\BM95.EXE",
    "machines_wired_for_war": "D:\\Games\\Machines\\Machines.exe",
    "call_of_duty2": "D:\\Games\\Call of Duty 2\\CoD2MP_s.exe",
    "worms_2_plus": "D:\\Games\\Worms 2\\frontend.exe",
    "quake2": "D:\\Games\\QUAKE2\\yquake2.exe",
    "quake": "D:\\Games\\Quake\\ezquake.exe",
    "road_rash": "D:\\Games\\RoadRash\\ROADRASH.EXE",
    "delta_force": "D:\\Games\\Delta Force\\Df.exe",
    "daytona_usa_deluxe": "D:\\Games\\Daytona_USA_Deluxe_Edition\\DAYTONA USA Deluxe.exe",
    "nolf2": "D:\\Games\\nolf2\\NOLF2.exe",
    "nfs_most_wanted": "D:\\Games\\nfs9\\speed.exe",
    "interstate76": "D:\\Games\\i76\\i76.exe",
    "total_annihilation": "D:\\Games\\Total Annihilation\\TotalA.exe",
    "hexen2": "D:\\Games\\hexen2\\glh2.exe",
    "diablo2": "D:\\Games\\Diablo2\\Diablo II.exe",
    "heroes3": "D:\\Games\\HoMM 3 Complete\\Heroes3_HD.exe",
    "age_of_empires": "D:\\Games\\aoe\\EMPIRES.EXE",
    "mechwarrior4": "D:\\Games\\Mechwarrior 4 Mercenaries\\MW4Mercs.exe",
    "settlers3": "D:\\Games\\Settlers 3 Ultimate\\S3.EXE",
    "fifa_98": "D:\\Games\\FIFA 98\\fifartwc.exe",
    "sega_rally2": "D:\\Games\\SEGA RALLY 2\\SEGA RALLY 2.exe",
    "aliens_vs_predator_1999": "D:\\Games\\avp_gold\\avp.exe",
    "nfs2": "D:\\Games\\nfs2se\\nfs2se.exe",
    "blood2_nightmare": "D:\\Games\\Blood2+Nightmare_levels\\BLOOD2.EXE",
    "jedi_knight": "D:\\Games\\Star Wars Jedi Knight - Dark Forces 2\\JK.EXE",
    "interstate82": "D:\\Games\\I82\\i82stubz.exe",
    "age_of_empires2": "D:\\Games\\aoe2\\empires2.exe",
    "nfs_underground": "D:\\Games\\NFS7\\Speed.exe",
    "medal_of_honor_breakthrough": "D:\\Games\\Medal of Honor\\launch_openmohaa_breakthrough.exe",
    "commandos": "D:\\Games\\Commandos\\commandos.exe",
    "star_wars_gb_clone_campaigns": "D:\\Games\\Star Wars - Galactic Battlegrounds\\Game\\battlegrounds_x1.exe",
    "midtown_madness2": "D:\\Games\\mm2\\midtown2.exe",
    "tribes": "D:\\Games\\Tribes1\\Tribes.exe",
    "colin_mcrae_rally2": "D:\\Games\\Colin.McRae.Rally.2.0\\CMR2.exe",
    "rtcw": "D:\\Games\\Return to Castle Wolfenstein\\ioWolfMP.x86.exe",
    "diablo1": "D:\\Games\\Diablo\\Diablo.exe",
    "hexen2_portals": "D:\\Games\\hexen2\\glh2.exe",
    "soldier_of_fortune2": "D:\\Games\\Soldier of Fortune 2\\SoF2MP.exe",
    "blood2": "D:\\Games\\Blood2+Nightmare_levels\\BLOOD2.EXE",
    "jedi_academy": "D:\\Games\\Star Wars Jedi Knight - Jedi Academy\\GameData\\jamp.exe",
    "nfs_prostreet": "D:\\Games\\nfs11\\NFSPS.exe",
    "star_wars_gb": "D:\\Games\\Star Wars - Galactic Battlegrounds\\Game\\Battlegrounds.exe",
    "red_alert2_yuri": "D:\\Games\\ccra2yr\\RA2MD.exe",
    "nolf": "D:\\Games\\nolf\\NOLF.exe",
    "nfs_porsche": "D:\\Games\\nfs5\\nfs5.exe",
    "descent3": "D:\\Games\\Descent 3\\Descent 3.exe",
    "hardwar": "D:\\Games\\Machines\\Machines.exe",
    "nfs_high_stakes": "D:\\Games\\nfs4\\nfs4.exe",
    "rune": "D:\\Games\\Rune Classic\\System\\Rune.exe",
    "ut2004": "D:\\Games\\Unreal Tournament 2004\\System\\UT2004.exe",
    "serious_sam_fe": "D:\\Games\\Serious Sam The First Encounter\\Bin\\SeriousSam.exe",
    "nfs_carbon": "D:\\Games\\nfs10\\bootstrapper.exe",
    "cnc_generals": "D:\\Games\\CC_Generals\\Generals.exe",
    "cnc_generals_zero_hour": "D:\\Games\\CC_Generals_ZeroHour\\Generals.exe",
    "codename_eagle": "D:\\Games\\CodenameE\\game.exe",
    "flatout2": "D:\\Games\\FlatOut 2\\FlatOut2.exe",
    "myth3": "D:\\Games\\myth3\\Myth3.exe",
    "wheel_of_time": "D:\\Games\\The Wheel of Time\\System\\WoT.exe",
    "swat4_stetchkov_syndicate": "D:\\Games\\SWAT 4\\ContentExpansion\\System\\Swat4X.exe",
    "far_cry": "D:\\Games\\Far Cry\\Bin32\\FarCry.exe",
    "far_cry_2": "D:\\Games\\Far Cry 2\\bin\\farcry2.exe",
    "painkiller_black": "D:\\Games\\Painkiller Black\\Bin\\Painkiller.exe",
    "sacred_gold": "D:\\Games\\Sacred Gold\\Sacred.exe",
    "heroes3_ipx": "D:\\Games\\HoMM 3 Complete\\Heroes3_HD.exe",
    "stronghold_crusader_ipx": "D:\\Games\\Stronghold Crusader Extreme HD\\Stronghold_Crusader_Extreme.exe",
    "stronghold_crusader_extreme_ipx": "D:\\Games\\Stronghold Crusader Extreme HD\\Stronghold Crusader.exe",
    "settlers3_ipx": "D:\\Games\\Settlers 3 Ultimate\\S3.EXE",
    "total_annihilation_ipx": "D:\\Games\\Total Annihilation\\TotalA.exe",
    "sacred_2_gold": "D:\\Games\\Sacred 2 Gold\\system\\sacred2.exe",
    "guns_gore_cannoli_2": "D:\\Games\\Guns, Gore & Cannoli 2\\ggc2.exe",
    "igi2": "D:\\Games\\IGI 2 - Covert Strike\\igi2.exe",
    "empire_earth": "D:\\Games\\Empire Earth Gold\\Empire Earth\\Empire Earth.exe",
    "battlezone": "D:\\Games\\Battlezone\\bzint.exe",
    "stronghold_crusader_extreme": "D:\\Games\\Stronghold Crusader Extreme HD\\Stronghold_Crusader_Extreme.exe",
    "lords_of_magic_se": "D:\\Games\\Lords of Magic SE\\lomse.exe",
    "dune2000": "D:\\Games\\Dune_2000\\Dune2000.exe",
    "postal": "D:\\Games\\Postal\\Postal.exe",
    "f1_97": "D:\\Games\\Formula 1 97\\f197d3d.exe",
    "test_drive5": "D:\\Games\\Test Drive 5\\TD5_d3d.exe",
    "dungeon_keeper_deeper_dungeons": "D:\\Games\\Keeper95\\deepd3d.exe",
    "dungeon_keeper": "D:\\Games\\Keeper95\\keepd3d.exe",
    "star_wars_episode_i_racer": "D:\\Games\\STAR WARS Racer\\SWEP1RCR.EXE",
    "sega_touring_car": "D:\\Games\\SEGA Touring Car Championship\\STCC.EXE",
    "dungeon_keeper2_ipx": "D:\\Games\\dungeon_keeper_2\\DKII.EXE",
    "hexen2_ipx": "D:\\Games\\hexen2\\glh2.exe",
    "hexen2_portals_ipx": "D:\\Games\\hexen2\\glh2.exe",
    "interstate76_ipx": "D:\\Games\\i76\\I76-glide.exe",
    "mageslayer": "D:\\Games\\mageslayer\\MAGESLAY.EXE",
    "monster_truck_madness": "D:\\Games\\mtm\\MONSTER.EXE",
    "monster_truck_madness2": "D:\\Games\\mtm2\\Monster.EXE",
    "motocross_madness_ipx": "D:\\Games\\mcm\\mcm.exe",
    "motocross_madness2_ipx": "D:\\Games\\mcm2\\MCM2.EXE",
    "midtown_madness_ipx": "D:\\Games\\mm1\\midtown.exe",
    "midtown_madness2_ipx": "D:\\Games\\mm2\\midtown2.exe",
    "nfs2_ipx": "D:\\Games\\nfs2se\\nfs2se.exe",
    "nfs3_ipx": "D:\\Games\\nfs3\\nfs3.exe",
    "nfs_high_stakes_ipx": "D:\\Games\\nfs4\\nfs4.exe",
    "starcraft_ipx": "D:\\Games\\Starcraft\\StarCraft.exe",
    "toca2_ipx": "D:\\Games\\Toca2\\Game\\toca2.exe",
    "twisted_metal2": "D:\\Games\\Twisted Metal 2\\TM2.exe",
    "sega_rally2_ipx": "D:\\Games\\SEGA RALLY 2\\SEGA RALLY 2.exe",
    "starcraft_brood_war_ipx": "D:\\Games\\Starcraft\\StarCraft.exe",
    "gta_3_gtac": "D:\\Games\\Grand Theft Auto Connected\\Launcher.exe",
    "gta_vice_city_gtac": "D:\\Games\\Grand Theft Auto Connected\\Launcher.exe",
    "gta_san_andreas_gtac": "D:\\Games\\Grand Theft Auto Connected\\Launcher.exe",
    "gta_4_gtac": "D:\\Games\\Grand Theft Auto Connected\\Launcher.exe",
    "nfs_rivals": "D:\\Games\\TurboRivals\\TurboRivals.exe",
    "atomic_bomberman_fan_remake": "D:\\Games\\AtomicBomberman\\AtomicBomberman.exe",
    "battle_city": "D:\\Games\\Battle City\\BattleCityMultiplayer_local_MP_support-v1.5-20190906.jar",
    "knights_and_merchants": "D:\\Games\\KaM Remake\\KaM_Remake.exe",
    "rollercoaster_tycoon_2": "D:\\Games\\RollerCoaster Tycoon 2 Triple Thrill Pack\\OpenRTC2\\openlauncher.exe",
    "simcity_4": "D:\\Games\\SimCity 4 Deluxe Edition\\SC4MP Launcher\\sc4mpclient.exe",
    "simpsons_hit_and_run": "D:\\Games\\The Simpsons - Hit & Run\\Lucas Simpsons Hit & Run Mod Launcher.exe",
    "lego_racers_steponit": "D:\\Games\\StepOnIt\\Step On It.exe",
    "battlefield_vietnam": "D:\\Games\\Battlefield Vietnam\\BfVietnam.exe",
    "battlefield_2": "D:\\Games\\Battlefield 2\\BF2.exe",
    "battlefield_1942": "D:\\Games\\Battlefield 1942\\BF1942.exe",
    "jazz_jackrabbit_2": "D:\\Games\\Jazz Jackrabbit 2\\Jazz2.exe",
    "keeperfx": "D:\\Games\\KeeperFX\\keeperfx.exe",
    "black_and_white_ultimate": "D:\\Games\\BlackAndWhite\\Ultimate\\BWUltimate.exe",
    "road_rash_30th_anniversary": "D:\\Games\\Road Rash 30th Anniversary Edition\\RoadRash95.exe",
    "rise_of_the_triad_ludicrous": "D:\\Games\\Rise Of The Triad Ludicrous Edition\\RottEX.exe",
    "sin_gold": "D:\\Games\\Sin Gold\\sin.exe",
    "sin_reloaded": "D:\\Games\\SiN Reloaded\\SiNReloaded.exe",
    "blood_refreshed_supply": "D:\\Games\\Blood - Refreshed Supply\\BloodRefreshedSupply.exe",
    "turok2_remastered": "D:\\Games\\Turok 2 - Seeds of Evil\\Turok2.exe",
    "outlaws_remastered": "D:\\Games\\Outlaws Plus Handful of Missions Remaster\\OutlawsAHOM.exe",
    "terraria": "D:\\Games\\Terraria\\Terraria.exe",
    "worms_world_party_remastered": "D:\\Games\\Worms World Party Remastered\\w2.exe",
    "bmw_m3_challenge": "D:\\Games\\BMW M3 Challenge\\BMW.exe",
    "zero_ad": "D:\\Games\\0 A.D. Empires Ascendant\\binaries\\system\\pyrogenesis.exe",
    "juiced": "D:\\Games\\Juiced\\Juiced.exe",
    "fear2": "D:\\Games\\FEAR 2\\FEAR2.exe",
    "daikatana": "D:\\Games\\Daikatana\\daikatana.exe",
    "delta_force_bhd": "D:\\Games\\Delta Force Black Hawk Down\\dfbhd.exe",
    "midnight_club2": "D:\\Games\\Midnight Club 2\\mc2.exe",
    "toca_race_driver2": "D:\\Games\\ToCA Race Driver 2\\RD2.exe",
    "toca_race_driver3": "D:\\Games\\TOCA 3\\rd3.exe",
    "vampire_redemption": "D:\\Games\\Vampire The Masquerade - Redemption\\Vampire.exe",
    "dark_angael": "D:\\Games\\Dark_Angael\\GAME.EXE",
    "kknd2_krossfire": "D:\\Games\\KKND2 Krossfire\\KKND2.exe",
    "hidden_dangerous": "D:\\Games\\Hidden and Dangerous Action Pack\\HD FF\\h&d.exe",
    "cultures2": "D:\\Games\\Cultures 2\\Cultures2.exe",
    "alien_nations": "D:\\Games\\Alien Nations\\Alien Nations - Launcher.exe",
    "gforce": "D:\\Games\\G-force\\Gforce.exe",
    "hidden_dangerous2": "D:\\Games\\Hidden and Dangerous 2\\HD2_SabreSquadron.exe",
    "amnesia_dark_descent": "D:\\Games\\Amnesia - The Dark Descent\\Amnesia_coop.exe",
    "jericho": "D:\\Games\\Clive Barkers Jericho\\bin\\Jericho.exe",
    "crysis": "D:\\Games\\Crysis\\CrysisCoop.exe",
    "delta_force_bhd_coop": "D:\\Games\\Delta Force Black Hawk Down\\Coop\\Jointops_64Hz.exe",
    "timeshift": "D:\\Games\\TimeShift\\bin\\TimeShift.exe",
    "darkwood": "D:\\Games\\Darkwood\\Darkwood.exe",
    "skyrim_together_reborn": "D:\\Games\\Skyrim\\Data\\SkyrimTogetherReborn\\SkyrimTogether.exe",
    "minecraft_java": "D:\\Games\\Minecraft Launcher\\Content\\Minecraft.exe",
    "atomic_bomberman_andrei_ace": "D:\\Games\\Atomic Bomberman Andrei-Ace\\Atomic Bomberman.exe",
    "atomic_bomberman_elraro": "D:\\Games\\Atomic Bomberman Elraro\\atomic.exe",
    "open_atomic_bomberman_97": "D:\\Games\\BOMBRMAN\\OPEN-BM95.exe",
    "zed_online": "D:\\Games\\ZED Online\\ZED Online.exe",
    "stunt_rally": "D:\\Games\\Stunt Rally\\sr\\StuntRally.exe",
    "revolt_rvgl": "D:\\Games\\Re-volt RVGL\\rvgl_launcher.exe",
    "wargus": "D:\\Games\\Wargus\\wargus.exe",
    "openclonk": "D:\\Games\\OpenClonk\\openclonk.exe",
    "prey_2017_coop": "D:\\Games\\Prey\\Chairloader\\ChairManager.exe",
    "directplay_generic": "",
    "custom": "",
    "penumbra_overture": "D:\\Games\\Penumbra Collection\\Overture\\overture.exe",
    "thief2_metal_age": "D:\\Games\\Thief 2 - The Metal Age\\Thief2MP.exe",
    "gothic_coop": "D:\\Games\\Gothic\\system\\GothicMod.exe",
    "gothic2_coop": "D:\\Games\\Gothic 2 Gold\\system\\Gothic2.exe",
    "longbow2": "D:\\Games\\Longbow2\\Longbow2x64.exe",
    "stardew_valley": "D:\\Games\\Stardew Valley\\Stardew Valley.exe",
    "subnautica_nitrox": "D:\\Games\\Subnautica\\Subnautica_Nitrox\\Nitrox.Launcher.exe",
    "the_long_dark": "D:\\Games\\TheLongDark\\tld.exe",
    "borderlands_pre_sequel": "D:\\Games\\Borderlands - The Pre-Sequel\\Binaries\\Win32\\BorderlandsPreSequel.exe",
    "borderlands": "D:\\Games\\Borderlands\\Binaries\\Borderlands.exe",
    "borderlands_2": "D:\\Games\\Borderlands 2\\Binaries\\Win32\\Borderlands2.exe",
    "borderlands_3": "D:\\Games\\Borderlands 3\\OakGame\\Binaries\\Win64\\Borderlands3.exe",
    "silent_hill": "D:\\Games\\Silent-Hill-United\\Launcher.exe",
    "jazzpunk": "D:\\Games\\Jazzpunk - Directors Cut\\jazzpunk.exe",
    "mega_man_x": "D:\\Games\\MegaManXSNES\\MegaManXSNESRecomp.exe",
    "house_of_the_dead_2": "D:\\Games\\hotd2re\\hotd2.exe",
    "cruisinusa": "D:\\Games\\Cruisn USA\\Cruisn_USA_HD.exe",
    "diablo_first_person": "D:\\Games\\Diablo First Person\\Diablo First Person 1.0.2.exe",
    "thug2_coop": "D:\\Games\\Tony Hawk's Underground 2\\THEMOD 1.3.exe",
    "penumbra_black_plague": "D:\\Games\\Penumbra Collection\\Black Plague\\coop\\Black Plague Co-op.exe",
    "penumbra_requiem": "D:\\Games\\Penumbra Collection\\Black Plague\\coop\\Requiem Co-op.exe",
    "gothic3_coop": "D:\\Games\\Gothic 3\\Gothic3.exe"
  },
  "direct_game_arguments": {
    "devilutionx": "",
    "morrowind_tes3mp:host": "--connect={connect}",
    "morrowind_tes3mp:join": "--connect={connect}",
    "call_of_juarez_bound_in_blood:host": "",
    "call_of_juarez_bound_in_blood:join": "-join {connect}",
    "call_of_juarez:host": "",
    "call_of_juarez:join": "-join {connect}",
    "brothers_in_arms_earned_in_blood:host": "",
    "brothers_in_arms_earned_in_blood:join": "",
    "sm64coopdx": "",
    "sm64coopdx:host": "",
    "sm64coopdx:join": "--client 127.0.0.1 {connect_port} --console",
    "srb2:host": "",
    "srb2:join": "-connect {connect}",
    "insane": "",
    "settlers4": "",
    "heroes3": "",
    "quake3:dedicated": "+connect {connect}",
    "future_cop_lapd": "",
    "deus_ex": "",
    "half_life_opposing_force": "-game gearbox -console",
    "ignition": "",
    "nfs_high_stakes": "",
    "midtown_madness2": "",
    "total_annihilation": "",
    "nfs_prostreet": "",
    "motorhead": "",
    "nfs_most_wanted": "",
    "wolf_et:host": "",
    "serious_sam_fe:host": "",
    "call_of_duty": "+set r_ignorehwgamma 1 +set vid_restart",
    "nfs_carbon": "",
    "nolf2": "",
    "rune": "",
    "forsaken:host": "",
    "motocross_madness": "",
    "nfs_shift": "",
    "quake3:ingame": "",
    "quakeworld:join": "+connect {connect}",
    "rune:host": "",
    "ut99": "",
    "dungeon_keeper2": "",
    "cnc_generals_zero_hour_remastered": "",
    "red_alert3": "",
    "midnight_club_la": "",
    "soldat": "",
    "opensoldat": "",
    "openkeeper": "",
    "moto_racer": "-FullScreen -DoRealLock -OpaqueBlackLevel3 -TextureSquareOnly -Pal16 -CorrectRatioTextures -NoDither -TextureVideoMem268435456",
    "rtcw": "+set fs_game omnibot +set omnibot_path \"D:\\Games\\Return to Castle Wolfenstein\\omni-bot\" +set bot_maxbots 10 +exec rotate.cfg +vstr m_rotate1",
    "fifa_98": "",
    "nfs_underground": "",
    "quake:netquake:host": "",
    "hexen2:ingame": "",
    "descent3": "",
    "carmageddon2": "-d3d",
    "swat3": "-nointro",
    "age_of_mythology_titans:host": "",
    "tribes2:host": "-nologin",
    "atomic_bomberman": "",
    "medal_of_honor_spearhead": "+connect {connect}",
    "hyperblade": "",
    "dark_colony": "",
    "quakeworld:host": "",
    "soldier_of_fortune:host": "",
    "star_trek_away_team": "",
    "openttd:host": "",
    "hexen2_portals:dedicated": "-portals +connect {connect}",
    "xiii:join": "EXEC=join.txt",
    "jedi_knight": "",
    "forsaken": "",
    "quake2:ingame": "",
    "midtown_madness": "",
    "settlers2_rttr": "",
    "starcraft": "",
    "serious_sam_se": "",
    "soldier_of_fortune2:host": "",
    "nfs2": "",
    "interstate82": "",
    "age_of_empires": "",
    "quake:quakeworld:join": "+connect {connect}",
    "nolf2:host": "",
    "worms_2_plus": "",
    "nolf:host": "",
    "interstate76": "-glide",
    "ut2004": "",
    "carmageddon_tdr2000": "",
    "ultimate_race_pro": "",
    "half_life": "-game jumbot -console",
    "quake2": "",
    "serious_sam_fe": "",
    "stronghold_crusader": "",
    "aliens_vs_predator2:host": "",
    "blood2": "",
    "colin_mcrae_rally2": "",
    "star_wars_racer": "",
    "jedi_knight_mots": "",
    "mechwarrior4": "",
    "rival_realms": "",
    "wolf_et": "",
    "serious_sam_se:host": "",
    "commandos_bcd": "",
    "machines_wired_for_war": "",
    "jedi_academy:host": "",
    "nfs_underground2": "",
    "laser_arena": "",
    "claw": "",
    "motocross_madness2": "",
    "red_alert2_yuri": "",
    "daytona_usa_deluxe": "",
    "call_of_duty2": "+set fs_game \"mbotsoundfinal\" +set net_port 28961 +connect {connect}",
    "jedi_academy": "",
    "nfs_porsche": "",
    "tribes:host": "",
    "get_medieval": "",
    "speed_demons": "",
    "soldier_of_fortune2": "",
    "unreal": "",
    "rune:join": "{connect}",
    "hardwar": "",
    "delta_force": "",
    "interstate76_nitro": "-glide",
    "mohaa": "+connect {connect}",
    "delta_force2": "",
    "settlers3": "",
    "age_of_mythology": "",
    "diablo1": "",
    "tribes": "",
    "kingpin": "+game kraze +maxclients 16 +deathmatch 1",
    "aliens_vs_predator2": "",
    "commandos": "",
    "xiii:host": "DM_Banque?Game=XIIIMP.XIIIMPGameInfo?lan?Listen?MinPlayers=8 EXEC=bots.txt",
    "call_of_duty:ingame": "+set r_ignorehwgamma 1 +set vid_restart",
    "directplay_generic": "",
    "quake2:dedicated": "+connect {connect}",
    "star_wars_gb": "",
    "crimson_skies": "",
    "revolt": "",
    "quake3": "",
    "age_of_empires2": "",
    "empire_earth_aoc": "",
    "nolf:join": "+UseJoystick 0 +MouseLook 1",
    "medal_of_honor_breakthrough": "+connect {connect}",
    "nfs3": "",
    "hexen2_portals:ingame": "-portals",
    "road_rash": "",
    "sega_rally2": "",
    "aliens_vs_predator_1999": "",
    "blood2_nightmare": "",
    "age_of_mythology:host": "",
    "quake": "",
    "half_life_blue_shift": "-game bshift -console",
    "mechwarrior3": "",
    "nfs_hp2": "",
    "hexen2_portals": "-portals +connect {connect}",
    "call_of_duty:dedicated": "+set fs_game CoD1MeatBots_RC2 +set net_port 28961 +connect {connect}",
    "red_alert2": "",
    "nolf": "",
    "gta2": "",
    "hexen2": "+connect {connect}",
    "soldier_of_fortune": "",
    "take_no_prisoners": "",
    "forsaken:join": "-QuickJoin -TCP {connect}",
    "quake:quakeworld:host": "",
    "outlaws": "",
    "diablo2": "",
    "star_wars_gb_clone_campaigns": "",
    "warcraft2_bne": "",
    "hexen2:dedicated": "+connect {connect}",
    "soldier_of_fortune:join": "+connect {connect}",
    "wolf_et:join": "+connect {connect}",
    "soldier_of_fortune2:join": "+connect {connect}",
    "aliens_vs_predator2:join": "",
    "jedi_academy:join": "+connect {connect}",
    "serious_sam_fe:join": "+connect 127.0.0.1 +port {connect_port}",
    "tribes:join": "-console +connect \"127.0.0.1:28001\"",
    "openttd:join": "-n {connect}",
    "age_of_mythology_titans:join": "",
    "nolf2:join": "",
    "tribes2:join": "-nologin -connect {connect}",
    "age_of_mythology:join": "",
    "serious_sam_se:join": "+connect 127.0.0.1 +port {connect_port}",
    "cnc_generals": "",
    "cnc_generals_zero_hour": "",
    "codename_eagle": "",
    "flatout2": "",
    "myth3": "",
    "wheel_of_time": "",
    "swat4_stetchkov_syndicate": "",
    "far_cry": "",
    "far_cry_2": "",
    "painkiller_black": "",
    "sacred_gold": "",
    "heroes3_ipx": "",
    "stronghold_crusader_ipx": "",
    "stronghold_crusader_extreme_ipx": "",
    "settlers3_ipx": "",
    "total_annihilation_ipx": "",
    "sacred_2_gold": "",
    "guns_gore_cannoli_2": "",
    "swat4_stetchkov_syndicate:join": "",
    "stronghold_crusader_extreme": "",
    "codename_eagle:join": "",
    "igi2:join": "127.0.0.1 26001 PlayerJohn",
    "far_cry_2:join": "",
    "sacred_gold:join": "",
    "painkiller_black:join": "",
    "sacred_2_gold:join": "",
    "igi2": "",
    "wheel_of_time:dedicated:join": "",
    "flatout2:join": "",
    "wheel_of_time:ingame:join": "",
    "battlezone": "/win /g1920x1080",
    "guns_gore_cannoli_2:join": "",
    "myth3:join": "",
    "empire_earth": "",
    "far_cry:join": "",
    "custom": "",
    "painkiller_black:host": "",
    "sacred_2_gold:host": "",
    "star_wars_episode_i_racer": "",
    "test_drive5": "",
    "sega_touring_car": "",
    "f1_97": "",
    "lords_of_magic_se": "",
    "dungeon_keeper": "",
    "codename_eagle:host": "",
    "far_cry:host": "",
    "far_cry_2:host": "",
    "flatout2:host": "",
    "swat4_stetchkov_syndicate:host": "",
    "igi2:host": "",
    "dune2000": "",
    "myth3:host": "",
    "dungeon_keeper_deeper_dungeons": "",
    "wheel_of_time:ingame:host": "",
    "wheel_of_time:dedicated:host": "",
    "moto_racer2": "",
    "postal": "",
    "sacred_gold:host": "",
    "guns_gore_cannoli_2:host": "",
    "dungeon_keeper2_ipx": "",
    "hexen2_ipx": "",
    "hexen2_portals_ipx": "-portals",
    "interstate76_ipx": "",
    "mageslayer": "",
    "monster_truck_madness": "",
    "monster_truck_madness2": "",
    "motocross_madness_ipx": "",
    "motocross_madness2_ipx": "",
    "midtown_madness_ipx": "",
    "midtown_madness2_ipx": "",
    "nfs2_ipx": "",
    "nfs3_ipx": "",
    "nfs_high_stakes_ipx": "",
    "starcraft_ipx": "",
    "toca2_ipx": "",
    "twisted_metal2": "",
    "sega_rally2_ipx": "",
    "starcraft_brood_war_ipx": "",
    "nfs_rivals": "",
    "atomic_bomberman_fan_remake": "",
    "battle_city": "",
    "knights_and_merchants": "",
    "rollercoaster_tycoon_2": "",
    "simcity_4": "--host 127.0.0.1 --port 7240",
    "simpsons_hit_and_run": "",
    "lego_racers_steponit": "",
    "keeperfx:host": "",
    "keeperfx:join": "-connect {connect}",
    "jazz_jackrabbit_2:host": "",
    "jazz_jackrabbit_2:join": "-connect {connect}",
    "black_and_white_ultimate:host": "",
    "black_and_white_ultimate:join": "",
    "road_rash_30th_anniversary": "",
    "rise_of_the_triad_ludicrous": "",
    "sin_gold": "",
    "sin_reloaded": "",
    "blood_refreshed_supply": "",
    "turok2_remastered": "",
    "outlaws_remastered": "",
    "hidden_dangerous:host": "",
    "hidden_dangerous:join": "",
    "cultures2:host": "",
    "cultures2:join": "",
    "alien_nations:host": "",
    "alien_nations:join": "",
    "gforce:host": "",
    "gforce:join": "",
    "hidden_dangerous2:host": "",
    "hidden_dangerous2:join": "",
    "amnesia_dark_descent:host": "",
    "amnesia_dark_descent:join": "",
    "jericho:host": "",
    "jericho:join": "",
    "crysis:host": "+sv_port 64087",
    "crysis:join": "",
    "timeshift:host": "",
    "timeshift:join": "",
    "darkwood:host": "",
    "darkwood:join": "",
    "skyrim_together_reborn:host": "",
    "skyrim_together_reborn:join": "",
    "minecraft_java": "",
    "minecraft_java:dedicated:host": "",
    "minecraft_java:ingame:host": "",
    "minecraft_java:dedicated:join": "",
    "minecraft_java:ingame:join": "",
    "atomic_bomberman_andrei_ace": "",
    "atomic_bomberman_andrei_ace:host": "",
    "atomic_bomberman_andrei_ace:join": "",
    "atomic_bomberman_elraro": "",
    "atomic_bomberman_elraro:dedicated:host": "--connect {connect}",
    "atomic_bomberman_elraro:ingame:host": "--host 27410",
    "atomic_bomberman_elraro:dedicated:join": "--connect {connect}",
    "atomic_bomberman_elraro:ingame:join": "--connect {connect}",
    "open_atomic_bomberman_97": "",
    "open_atomic_bomberman_97:host": "",
    "open_atomic_bomberman_97:join": "",
    "zed_online:dedicated:host": "",
    "zed_online:dedicated:join": "",
    "zed_online:ingame:host": "",
    "zed_online:ingame:join": "",
    "stunt_rally:dedicated:host": "",
    "stunt_rally:dedicated:join": "",
    "stunt_rally:ingame:host": "",
    "stunt_rally:ingame:join": "",
    "revolt_rvgl:dedicated:host": "-lobby -nop2p -serverport 2310",
    "revolt_rvgl:dedicated:join": "-lobby {connect}",
    "revolt_rvgl:ingame:host": "-lobby -nop2p -serverport 2310",
    "revolt_rvgl:ingame:join": "-lobby {connect}",
    "wargus:dedicated:host": "-P 6660",
    "wargus:dedicated:join": "-P 6661",
    "wargus:ingame:host": "-P 6660",
    "wargus:ingame:join": "-P 6661",
    "openclonk:dedicated:host": "--nosignup --udpport=-1 --tcpport 11112",
    "openclonk:dedicated:join": "--nosignup --udpport=-1 --tcpport 11122 --join {connect}",
    "openclonk:ingame:host": "--nosignup --udpport=-1 --tcpport 11112",
    "openclonk:ingame:join": "--nosignup --udpport=-1 --tcpport 11122 --join {connect}",
    "prey_2017_coop:host": "",
    "prey_2017_coop:join": "",
    "simcity_4:ingame:host": "",
    "simcity_4:dedicated:host": "",
    "gta_3_gtac:ingame:host": "",
    "gta_3_gtac:dedicated:host": "",
    "gta_vice_city_gtac:ingame:host": "",
    "gta_vice_city_gtac:dedicated:host": "",
    "gta_san_andreas_gtac:ingame:host": "",
    "gta_san_andreas_gtac:dedicated:host": "",
    "gta_4_gtac:ingame:host": "",
    "gta_4_gtac:dedicated:host": "",
    "call_of_duty:dedicated:host": "",
    "call_of_duty2:host": "",
    "penumbra_overture:host": "",
    "penumbra_overture:join": "",
    "thief2_metal_age:host": "",
    "thief2_metal_age:join": "",
    "gothic_coop:host": "",
    "gothic_coop:join": "",
    "gothic2_coop:host": "",
    "gothic2_coop:join": "",
    "longbow2:host": "",
    "longbow2:join": "",
    "stardew_valley:host": "",
    "stardew_valley:join": "",
    "subnautica_nitrox:host": "",
    "subnautica_nitrox:join": "",
    "the_long_dark:host": "",
    "the_long_dark:join": "",
    "borderlands_pre_sequel:host": "",
    "borderlands:host": "",
    "borderlands_2:host": "",
    "borderlands_3:host": "",
    "silent_hill:host": "",
    "jazzpunk:host": "",
    "mega_man_x:host": "",
    "house_of_the_dead_2:host": "",
    "cruisinusa:host": "",
    "diablo_first_person:host": "",
    "borderlands_pre_sequel:join": "",
    "borderlands:join": "",
    "borderlands_2:join": "",
    "borderlands_3:join": "",
    "silent_hill:join": "",
    "jazzpunk:join": "",
    "mega_man_x:join": "",
    "house_of_the_dead_2:join": "",
    "cruisinusa:join": "",
    "diablo_first_person:join": "",
    "thug2_coop:host": "",
    "thug2_coop:join": "",
    "penumbra_black_plague:host": "",
    "penumbra_black_plague:join": "",
    "penumbra_requiem:host": "",
    "penumbra_requiem:join": "",
    "gothic3_coop:host": "",
    "gothic3_coop:join": ""
  },
  "direct_game_auto_launch": {
    "hidden_dangerous:host": true,
    "hidden_dangerous:join": true,
    "cultures2:host": true,
    "cultures2:join": true,
    "alien_nations:host": true,
    "alien_nations:join": true,
    "gforce:host": true,
    "gforce:join": true,
    "hidden_dangerous2:host": true,
    "hidden_dangerous2:join": true,
    "amnesia_dark_descent:host": true,
    "amnesia_dark_descent:join": true,
    "jericho:host": true,
    "jericho:join": true,
    "crysis:host": true,
    "crysis:join": true,
    "timeshift:host": true,
    "timeshift:join": true,
    "darkwood:host": true,
    "darkwood:join": true,
    "skyrim_together_reborn:host": true,
    "skyrim_together_reborn:join": true,
    "minecraft_java:host": true,
    "minecraft_java:join": true,
    "atomic_bomberman_andrei_ace:host": true,
    "atomic_bomberman_andrei_ace:join": true,
    "atomic_bomberman_elraro:host": true,
    "atomic_bomberman_elraro:join": true,
    "open_atomic_bomberman_97:host": true,
    "open_atomic_bomberman_97:join": true,
    "zed_online:host": true,
    "zed_online:join": true,
    "stunt_rally:host": true,
    "stunt_rally:join": true,
    "revolt_rvgl:host": true,
    "revolt_rvgl:join": true,
    "wargus:host": true,
    "wargus:join": true,
    "openclonk:host": true,
    "openclonk:join": true,
    "prey_2017_coop:host": true,
    "prey_2017_coop:join": true,
    "penumbra_overture:host": true,
    "penumbra_overture:join": true,
    "thief2_metal_age:host": true,
    "thief2_metal_age:join": true,
    "gothic_coop:host": true,
    "gothic_coop:join": true,
    "gothic2_coop:host": true,
    "gothic2_coop:join": true,
    "longbow2:host": true,
    "longbow2:join": true,
    "stardew_valley:host": true,
    "stardew_valley:join": true,
    "subnautica_nitrox:host": true,
    "subnautica_nitrox:join": true,
    "the_long_dark:host": true,
    "the_long_dark:join": true,
    "borderlands_pre_sequel:host": true,
    "borderlands:host": true,
    "borderlands_2:host": true,
    "borderlands_3:host": true,
    "silent_hill:host": true,
    "jazzpunk:host": true,
    "mega_man_x:host": true,
    "house_of_the_dead_2:host": true,
    "cruisinusa:host": true,
    "diablo_first_person:host": true,
    "borderlands_pre_sequel:join": true,
    "borderlands:join": true,
    "borderlands_2:join": true,
    "borderlands_3:join": true,
    "silent_hill:join": true,
    "jazzpunk:join": true,
    "mega_man_x:join": true,
    "house_of_the_dead_2:join": true,
    "cruisinusa:join": true,
    "diablo_first_person:join": true,
    "thug2_coop:host": true,
    "thug2_coop:join": true,
    "penumbra_black_plague:host": true,
    "penumbra_black_plague:join": true,
    "penumbra_requiem:host": true,
    "penumbra_requiem:join": true,
    "gothic3_coop:host": true,
    "gothic3_coop:join": true
  },
  "direct_game_ports": {
    "hidden_dangerous": "",
    "cultures2": "2302-2400",
    "alien_nations": "2300-2400",
    "gforce": "44139",
    "hidden_dangerous2": "2302,31567-31570",
    "amnesia_dark_descent": "27960",
    "jericho": "28100,28199",
    "crysis": "64288",
    "timeshift": "7777",
    "darkwood": "7777,7778",
    "skyrim_together_reborn": "10578",
    "minecraft_java": "25565",
    "atomic_bomberman_andrei_ace": "1997",
    "atomic_bomberman_elraro": "27410",
    "open_atomic_bomberman_97": "8000",
    "zed_online": "8000-8009",
    "stunt_rally": "4243",
    "revolt_rvgl": "2310",
    "wargus": "6660",
    "openclonk": "11111,11112",
    "prey_2017_coop": "27015",
    "penumbra_overture": "7777",
    "thief2_metal_age": "5198",
    "gothic_coop": "1234",
    "gothic2_coop": "1234",
    "longbow2": "26210",
    "stardew_valley": "24642",
    "subnautica_nitrox": "11000",
    "the_long_dark": "37855",
    "borderlands_pre_sequel": "7777,14001",
    "borderlands": "7777,14001",
    "borderlands_2": "7777,14001",
    "borderlands_3": "7777,8675,14001",
    "silent_hill": "25567",
    "jazzpunk": "27960",
    "mega_man_x": "7777",
    "house_of_the_dead_2": "27015",
    "cruisinusa": "47630",
    "diablo_first_person": "6112",
    "thug2_coop": "5153,5154",
    "penumbra_black_plague": "7790",
    "penumbra_requiem": "7790",
    "gothic3_coop": "34567"
  },
  "direct_iso_images": {
    "dark_colony": "D:\\Games\\Dark_Colony\\DarkColony.iso",
    "hyperblade": "D:\\Games\\HyperBlade\\hyperblade.iso",
    "daytona_usa_deluxe": "D:\\Games\\Daytona_USA_Deluxe_Edition\\DAYTONA_DLX.iso",
    "road_rash_30th_anniversary": "",
    "rise_of_the_triad_ludicrous": "",
    "sin_gold": "",
    "sin_reloaded": "",
    "blood_refreshed_supply": "",
    "turok2_remastered": "",
    "outlaws_remastered": ""
  },
  "direct_server_executables": {
    "soldat": "D:\\Games\\Soldat\\starter.exe",
    "opensoldat": "D:\\Games\\OpenSoldat\\Server\\opensoldatserver.exe",
    "midnight_club_la": "D:\\Games\\Midnight Club\\Server\\larecomp_relay_server.exe",
    "devilutionx": "",
    "morrowind_tes3mp": "D:\\Games\\Morrowind\\tes3mp.Win64.release.0.8.1\\tes3mp-server.exe",
    "call_of_juarez_bound_in_blood": "",
    "call_of_juarez": "",
    "brothers_in_arms_earned_in_blood": "",
    "sm64coopdx": "",
    "srb2": "",
    "insane": "",
    "settlers4": "",
    "rtcw": "D:\\Games\\Return to Castle Wolfenstein\\ioWolfDED.x86.exe",
    "call_of_duty2": "D:\\Games\\Call of Duty 2\\CoD2MP_s.exe",
    "call_of_duty": "D:\\Games\\Call Of Duty 1\\CoDMP.exe",
    "commandos_bcd": "D:\\Games\\Commandos - Beyond the Call of Duty\\mpserver.exe",
    "quake2": "D:\\Games\\QUAKE2\\q2ded.exe",
    "hexen2": "D:\\Games\\hexen2\\h2ded.exe",
    "commandos": "D:\\Games\\Commandos\\mpserver.exe",
    "medal_of_honor_spearhead": "D:\\Games\\Medal of Honor\\omohaaded.exe",
    "mohaa": "D:\\Games\\Medal of Honor\\omohaaded.exe",
    "nfs_underground": "D:\\Games\\NFS7\\nfsuserver.exe",
    "quake3": "D:\\Games\\Quake3\\ioq3ded.x86_64.exe",
    "medal_of_honor_breakthrough": "D:\\Games\\Medal of Honor\\omohaaded.exe",
    "nolf2": "D:\\Games\\nolf2\\NOLF2Srv.exe",
    "hexen2_portals": "D:\\Games\\hexen2\\h2ded.exe",
    "nfs_prostreet": "D:\\Games\\nfs11\\ONLINE\\lanserver.exe",
    "nolf": "D:\\Games\\nolf\\NolfServ.exe",
    "wheel_of_time": "D:\\Games\\The Wheel of Time\\System\\WoT.exe",
    "gta_3_gtac": "D:\\Games\\Grand Theft Auto Connected\\Server\\Server.exe",
    "gta_vice_city_gtac": "D:\\Games\\Grand Theft Auto Connected\\Server\\Server.exe",
    "gta_san_andreas_gtac": "D:\\Games\\Grand Theft Auto Connected\\Server\\Server.exe",
    "gta_4_gtac": "D:\\Games\\Grand Theft Auto Connected\\Server\\Server.exe",
    "knights_and_merchants": "",
    "simcity_4": "D:\\Games\\SimCity 4 Deluxe Edition\\SC4MP Launcher\\Server\\sc4mpserver.exe",
    "simpsons_hit_and_run": "D:\\Games\\The Simpsons - Hit & Run\\Server\\SHARMPServer.exe",
    "battlefield_vietnam": "D:\\Games\\Battlefield Vietnam\\BVServerManager.exe",
    "battlefield_2": "D:\\Games\\Battlefield 2\\Server\\BF2ServerLauncher.exe",
    "battlefield_1942": "D:\\Games\\Battlefield 1942\\Server\\BFServerManager.exe",
    "jazz_jackrabbit_2": "",
    "keeperfx": "",
    "black_and_white_ultimate": "",
    "road_rash_30th_anniversary": "",
    "rise_of_the_triad_ludicrous": "",
    "sin_gold": "",
    "sin_reloaded": "",
    "blood_refreshed_supply": "",
    "turok2_remastered": "",
    "outlaws_remastered": "",
    "hidden_dangerous": "",
    "cultures2": "",
    "alien_nations": "",
    "gforce": "",
    "hidden_dangerous2": "",
    "amnesia_dark_descent": "",
    "jericho": "",
    "crysis": "",
    "timeshift": "",
    "darkwood": "",
    "skyrim_together_reborn": "D:\\Games\\Skyrim\\Data\\SkyrimTogetherReborn\\SkyrimTogetherServer.exe",
    "minecraft_java": "D:\\Games\\Minecraft\\server.jar",
    "atomic_bomberman_andrei_ace": "",
    "atomic_bomberman_elraro": "D:\\Games\\Atomic Bomberman Elraro\\atomic_server.exe",
    "open_atomic_bomberman_97": "",
    "zed_online": "D:\\Games\\ZED Online\\ZED Online Server.exe",
    "stunt_rally": "",
    "revolt_rvgl": "",
    "wargus": "",
    "openclonk": "",
    "prey_2017_coop": "",
    "terraria": "D:\\Games\\Terraria\\TerrariaServer.exe",
    "penumbra_overture": "",
    "thief2_metal_age": "",
    "gothic_coop": "",
    "gothic2_coop": "",
    "longbow2": "",
    "stardew_valley": "",
    "subnautica_nitrox": "",
    "the_long_dark": "",
    "borderlands_pre_sequel": "",
    "borderlands": "",
    "borderlands_2": "",
    "borderlands_3": "",
    "silent_hill": "",
    "jazzpunk": "",
    "mega_man_x": "",
    "house_of_the_dead_2": "",
    "cruisinusa": "",
    "diablo_first_person": "",
    "thug2_coop": "",
    "penumbra_black_plague": "",
    "penumbra_requiem": "",
    "gothic3_coop": ""
  },
  "direct_server_arguments": {
    "devilutionx": "",
    "morrowind_tes3mp": "",
    "call_of_juarez_bound_in_blood": "",
    "call_of_juarez": "",
    "brothers_in_arms_earned_in_blood": "",
    "sm64coopdx": "",
    "srb2": "-dedicated -port 5029",
    "insane": "",
    "settlers4": "",
    "deus_ex": "",
    "crimson_skies": "",
    "interstate76": "",
    "quake3": "+set dedicated 2 +exec server.cfg",
    "laser_arena": "",
    "directplay_generic": "",
    "call_of_duty2": "+set dedicated 1 +set net_ip 127.0.0.1 +set net_port 28960 +set fs_game \"mbotsoundfinal\" +exec mbotsoundfinal.cfg +exec server.cfg",
    "take_no_prisoners": "",
    "total_annihilation": "",
    "ultimate_race_pro": "",
    "unreal": "",
    "aliens_vs_predator2": "",
    "claw": "",
    "kingpin": "",
    "rtcw": "+set fs_game omnibot +set omnibot_path \"D:\\Games\\Return to Castle Wolfenstein\\omni-bot\" +set bot_maxbots 10 +exec rotate.cfg +vstr m_rotate1 + seta sv_pure 0",
    "interstate76_nitro": "",
    "heroes3": "",
    "half_life_blue_shift": "",
    "swat3": "",
    "nfs_underground2": "",
    "jedi_academy": "",
    "moto_racer": "",
    "mechwarrior4": "",
    "openttd": "-D",
    "midtown_madness2": "",
    "speed_demons": "",
    "nolf2": "",
    "half_life": "",
    "soldier_of_fortune": "",
    "blood2_nightmare": "",
    "dark_colony": "",
    "ut99": "",
    "hardwar": "",
    "ut2004": "",
    "nfs_prostreet": "",
    "age_of_mythology": "",
    "machines_wired_for_war": "",
    "rival_realms": "",
    "revolt": "",
    "tribes": "",
    "stronghold_crusader": "",
    "delta_force": "",
    "quakeworld": "",
    "soldier_of_fortune2": "",
    "future_cop_lapd": "",
    "worms_2_plus": "",
    "half_life_opposing_force": "",
    "tribes2": "",
    "call_of_duty": "+set fs_game CoD1MeatBots_RC2 +set dedicated 1 +exec server_ded.cfg +set net_ip 127.0.0.1 +set net_port 28960 +map_rotate",
    "starcraft": "",
    "serious_sam_se": "",
    "warcraft2_bne": "",
    "motocross_madness2": "",
    "hexen2": "-dedicated 4 -ip 127.0.0.1 -port 26901 +coop 1 +map demo1",
    "nfs_high_stakes": "",
    "motocross_madness": "",
    "settlers3": "",
    "diablo1": "",
    "jedi_knight_mots": "",
    "colin_mcrae_rally2": "",
    "get_medieval": "",
    "xiii": "",
    "jedi_knight": "",
    "dungeon_keeper2": "",
    "cnc_generals_zero_hour_remastered": "",
    "red_alert3": "",
    "midnight_club_la": "",
    "soldat": "",
    "opensoldat": "",
    "openkeeper": "",
    "age_of_mythology_titans": "",
    "daytona_usa_deluxe": "",
    "descent3": "",
    "hexen2_portals": "-portals -dedicated 4 -ip 127.0.0.1 -port 26901 +coop 1 +map tibet1",
    "nolf": "",
    "settlers2_rttr": "",
    "empire_earth_aoc": "",
    "midtown_madness": "",
    "commandos": "",
    "interstate82": "",
    "forsaken": "",
    "gta2": "",
    "nfs3": "",
    "wolf_et": "",
    "nfs_most_wanted": "",
    "motorhead": "",
    "nfs_hp2": "",
    "star_wars_gb_clone_campaigns": "",
    "nfs_carbon": "",
    "aliens_vs_predator_1999": "",
    "road_rash": "",
    "blood2": "",
    "carmageddon2": "",
    "outlaws": "",
    "diablo2": "",
    "quake2": "+set dedicated 2 +exec server.cfg",
    "hyperblade": "",
    "medal_of_honor_breakthrough": "+set com_target_game 2 +set dedicated 1 +set net_port 12203 +set g_gametype 2 +set fs_game maintt +exec server_breakthrough.cfg",
    "nfs_underground": "",
    "star_wars_gb": "",
    "ignition": "",
    "medal_of_honor_spearhead": "+set com_target_game 1 +set dedicated 1 +set g_gametype 2 +exec server_spearhead.cfg",
    "age_of_empires": "",
    "mohaa": "+set com_target_game 0 +set dedicated 1 +exec server_opm.cfg +map obj/obj_team1",
    "nfs_porsche": "",
    "red_alert2_yuri": "",
    "star_trek_away_team": "",
    "red_alert2": "",
    "star_wars_racer": "",
    "sega_rally2": "",
    "delta_force2": "",
    "nfs_shift": "",
    "serious_sam_fe": "",
    "rune": "",
    "atomic_bomberman": "",
    "commandos_bcd": "",
    "fifa_98": "",
    "age_of_empires2": "",
    "mechwarrior3": "",
    "carmageddon_tdr2000": "",
    "nfs2": "",
    "quake": "",
    "cnc_generals": "",
    "cnc_generals_zero_hour": "",
    "codename_eagle": "",
    "flatout2": "",
    "myth3": "",
    "wheel_of_time": "Arena_01.wot -server",
    "swat4_stetchkov_syndicate": "",
    "far_cry": "",
    "far_cry_2": "",
    "painkiller_black": "",
    "sacred_gold": "",
    "sacred_2_gold": "",
    "guns_gore_cannoli_2": "",
    "battlezone": "",
    "empire_earth": "",
    "igi2": "",
    "stronghold_crusader_extreme": "",
    "custom": "",
    "f1_97": "",
    "sega_touring_car": "",
    "stronghold_crusader_extreme_ipx": "",
    "dungeon_keeper_deeper_dungeons": "",
    "dungeon_keeper": "",
    "heroes3_ipx": "",
    "stronghold_crusader_ipx": "",
    "total_annihilation_ipx": "",
    "dune2000": "",
    "lords_of_magic_se": "",
    "test_drive5": "",
    "moto_racer2": "",
    "postal": "",
    "star_wars_episode_i_racer": "",
    "settlers3_ipx": "",
    "dungeon_keeper2_ipx": "",
    "hexen2_ipx": "",
    "hexen2_portals_ipx": "",
    "interstate76_ipx": "",
    "mageslayer": "",
    "monster_truck_madness": "",
    "monster_truck_madness2": "",
    "motocross_madness_ipx": "",
    "motocross_madness2_ipx": "",
    "midtown_madness_ipx": "",
    "midtown_madness2_ipx": "",
    "nfs2_ipx": "",
    "nfs3_ipx": "",
    "nfs_high_stakes_ipx": "",
    "starcraft_ipx": "",
    "toca2_ipx": "",
    "twisted_metal2": "",
    "sega_rally2_ipx": "",
    "starcraft_brood_war_ipx": "",
    "gta_3_gtac": "-config \"server-gta3.xml\"",
    "gta_vice_city_gtac": "-config \"server-vc.xml\"",
    "gta_san_andreas_gtac": "-config \"server-sa.xml\"",
    "gta_4_gtac": "-config \"server-iv.xml\"",
    "nfs_rivals": "",
    "knights_and_merchants": "",
    "simcity_4": "",
    "simpsons_hit_and_run": "--port 7777",
    "jazz_jackrabbit_2": "",
    "keeperfx": "",
    "black_and_white_ultimate": "",
    "road_rash_30th_anniversary": "",
    "rise_of_the_triad_ludicrous": "",
    "sin_gold": "",
    "sin_reloaded": "",
    "blood_refreshed_supply": "",
    "turok2_remastered": "",
    "outlaws_remastered": "",
    "hidden_dangerous": "",
    "cultures2": "",
    "alien_nations": "",
    "gforce": "",
    "hidden_dangerous2": "",
    "amnesia_dark_descent": "",
    "jericho": "",
    "crysis": "",
    "timeshift": "",
    "darkwood": "",
    "skyrim_together_reborn": "",
    "minecraft_java": "-Xms512M -Xmx1024M",
    "atomic_bomberman_andrei_ace": "",
    "atomic_bomberman_elraro": "--port 27410 --hidden",
    "open_atomic_bomberman_97": "",
    "zed_online": "",
    "stunt_rally": "",
    "revolt_rvgl": "",
    "wargus": "",
    "openclonk": "",
    "prey_2017_coop": "",
    "terraria": "-config serverconfig.txt -port 7777",
    "penumbra_overture": "",
    "thief2_metal_age": "",
    "gothic_coop": "",
    "gothic2_coop": "",
    "longbow2": "",
    "stardew_valley": "",
    "subnautica_nitrox": "",
    "the_long_dark": "",
    "borderlands_pre_sequel": "",
    "borderlands": "",
    "borderlands_2": "",
    "borderlands_3": "",
    "silent_hill": "",
    "jazzpunk": "",
    "mega_man_x": "",
    "house_of_the_dead_2": "",
    "cruisinusa": "",
    "diablo_first_person": "",
    "thug2_coop": "",
    "penumbra_black_plague": "",
    "penumbra_requiem": "",
    "gothic3_coop": ""
  },
  "direct_use_dedicated_server": {
    "devilutionx": false,
    "morrowind_tes3mp": true,
    "call_of_juarez_bound_in_blood": false,
    "call_of_juarez": false,
    "brothers_in_arms_earned_in_blood": false,
    "sm64coopdx": false,
    "srb2": false,
    "insane": false,
    "settlers4": false,
    "star_trek_away_team": false,
    "rune": false,
    "descent3": false,
    "get_medieval": false,
    "jedi_knight": false,
    "warcraft2_bne": false,
    "outlaws": false,
    "ut99": false,
    "nfs_underground2": false,
    "mechwarrior3": false,
    "age_of_empires": false,
    "age_of_mythology": false,
    "gta2": false,
    "delta_force": false,
    "blood2_nightmare": false,
    "delta_force2": false,
    "hexen2": true,
    "nfs_hp2": false,
    "road_rash": false,
    "blood2": false,
    "forsaken": false,
    "nfs_shift": false,
    "diablo2": false,
    "quake2": true,
    "aliens_vs_predator_1999": false,
    "midtown_madness2": false,
    "nfs_porsche": false,
    "mohaa": true,
    "revolt": false,
    "hexen2_portals": true,
    "tribes": false,
    "jedi_knight_mots": false,
    "fifa_98": false,
    "star_wars_gb_clone_campaigns": false,
    "kingpin": false,
    "midtown_madness": false,
    "medal_of_honor_breakthrough": true,
    "heroes3": false,
    "soldier_of_fortune": false,
    "quake": false,
    "half_life": false,
    "ut2004": false,
    "nolf2": false,
    "half_life_blue_shift": false,
    "motocross_madness2": false,
    "carmageddon_tdr2000": false,
    "settlers2_rttr": false,
    "quakeworld": false,
    "laser_arena": false,
    "sega_rally2": false,
    "tribes2": false,
    "red_alert2": false,
    "starcraft": false,
    "xiii": false,
    "speed_demons": false,
    "nfs_carbon": false,
    "age_of_mythology_titans": false,
    "jedi_academy": false,
    "aliens_vs_predator2": false,
    "swat3": false,
    "soldier_of_fortune2": false,
    "take_no_prisoners": false,
    "future_cop_lapd": false,
    "interstate76": false,
    "settlers3": false,
    "ignition": false,
    "empire_earth_aoc": false,
    "nfs_high_stakes": false,
    "commandos_bcd": true,
    "nfs3": false,
    "commandos": true,
    "daytona_usa_deluxe": false,
    "total_annihilation": false,
    "machines_wired_for_war": false,
    "medal_of_honor_spearhead": true,
    "interstate76_nitro": false,
    "nfs_prostreet": true,
    "hardwar": false,
    "dungeon_keeper2": false,
    "cnc_generals_zero_hour_remastered": false,
    "red_alert3": false,
    "midnight_club_la": false,
    "soldat": false,
    "opensoldat": false,
    "openkeeper": false,
    "quake3": true,
    "call_of_duty": true,
    "dark_colony": false,
    "wolf_et": false,
    "moto_racer": false,
    "nfs2": false,
    "motorhead": false,
    "interstate82": false,
    "openttd": false,
    "serious_sam_se": false,
    "nolf": false,
    "motocross_madness": false,
    "rival_realms": false,
    "star_wars_gb": false,
    "deus_ex": false,
    "red_alert2_yuri": false,
    "serious_sam_fe": false,
    "worms_2_plus": false,
    "stronghold_crusader": false,
    "age_of_empires2": false,
    "crimson_skies": false,
    "diablo1": false,
    "colin_mcrae_rally2": false,
    "ultimate_race_pro": false,
    "claw": false,
    "unreal": false,
    "nfs_underground": true,
    "atomic_bomberman": false,
    "call_of_duty2": true,
    "nfs_most_wanted": false,
    "rtcw": true,
    "carmageddon2": false,
    "hyperblade": false,
    "mechwarrior4": false,
    "cnc_generals": false,
    "cnc_generals_zero_hour": false,
    "codename_eagle": false,
    "flatout2": false,
    "myth3": false,
    "wheel_of_time": false,
    "swat4_stetchkov_syndicate": false,
    "far_cry": false,
    "far_cry_2": false,
    "painkiller_black": false,
    "sacred_gold": false,
    "sacred_2_gold": false,
    "guns_gore_cannoli_2": false,
    "igi2": false,
    "battlezone": false,
    "stronghold_crusader_extreme": false,
    "half_life_opposing_force": false,
    "empire_earth": false,
    "dune2000": false,
    "f1_97": false,
    "dungeon_keeper_deeper_dungeons": false,
    "sega_touring_car": false,
    "test_drive5": false,
    "star_wars_episode_i_racer": false,
    "postal": false,
    "lords_of_magic_se": false,
    "dungeon_keeper": false,
    "dungeon_keeper2_ipx": false,
    "hexen2_ipx": false,
    "hexen2_portals_ipx": false,
    "interstate76_ipx": false,
    "mageslayer": false,
    "monster_truck_madness": false,
    "monster_truck_madness2": false,
    "motocross_madness_ipx": false,
    "motocross_madness2_ipx": false,
    "midtown_madness_ipx": false,
    "midtown_madness2_ipx": false,
    "nfs2_ipx": false,
    "nfs3_ipx": false,
    "nfs_high_stakes_ipx": false,
    "starcraft_ipx": false,
    "toca2_ipx": false,
    "twisted_metal2": false,
    "sega_rally2_ipx": false,
    "starcraft_brood_war_ipx": false,
    "gta_3_gtac": true,
    "gta_vice_city_gtac": true,
    "gta_san_andreas_gtac": true,
    "gta_4_gtac": true,
    "nfs_rivals": false,
    "atomic_bomberman_fan_remake": false,
    "battle_city": false,
    "knights_and_merchants": false,
    "rollercoaster_tycoon_2": false,
    "simcity_4": false,
    "simpsons_hit_and_run": true,
    "lego_racers_steponit": false,
    "jazz_jackrabbit_2": false,
    "keeperfx": false,
    "black_and_white_ultimate": false,
    "battlefield_1942": true,
    "battlefield_vietnam": true,
    "road_rash_30th_anniversary": false,
    "rise_of_the_triad_ludicrous": false,
    "sin_gold": false,
    "sin_reloaded": false,
    "blood_refreshed_supply": false,
    "turok2_remastered": false,
    "outlaws_remastered": false,
    "hidden_dangerous:host": false,
    "hidden_dangerous:join": false,
    "cultures2:host": false,
    "cultures2:join": false,
    "alien_nations:host": false,
    "alien_nations:join": false,
    "gforce:host": false,
    "gforce:join": false,
    "hidden_dangerous2:host": false,
    "hidden_dangerous2:join": false,
    "amnesia_dark_descent:host": false,
    "amnesia_dark_descent:join": false,
    "jericho:host": false,
    "jericho:join": false,
    "crysis:host": false,
    "crysis:join": false,
    "timeshift:host": false,
    "timeshift:join": false,
    "darkwood:host": false,
    "darkwood:join": false,
    "skyrim_together_reborn:host": true,
    "skyrim_together_reborn:join": true,
    "minecraft_java:host": true,
    "minecraft_java:join": true,
    "atomic_bomberman_andrei_ace:host": true,
    "atomic_bomberman_andrei_ace:join": false,
    "atomic_bomberman_elraro:host": true,
    "atomic_bomberman_elraro:join": true,
    "open_atomic_bomberman_97:host": false,
    "open_atomic_bomberman_97:join": false,
    "prey_2017_coop:host": false,
    "prey_2017_coop:join": false,
    "terraria:host": true,
    "simcity_4:host": true,
    "battlefield_2:host": true,
    "penumbra_overture:host": false,
    "penumbra_overture:join": false,
    "thief2_metal_age:host": false,
    "thief2_metal_age:join": false,
    "gothic_coop:host": false,
    "gothic_coop:join": false,
    "gothic2_coop:host": false,
    "gothic2_coop:join": false,
    "longbow2:host": false,
    "longbow2:join": false,
    "stardew_valley:host": false,
    "stardew_valley:join": false,
    "subnautica_nitrox:host": false,
    "subnautica_nitrox:join": false,
    "the_long_dark:host": false,
    "the_long_dark:join": false,
    "borderlands_pre_sequel:host": false,
    "borderlands:host": false,
    "borderlands_2:host": false,
    "borderlands_3:host": false,
    "silent_hill:host": false,
    "jazzpunk:host": false,
    "mega_man_x:host": false,
    "house_of_the_dead_2:host": false,
    "cruisinusa:host": false,
    "diablo_first_person:host": false,
    "borderlands_pre_sequel:join": false,
    "borderlands:join": false,
    "borderlands_2:join": false,
    "borderlands_3:join": false,
    "silent_hill:join": false,
    "jazzpunk:join": false,
    "mega_man_x:join": false,
    "house_of_the_dead_2:join": false,
    "cruisinusa:join": false,
    "diablo_first_person:join": false,
    "thug2_coop:host": false,
    "thug2_coop:join": false,
    "penumbra_black_plague:host": false,
    "penumbra_black_plague:join": false,
    "penumbra_requiem:host": false,
    "penumbra_requiem:join": false,
    "gothic3_coop:host": false,
    "gothic3_coop:join": false
  },
  "direct_add_hosts_entries": {
    "nfs_underground": false,
    "nfs_rivals": false,
    "dungeon_keeper2_ipx": false,
    "hexen2_ipx": false,
    "hexen2_portals_ipx": false,
    "interstate76_ipx": false,
    "mageslayer": false,
    "monster_truck_madness": false,
    "monster_truck_madness2": false,
    "motocross_madness_ipx": false,
    "motocross_madness2_ipx": false,
    "midtown_madness_ipx": false,
    "midtown_madness2_ipx": false,
    "nfs2_ipx": false,
    "nfs3_ipx": false,
    "nfs_high_stakes_ipx": false,
    "starcraft_ipx": false,
    "toca2_ipx": false,
    "twisted_metal2": false,
    "sega_rally2_ipx": false,
    "starcraft_brood_war_ipx": false,
    "jazz_jackrabbit_2": false,
    "keeperfx": false,
    "black_and_white_ultimate": false,
    "road_rash_30th_anniversary": false,
    "rise_of_the_triad_ludicrous": false,
    "sin_gold": false,
    "sin_reloaded": false,
    "blood_refreshed_supply": false,
    "turok2_remastered": false,
    "outlaws_remastered": false,
    "minecraft_java": false,
    "atomic_bomberman_andrei_ace": false,
    "atomic_bomberman_elraro": false,
    "open_atomic_bomberman_97": false,
    "zed_online": false,
    "stunt_rally": false,
    "revolt_rvgl": false,
    "wargus": false,
    "openclonk": false,
    "prey_2017_coop": false,
    "penumbra_overture": false,
    "thief2_metal_age": false,
    "gothic_coop": false,
    "gothic2_coop": false,
    "longbow2": false,
    "stardew_valley": false,
    "subnautica_nitrox": false,
    "the_long_dark": false,
    "borderlands_pre_sequel": false,
    "borderlands": false,
    "borderlands_2": false,
    "borderlands_3": false,
    "silent_hill": false,
    "jazzpunk": false,
    "mega_man_x": false,
    "house_of_the_dead_2": false,
    "cruisinusa": false,
    "diablo_first_person": false,
    "thug2_coop": false,
    "penumbra_black_plague": false,
    "penumbra_requiem": false,
    "gothic3_coop": false
  },
  "direct_upnp_enabled": {
    "devilutionx": false,
    "morrowind_tes3mp": false,
    "call_of_juarez_bound_in_blood": false,
    "call_of_juarez": false,
    "brothers_in_arms_earned_in_blood": false,
    "sm64coopdx": false,
    "srb2": false,
    "insane": false,
    "settlers4": false,
    "road_rash": false,
    "atomic_bomberman": false,
    "nfs_most_wanted": false,
    "openttd": false,
    "nfs_underground": false,
    "nfs2": false,
    "blood2": false,
    "nfs3": false,
    "rival_realms": false,
    "cnc_generals": false,
    "cnc_generals_zero_hour": false,
    "codename_eagle": false,
    "flatout2": false,
    "myth3": false,
    "wheel_of_time": false,
    "swat4_stetchkov_syndicate": false,
    "far_cry": false,
    "far_cry_2": false,
    "painkiller_black": false,
    "sacred_gold": false,
    "sacred_2_gold": false,
    "guns_gore_cannoli_2": false,
    "medal_of_honor_spearhead": false,
    "custom": false,
    "mohaa": false,
    "heroes3": false,
    "interstate76_nitro": false,
    "carmageddon_tdr2000": false,
    "colin_mcrae_rally2": false,
    "sega_rally2": false,
    "total_annihilation": false,
    "tribes2": false,
    "medal_of_honor_breakthrough": false,
    "ut2004": false,
    "ut99": false,
    "half_life": false,
    "interstate76": false,
    "jedi_knight": false,
    "call_of_duty2": false,
    "age_of_empires2": false,
    "stronghold_crusader_extreme": false,
    "age_of_mythology": false,
    "stronghold_crusader": false,
    "xiii": false,
    "nolf2": false,
    "call_of_duty": false,
    "age_of_empires": false,
    "tribes": false,
    "forsaken": false,
    "empire_earth_aoc": false,
    "claw": false,
    "motocross_madness2": false,
    "interstate82": false,
    "rune": false,
    "soldier_of_fortune": false,
    "nfs_underground2": false,
    "nfs_shift": false,
    "outlaws": false,
    "quake2": false,
    "star_wars_gb": false,
    "soldier_of_fortune2": false,
    "starcraft": false,
    "diablo2": false,
    "settlers2_rttr": false,
    "aliens_vs_predator2": false,
    "jedi_academy": false,
    "nfs_prostreet": false,
    "quake": false,
    "rtcw": false,
    "commandos": false,
    "midtown_madness2": false,
    "half_life_blue_shift": false,
    "serious_sam_fe": false,
    "descent3": false,
    "igi2": false,
    "crimson_skies": false,
    "hexen2_portals": false,
    "wolf_et": false,
    "battlezone": false,
    "half_life_opposing_force": false,
    "nolf": false,
    "unreal": false,
    "swat3": false,
    "jedi_knight_mots": false,
    "kingpin": false,
    "nfs_high_stakes": false,
    "star_wars_gb_clone_campaigns": false,
    "deus_ex": false,
    "midtown_madness": false,
    "commandos_bcd": false,
    "empire_earth": false,
    "hexen2": false,
    "nfs_hp2": false,
    "revolt": false,
    "age_of_mythology_titans": false,
    "nfs_porsche": false,
    "quake3": false,
    "mechwarrior3": false,
    "dungeon_keeper2": false,
    "cnc_generals_zero_hour_remastered": false,
    "red_alert3": false,
    "midnight_club_la": false,
    "soldat": false,
    "opensoldat": false,
    "openkeeper": false,
    "serious_sam_se": false,
    "motocross_madness": false,
    "settlers3": false,
    "mechwarrior4": false,
    "daytona_usa_deluxe": false,
    "heroes3_ipx": false,
    "dark_colony": false,
    "ignition": false,
    "take_no_prisoners": false,
    "motorhead": false,
    "worms_2_plus": false,
    "f1_97": false,
    "gta2": false,
    "delta_force2": false,
    "postal": false,
    "star_trek_away_team": false,
    "stronghold_crusader_ipx": false,
    "moto_racer2": false,
    "fifa_98": false,
    "red_alert2": false,
    "machines_wired_for_war": false,
    "dungeon_keeper_deeper_dungeons": false,
    "ultimate_race_pro": false,
    "warcraft2_bne": false,
    "carmageddon2": false,
    "delta_force": false,
    "dune2000": false,
    "get_medieval": false,
    "laser_arena": false,
    "settlers3_ipx": false,
    "aliens_vs_predator_1999": false,
    "dungeon_keeper": false,
    "sega_touring_car": false,
    "test_drive5": false,
    "speed_demons": false,
    "star_wars_episode_i_racer": false,
    "total_annihilation_ipx": false,
    "hyperblade": false,
    "stronghold_crusader_extreme_ipx": false,
    "red_alert2_yuri": false,
    "directplay_generic": false,
    "future_cop_lapd": false,
    "lords_of_magic_se": false,
    "diablo1": false,
    "moto_racer": false,
    "dungeon_keeper2_ipx": false,
    "hexen2_ipx": false,
    "hexen2_portals_ipx": false,
    "interstate76_ipx": false,
    "mageslayer": false,
    "monster_truck_madness": false,
    "monster_truck_madness2": false,
    "motocross_madness_ipx": false,
    "motocross_madness2_ipx": false,
    "midtown_madness_ipx": false,
    "midtown_madness2_ipx": false,
    "nfs2_ipx": false,
    "nfs3_ipx": false,
    "nfs_high_stakes_ipx": false,
    "starcraft_ipx": false,
    "toca2_ipx": false,
    "twisted_metal2": false,
    "sega_rally2_ipx": false,
    "starcraft_brood_war_ipx": false,
    "gta_3_gtac": false,
    "gta_vice_city_gtac": false,
    "gta_san_andreas_gtac": false,
    "gta_4_gtac": false,
    "nfs_rivals": false,
    "atomic_bomberman_fan_remake": false,
    "battle_city": false,
    "knights_and_merchants": false,
    "rollercoaster_tycoon_2": false,
    "simcity_4": false,
    "simpsons_hit_and_run": false,
    "lego_racers_steponit": false,
    "jazz_jackrabbit_2": false,
    "keeperfx": false,
    "black_and_white_ultimate": false,
    "road_rash_30th_anniversary": false,
    "rise_of_the_triad_ludicrous": false,
    "sin_gold": false,
    "sin_reloaded": false,
    "blood_refreshed_supply": false,
    "turok2_remastered": false,
    "outlaws_remastered": false,
    "hidden_dangerous": false,
    "cultures2": false,
    "alien_nations": false,
    "gforce": false,
    "hidden_dangerous2": false,
    "amnesia_dark_descent": false,
    "jericho": false,
    "crysis": false,
    "timeshift": false,
    "darkwood": false,
    "skyrim_together_reborn": false,
    "minecraft_java": false,
    "atomic_bomberman_andrei_ace": false,
    "atomic_bomberman_elraro": false,
    "open_atomic_bomberman_97": false,
    "zed_online": false,
    "stunt_rally": false,
    "revolt_rvgl": false,
    "wargus": false,
    "openclonk": false,
    "prey_2017_coop": false,
    "penumbra_overture": false,
    "thief2_metal_age": false,
    "gothic_coop": false,
    "gothic2_coop": false,
    "longbow2": false,
    "stardew_valley": false,
    "subnautica_nitrox": false,
    "the_long_dark": false,
    "borderlands_pre_sequel": false,
    "borderlands": false,
    "borderlands_2": false,
    "borderlands_3": false,
    "silent_hill": false,
    "jazzpunk": false,
    "mega_man_x": false,
    "house_of_the_dead_2": false,
    "cruisinusa": false,
    "diablo_first_person": false,
    "thug2_coop": false,
    "penumbra_black_plague": false,
    "penumbra_requiem": false,
    "gothic3_coop": false
  },
  "direct_local_base_port": 2300,
  "direct_bind_ip": "127.0.0.1",
  "direct_target_ip": "127.0.0.1",
  "launch_pcem": true,
  "launch_direct_game": true,
  "pcem_ip": "10.77.0.10",
  "peer_ip": "10.77.0.11",
  "capture_ip": true,
  "capture_arp": true,
  "capture_ipx": true,
  "forward_to_relay": true,
  "inject_received": true,
  "captured_lan_defaults_v1": true
};

type DirectProtocol = "udp" | "tcp" | "mixed" | "directplay" | "ipxwrapper" | "native" | "native_room";
type DirectSupport = "tested" | "alpha";

type DirectProfile = {
  /** Previous display name for saved defaults, search and rooms without a profile key. */
  legacyName?: string;
  lanDiscovery?: { gamePort: number; helperPort: number };
  name: string;
  protocol: DirectProtocol;
  support: DirectSupport;
  ports: string;
  connectAddress: string;
  note: string;
  prominentNotice?: string;
  dedicatedServerHint?: string;
  dedicatedServerImages?: readonly string[];
  defaultGameArguments?: string;
  gameArgumentsHint?: string;
  defaultServerArguments?: string;
  dedicatedServerArgumentsHint?: string;
  hostsAliases?: string[];
  localBasePort?: number;
  serverLaunchDelayMs?: number;
  dedicatedServerRequiredOnHost?: boolean;
  dedicatedServerToggle?: boolean;
  inGameHostOnly?: boolean;
  defaultDedicatedServerEnabled?: boolean;
  dedicatedSupport?: DirectSupport;
  inGameSupport?: DirectSupport;
  roleSpecificGameArguments?: boolean;
  defaultHostGameArguments?: string;
  defaultJoinGameArguments?: string;
  defaultInGameHostGameArguments?: string;
  hostGameArgumentsHint?: string;
  joinGameArgumentsHint?: string;
  tunnelReady?: boolean;
  inGamePorts?: string;
  inGameLocalBasePort?: number;
  inGameGameArguments?: string;
  inGameGameArgumentsHint?: string;
  inGameNote?: string;
  quakeModeSelectable?: boolean;
  forceElevatedGameLaunch?: boolean;
  editablePorts?: boolean;
  usesIso?: boolean;
  isoRequired?: boolean;
  dxwndProfile?: number;
  ipxLobbyKey?: string;
  ipxLegacyPort?: number;
  lanRoutePort?: number;
};

type FirewallCheckResult = {
  ok: boolean;
  needs_repair: boolean;
  message: string;
  helper_path: string;
  game_path: string;
  default_outbound_block: boolean;
  local_rules_blocked: boolean;
  helper_block_rules: number;
  game_block_rules: number;
  missing_rules: string[];
};

type IpxWrapperSessionInfo = {
  code: string;
  game_key: string;
  relay_host: string;
  relay_port: number;
  ini_path: string;
  wrapper_detected: boolean;
  online: boolean;
};

type GameVisual = {
  data_url: string;
  source: string;
};

const udp = (name: string, ports: string, support: DirectSupport = "tested", note = ""):
  DirectProfile => ({
    name,
    protocol: "udp",
    support,
    ports,
    connectAddress: "127.0.0.1:40000",
    note: note || "UDP direct-IP profile. Start with a clean tunnel, wait for Direct UDP data peers=2, then connect the game to the displayed localhost port.",
  });

const tcp = (name: string, ports: string): DirectProfile => ({
  name,
  protocol: "tcp",
  support: "tested",
  ports,
  connectAddress: "127.0.0.1",
  note: "TCP stream tunnel alpha. On JOIN the helper listens on the original TCP port(s) at 127.0.0.1; on HOST it connects each stream to the local game or dedicated server.",
});

const mixed = (name: string, ports: string, note = ""): DirectProfile => ({
  name,
  protocol: "mixed",
  support: "tested",
  ports,
  connectAddress: "127.0.0.1",
  note: note || "Mixed TCP+UDP tunnel alpha. JOIN listens on the original TCP and UDP port(s) at 127.0.0.1; HOST forwards both transports to the local game or dedicated server.",
});

const directPlay = (name: string): DirectProfile => ({
  name,
  protocol: "directplay",
  support: "tested",
  ports: "2300-2400",
  connectAddress: "127.0.0.2 — DirectPlay proxy",
  localBasePort: 2300,
  note: "DirectPlay 4 bridge alpha. The helper captures LAN EnumSessions broadcasts on UDP 47624, preserves TCP/UDP callback ports and uses the isolated loopback proxy 127.0.0.2. GNH 0.6.364 forces DirectPlay TCP connect/WSAConnect calls through 127.0.0.2:2400 on HOST and JOIN so post-enumeration player connections cannot bypass the relay or loop back into the game's own 2300 listener. GNH 0.6.364 uses one shared HOST UDP peer on 127.0.0.2:2400 and redirects DirectPlay UDP destinations 2300-2400 through it on both HOST and JOIN. It also keeps the ephemeral LAN-enumeration source port separate from the real JOIN gameplay port, so an early HOST UDP reply is delivered to the matching local game port instead of the temporary enumeration socket. GNH 0.6.364 also rewrites every duplicate/parallel EnumSessionsReply to the same helper endpoint instead of allowing a later 0.0.0.0:2300 reply to overwrite the working route.",
});

const ipxWrapper = (name: string, lobbyKey: string, legacyDirectPort: number): DirectProfile => ({
  name,
  protocol: "ipxwrapper",
  support: "tested",
  ports: "",
  connectAddress: "GNH local IPX proxy · P2P first, relay fallback",
  tunnelReady: true,
  ipxLobbyKey: lobbyKey,
  ipxLegacyPort: legacyDirectPort,
  note: `GNH prefers direct P2P. Check IPXWRAPPER FLOW in the log for actual direct and relay packet counts. Host room allocates an isolated relay room through the Siljo Web Lobby API, writes ipxwrapper.ini next to the selected game EXE, and keeps the room alive. Join room resolves the same room code and uses native IPXWrapper UDP with STUN and hole punching. Same-LAN traffic may go directly between games. Game key: ${lobbyKey}; legacy direct UDP reference: ${legacyDirectPort}. IPXWrapper itself (normally wsock32.dll/ipxwrapper.dll) must already be installed in the game folder.`,
});

const ageOfMythologyDirectPlay8 = (name: string): DirectProfile => ({
  ...udp(name, "2299,2300", "tested"),
  tunnelReady: true,
  roleSpecificGameArguments: true,
  defaultHostGameArguments: "",
  defaultJoinGameArguments: "",
  connectAddress: "198.18.0.1",
  hostGameArgumentsHint: "HOST: launch normally. Hotfix111 removes the obsolete saved hostPort=2301 override from older AoM configs; this build uses native UDP 2299/2300.",
  joinGameArgumentsHint: "JOIN: in Age of Mythology / The Titans open Multiplayer > Direct IP and enter 198.18.0.1. This is the helper relay target; do not enter the HOST LAN address when testing the relay.",
  note: "JOIN ADDRESS: 198.18.0.1 — enter this in the in-game Direct IP field. AoM/Titans UDP 2299 discovery and UDP 2300 peer/game traffic use the helper relay; helper-local endpoints are 127.0.0.1:40000 and 127.0.0.1:40001, with replies virtualized back to the original game peer identity.",
});

const cncGeneralsLan = (name: string): DirectProfile => ({
  ...udp(name, "8086,8088-8095", "tested"),
  tunnelReady: true,
  connectAddress: "LAN browser",
  note: "ALPHA LAN relay profile. Generals uses UDP 8086 for the multiplayer lobby/meta-game path. Gameplay transport starts at UDP 8088 and the original engine can assign 8088-8095 by player slot. GNH keeps those native game sockets free and maps them to helper localhost proxies starting at 127.0.0.1:40000. Start Host/Join first, then use Multiplayer > Network/LAN normally.",
});

function isRoadRashProfile(profileId: string): boolean {
  return profileId === "road_rash" || profileId === "road_rash_30th_anniversary";
}

const directProfiles: Record<string, DirectProfile> = {
  borderlands_pre_sequel: {
    ...udp("Borderlands - The Pre-Sequel", "7777,14001", "tested"),
    localBasePort: 7777, connectAddress: "127.0.0.1:7777",
    lanDiscovery: { gamePort: 14001, helperPort: 40140 },
    inGameHostOnly: true, dedicatedServerToggle: false, tunnelReady: true,
    editablePorts: false, roleSpecificGameArguments: true,
    defaultHostGameArguments: "", defaultJoinGameArguments: "",
    note: "Use the same game build on both PCs and let GNH launch both games. HOST selects LAN and starts the campaign. JOIN enters the GNH room code, selects LAN and refreshes the LAN browser after the host is ready. Look for two-way UDP 7777 in the GNH log during play.",
  },
  borderlands: {
    legacyName: "Borderlands",
    ...udp("Borderlands (Classic)", "7777,14001", "tested"),
    localBasePort: 7777, connectAddress: "127.0.0.1:7777",
    lanDiscovery: { gamePort: 14001, helperPort: 40140 },
    inGameHostOnly: true, dedicatedServerToggle: false, tunnelReady: true,
    editablePorts: false, roleSpecificGameArguments: true,
    defaultHostGameArguments: "", defaultJoinGameArguments: "",
    note: "Use the same game build on both PCs and let GNH launch both games. This profile uses the original Borderlands.exe. The supplied Steam link opens the Enhanced edition. Do not mix editions. HOST selects LAN and starts the campaign. JOIN enters the GNH room code, selects LAN and refreshes the LAN browser after the host is ready. Look for two-way UDP 7777 in the GNH log during play.",
  },
  borderlands_2: {
    ...udp("Borderlands 2", "7777,14001", "tested"),
    localBasePort: 7777, connectAddress: "127.0.0.1:7777",
    lanDiscovery: { gamePort: 14001, helperPort: 40140 },
    inGameHostOnly: true, dedicatedServerToggle: false, tunnelReady: true,
    editablePorts: false, roleSpecificGameArguments: true,
    defaultHostGameArguments: "", defaultJoinGameArguments: "",
    note: "Use the same game build on both PCs and let GNH launch both games. HOST selects LAN and starts the campaign. JOIN enters the GNH room code, selects LAN and refreshes the LAN browser after the host is ready. Look for two-way UDP 7777 in the GNH log during play.",
  },
  borderlands_3: {
    ...udp("Borderlands 3", "7777,8675,14001", "tested"),
    localBasePort: 7777, connectAddress: "127.0.0.1:7777",
    lanDiscovery: { gamePort: 14001, helperPort: 40140 },
    inGameHostOnly: true, dedicatedServerToggle: false, tunnelReady: true,
    editablePorts: false, roleSpecificGameArguments: true,
    defaultHostGameArguments: "", defaultJoinGameArguments: "",
    note: "Use the same game build on both PCs and let GNH launch both games. HOST selects LAN and starts the campaign. JOIN enters the GNH room code, selects LAN and refreshes the LAN browser after the host is ready. Look for two-way UDP 7777 in the GNH log during play. UDP 8675 is also used during connection.",
  },
  silent_hill: {
    ...udp("Silent Hill", "25567"),
    localBasePort: 25567, connectAddress: "127.0.0.1:25567",
    inGameHostOnly: true, dedicatedServerToggle: false, tunnelReady: true, editablePorts: false,
    roleSpecificGameArguments: true, defaultHostGameArguments: "", defaultJoinGameArguments: "",
    note: "Start Silent Hill United from the launcher. Host a LAN room. On JOIN select the GNH entry in the LAN list. Skip the native LAN copy. GNH reads the gameplay port from the room announcement. Test with two players on separate networks.",
  },
  jazzpunk: {
    ...tcp("Jazzpunk: Director's Cut", "27960"),
    localBasePort: 27960, connectAddress: "127.0.0.1:27960",
    inGameHostOnly: true, dedicatedServerToggle: false, tunnelReady: true, editablePorts: false,
    roleSpecificGameArguments: true, defaultHostGameArguments: "", defaultJoinGameArguments: "",
    note: "Install the same co-op mod on both PCs. Host a multiplayer session, then join by IP using 127.0.0.1 and TCP port 27960.",
  },
  mega_man_x: {
    ...udp("Mega Man X", "7777"),
    localBasePort: 7777, connectAddress: "127.0.0.1:7777",
    inGameHostOnly: true, dedicatedServerToggle: false, tunnelReady: true, editablePorts: false,
    roleSpecificGameArguments: true, defaultHostGameArguments: "", defaultJoinGameArguments: "",
    note: "Use matching co-op builds. Host on UDP 7777. Choose the forwarded LAN lobby. Keep GNH running when the level starts.",
  },
  house_of_the_dead_2: {
    ...udp("The House of the Dead 2", "27015"),
    localBasePort: 27015, connectAddress: "127.0.0.1:27015",
    inGameHostOnly: true, dedicatedServerToggle: false, tunnelReady: true, editablePorts: false,
    roleSpecificGameArguments: true, defaultHostGameArguments: "", defaultJoinGameArguments: "",
    note: "Use matching hotd2-re builds. Launch hotd2.exe through GNH on both PCs. Choose Online Private. Host with Code, then Join with Code using the five digits shown in the game. Use the GNH room code only in GNH.",
  },
  cruisinusa: {
    ...tcp("Cruis'n USA", "47630"),
    localBasePort: 47630, connectAddress: "127.0.0.1:47630",
    inGameHostOnly: true, dedicatedServerToggle: false, tunnelReady: true, editablePorts: false,
    roleSpecificGameArguments: true, defaultHostGameArguments: "", defaultJoinGameArguments: "",
    note: "Use the same HD mod on both PCs and enable game auto-launch. Start Host in GNH and wait for Player 1 to be ready. Player 2 joins the room in GNH. Head to Head starts automatically via TCP 47630. No IP entry or separate BAT file is needed.",
  },
  diablo_first_person: {"name":"Diablo First Person","protocol":"tcp","support":"tested","ports":"6112","localBasePort":6112,"connectAddress":"127.0.0.1:6112","inGameHostOnly":true,"dedicatedServerToggle":false,"tunnelReady":true,"editablePorts":false,"roleSpecificGameArguments":true,"defaultHostGameArguments":"","defaultJoinGameArguments":"","note":"Install Diablo First Person and supply your Diablo game data on both PCs. HOST: start GNH Host, then create a TCP/IP multiplayer game. JOIN: start GNH Join, choose TCP/IP and connect to 127.0.0.1, port 6112. The selected launcher starts its own DevilutionX engine; keep the launcher path and use matching versions."},
  thug2_coop: {"name":"Tony Hawk's Underground 2","protocol":"mixed","support":"tested","ports":"5153,5154","localBasePort":5153,"connectAddress":"127.0.0.1:5153","inGameHostOnly":true,"dedicatedServerToggle":false,"tunnelReady":true,"editablePorts":false,"roleSpecificGameArguments":true,"defaultHostGameArguments":"","defaultJoinGameArguments":"","note":"Use matching THEMOD and THUG2 Co-op installations. The mod uses UDP 5153 for the game and TCP 5154 for story sync; GNH carries both. In coop.ini keep port=5153; JOIN uses host_address=127.0.0.1. HOST: start GNH Host, launch the game, then F10. JOIN: start GNH Join, launch the game, then F11. The HOST starts the story once the player joins."},
  penumbra_black_plague: {"name":"Penumbra: Black Plague","protocol":"udp","support":"tested","ports":"7790","localBasePort":7790,"connectAddress":"127.0.0.1:7790","inGameHostOnly":true,"dedicatedServerToggle":false,"tunnelReady":true,"editablePorts":false,"roleSpecificGameArguments":true,"defaultHostGameArguments":"","defaultJoinGameArguments":"","note":"Install the same Penumbra Black Plague Co-op add-on on both PCs and keep the co-op launcher selected. HOST: start GNH Host, then Multiplayer > Host > Start in the game. JOIN: start GNH Join, then Multiplayer > Join by IP: 127.0.0.1, port 7790. Keep bpcoop.cfg port=7790. GNH forwards the co-op UDP channel."},
  penumbra_requiem: {"name":"Penumbra: Requiem","protocol":"udp","support":"tested","ports":"7790","localBasePort":7790,"connectAddress":"127.0.0.1:7790","inGameHostOnly":true,"dedicatedServerToggle":false,"tunnelReady":true,"editablePorts":false,"roleSpecificGameArguments":true,"defaultHostGameArguments":"","defaultJoinGameArguments":"","note":"Install the matching Black Plague + Requiem Co-op add-on and select Requiem Co-op.exe. HOST: start GNH Host, then Multiplayer > Host > Start. JOIN: start GNH Join, then join by IP 127.0.0.1, port 7790. Keep bpcoop.cfg port=7790. This is a separate GNH profile and room from Black Plague; both players must select Requiem."},
  gothic3_coop: {"name":"Gothic 3","protocol":"udp","support":"tested","ports":"34567","localBasePort":34567,"connectAddress":"127.0.0.1:34567","inGameHostOnly":true,"dedicatedServerToggle":false,"tunnelReady":true,"editablePorts":false,"roleSpecificGameArguments":true,"defaultHostGameArguments":"","defaultJoinGameArguments":"","note":"Use matching Gothic 3, G3 Together and Parallel Universe Patch versions. In g3together.ini choose transport=udp and port=34567. HOST uses role=host; JOIN uses role=client and address=127.0.0.1. Start the matching GNH room before launching Gothic3.exe. The HOST loads the campaign; the joining player's campaign transfer and entry follow the mod's normal flow."},
  subnautica_nitrox: {
    ...udp("Subnautica", "11000", "tested"),
    localBasePort: 11000, connectAddress: "127.0.0.1:11000", tunnelReady: true,
    inGameHostOnly: true, roleSpecificGameArguments: true,
    defaultHostGameArguments: "", defaultJoinGameArguments: "",
    hostGameArgumentsHint: "HOST: leave arguments empty. In Nitrox Launcher start a server/world, then launch Multiplayer and connect your own client to 127.0.0.1:11000. Keep the Nitrox server running.",
    joinGameArgumentsHint: "JOIN: leave arguments empty. Launch Multiplayer through Nitrox, add a server with host 127.0.0.1 and port 11000, then connect. Use the same game and Nitrox builds as HOST.",
    note: "Install matching Subnautica and Nitrox builds on both PCs and select Nitrox.Launcher.exe. HOST: start the GNH room, start the world/server in Nitrox Launcher, then launch Multiplayer and connect your own client to 127.0.0.1:11000. JOIN: enter the GNH room code, click Join, launch Multiplayer and add/connect to 127.0.0.1 on UDP 11000. Start the server only on HOST. GNH launches the selected launcher; it does not choose, create or overwrite Nitrox worlds. Leave arguments empty. Native captures establish the UDP route; shared gameplay through GNH still needs a paired test.",
  },

  the_long_dark: {
    ...udp("The Long Dark", "37855", "tested"),
    localBasePort: 37855, connectAddress: "127.0.0.1:37855", tunnelReady: true,
    inGameHostOnly: true, roleSpecificGameArguments: true,
    defaultHostGameArguments: "", defaultJoinGameArguments: "",
    hostGameArgumentsHint: "HOST: install matching Sky Co-op Reborn and its required MelonLoader build, leave arguments empty and create or load a multiplayer world through the mod menu. The native game server uses UDP 37855.",
    joinGameArgumentsHint: "JOIN: enter the GNH room code, launch the modded game and use the Sky Co-op multiplayer Join address 127.0.0.1:37855. Use the same compatible game/mod versions on both PCs.",
    note: "Install compatible The Long Dark, Sky Co-op Reborn and MelonLoader builds on both PCs. HOST: start the GNH room, then create or load the multiplayer world in the Sky Co-op menu. JOIN: enter the GNH room code, click Join and use the mod multiplayer Join option with 127.0.0.1:37855. UDP 37855 carries gameplay; native LAN discovery is separate from this manual IP join. Leave arguments empty. Sky Co-op voice is disabled by default; if HOST enables a VoicePort, add that same UDP port to this GNH profile on both PCs. GNH keeps saves, mod binaries and settings unchanged. Gameplay through GNH still needs a paired test.",
  },

  stardew_valley: {
    ...udp("Stardew Valley", "24642", "tested"),
    localBasePort: 24642, connectAddress: "127.0.0.1:24642", tunnelReady: true,
    inGameHostOnly: true, roleSpecificGameArguments: true,
    defaultHostGameArguments: "", defaultJoinGameArguments: "",
    hostGameArgumentsHint: "HOST: leave arguments empty. In Stardew Valley choose Co-op > Host and create or load a farm. Enable Accept IP connections and provide a cabin for each joining player.",
    joinGameArgumentsHint: "JOIN: leave arguments empty. Enter the GNH room code, then choose Co-op > Join LAN Game and enter 127.0.0.1. The default game port is UDP 24642.",
    note: "Use matching game versions and compatible mods on both PCs. HOST: start the GNH room, then open a farm through Co-op > Host, enable Accept IP connections and have a free cabin for each farmhand. JOIN: enter the GNH room code, click Join, then use Co-op > Join LAN Game with 127.0.0.1 (default UDP port 24642). Keep the host farm and GNH running. Steam/GOG invitations use a separate connection. Two-PC shared gameplay through GNH is confirmed by the maintainer and matching HOST/JOIN UDP counters (0.7.129).",
  },

  longbow2: {
    ...mixed("Jane's Longbow 2", "26210"),
    support: "tested",
    localBasePort: 40000, connectAddress: "127.0.0.1:26210", tunnelReady: true,
    inGameHostOnly: true, roleSpecificGameArguments: true,
    defaultHostGameArguments: "", defaultJoinGameArguments: "",
    hostGameArgumentsHint: "HOST: launch through GNH, then create a TCP/IP multiplayer game. GNH isolates native TCP and UDP 26210 on localhost. Both PCs require 0.7.128 or later.",
    joinGameArgumentsHint: "JOIN: enter the GNH room code, then choose TCP/IP and connect to 127.0.0.1 in the game. Keep both game/mod versions identical.",
    note: "Locally tested shared-cockpit setup: matching Longbow2x64 runtime and supported 2.09F game files, with Patch applied on both PCs. Patch adds low-ping TCP changes and the tested 16 Hz helicopter updates; it recognizes original, low-ping-only, TEST4-only and combined files. Stop the room and close the game before clicking it. Both games must be launched through GNH; JOIN enters 127.0.0.1 in the TCP/IP menu. TCP is used for the lobby and UDP for flight. The HOST flight connection stays reserved during pauses until the GNH room stops. CHANNEL RTT describes the TCP lobby path, not flight latency. Two-player local shared flight is confirmed; other versions and remote networks need their own test.",
  },

  penumbra_overture: {
    ...udp("Penumbra: Overture", "7777", "tested"),
    localBasePort: 40000,
    connectAddress: "127.0.0.1:40000",
    tunnelReady: true,
    inGameHostOnly: true,
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "",
    defaultJoinGameArguments: "",
    note: "Install the same Penumbra: Overture Co-op build and character files on both PCs. HOST: start GNH, load a campaign, then use Multiplayer > Host or F11 on UDP 7777. JOIN: enter the GNH room code, then Direct connect to 127.0.0.1:40000 (or F10 after loading a level). GNH prepares multiplayer.cfg for this role while keeping player names, character, passwords and gameplay options. The native Internet/LAN browsers are separate from this direct-IP session. Leave game arguments empty.",
  },
  thief2_metal_age: {
    ...udp("Thief 2 - The Metal Age", "5198", "tested"),
    localBasePort: 40000,
    connectAddress: "127.0.0.1",
    tunnelReady: true,
    inGameHostOnly: true,
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "",
    defaultJoinGameArguments: "",
    lanRoutePort: 55027,
    note: "Use matching NewDark Thief2MP.exe builds and missions, with the multiplayer files installed; T2Fix is the game patcher. HOST: start GNH, then create a multiplayer game on UDP 5198. JOIN: enter the GNH room code and open Multiplayer > Join; enter 127.0.0.1 if an address is requested. GNH routes DirectPlay 8 discovery and Connect to its local IPv4 helper. Let GNH launch both games and leave arguments empty. GlobalServer is only a master/server browser, not a headless campaign server.",
  },
  gothic_coop: {
    ...udp("Gothic", "1234", "tested"),
    localBasePort: 1234,
    connectAddress: "127.0.0.1:1234",
    tunnelReady: true,
    inGameHostOnly: true,
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "",
    defaultJoinGameArguments: "",
    note: "Install GothicCoop G1 and its Union requirements on both PCs. Keep matching game/mod versions and worlds. HOST: start GNH, load a game, then press F1 to start the co-op server on UDP 1234. JOIN: in system/GothicCoopConfig.json set server to 127.0.0.1; keep port 1234 (the default when omitted). Enter the GNH room code, load the game and press F2. Use your configured keys if changed from the defaults. GNH keeps the mod config and saves unchanged; leave game arguments empty unless required by your installation.",
  },
  gothic2_coop: {
    ...udp("Gothic 2", "1234", "tested"),
    localBasePort: 1234,
    connectAddress: "127.0.0.1:1234",
    tunnelReady: true,
    inGameHostOnly: true,
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "",
    defaultJoinGameArguments: "",
    note: "Install GothicCoop G2A for Gothic II Gold / Night of the Raven and its Union requirements on both PCs. Keep matching game/mod versions and worlds. HOST: start GNH, load a game and press F1; the mod listens on UDP 1234. JOIN: set server to 127.0.0.1 in system/GothicCoopConfig.json, keeping port 1234 (the default when omitted). Enter the GNH room code, load the game and press F2. Use your configured keys if changed. This room is separate from Gothic 1. GNH keeps the mod config and saves unchanged.",
  },


  prey_2017_coop: {
    ...udp("Prey (2017)", "27015"),
    support: "tested",
    localBasePort: 40000, connectAddress: "127.0.0.1:40000", tunnelReady: true,
    inGameHostOnly: true, roleSpecificGameArguments: true,
    defaultHostGameArguments: "", defaultJoinGameArguments: "",
    hostGameArgumentsHint: "HOST: leave arguments empty. With Chairloader and Prey Co-op installed, load your campaign save, then Multiplayer > Host Game on UDP 27015. Keep the host game running.",
    joinGameArgumentsHint: "JOIN: leave arguments empty. Enter the GNH room code, then use the mod's Direct IPv4 join: address 127.0.0.1, port 40000. Use matching game, Chairloader and co-op mod versions (v0.2.3 / protocol 247).",
    note: "Install Chairloader and Prey Co-op v0.2.3 (protocol 247) on both PCs before playing. HOST: click Host in GNH, load a campaign save, then Multiplayer > Host Game on port 27015. JOIN: enter the GNH room code, then use Direct IPv4 with 127.0.0.1 and port 40000 in the mod. Use manual Direct IPv4 for this GNH session. Leave game arguments empty. The host plays the campaign; this mod has no headless dedicated server. GNH does not install or patch the mod files.",
  },

  zed_online: {
    ...tcp("Zed Online", "8000-8009"), localBasePort:8000, connectAddress:"127.0.0.1:8000", support:"tested", tunnelReady:true, roleSpecificGameArguments:true,
    dedicatedServerHint:"ZED Online Server.exe from the matching game installation",
    note:"HOST: create a LAN/direct-IP game, normally TCP 8000. JOIN: enter the GNH room code, then join by IP at 127.0.0.1 and the host's game port (normally 8000). If the native host selects 8001–8009, use that same port on JOIN. Use matching game builds. The native online gateway is separate from this GNH direct-IP session.",
  },
  stunt_rally: {
    ...udp("Stunt Rally", "4243"), localBasePort:40000, connectAddress:"127.0.0.1:40000", support:"tested", tunnelReady:true, roleSpecificGameArguments:true,
    note:"Confirmed on two PCs through GNH: matching Stunt Rally builds, cars and tracks. HOST: Multiplayer > Create, local game port 4243. JOIN: GNH room code, then Multiplayer > Direct connect: address 127.0.0.1, port 40000. Each game keeps its own native UDP socket. SR-MasterServer lists games; it is not a racing dedicated server. Extra native peer routes need separate multiplayer validation.",
  },
  revolt_rvgl: {
    ...udp("Re-volt RVGL", "2310"), localBasePort:40000, connectAddress:"127.0.0.1:40000", support:"tested", tunnelReady:true, roleSpecificGameArguments:true,
    defaultHostGameArguments:"-lobby -nop2p -serverport 2310", defaultJoinGameArguments:"-lobby {connect}",
    gameArgumentsHint:"Select rvgl_launcher.exe or the installed rvgl.exe. GNH resolves the launcher's installed game and retains its content/save folders. HOST uses RVGL's centralized -nop2p mode. A recent RVGL build is required for address:port lobby arguments.",
    note:"HOST: GNH opens the RVGL lobby on native UDP 2310 with -nop2p, keeping player traffic through the host. JOIN: the room code selects this profile and -lobby 127.0.0.1:40000 enters the helper tunnel. Use matching RVGL builds, cars and tracks. This is separate from the original Re-Volt DirectPlay profile.",
  },
  wargus: {
    ...udp("Wargus", "6660"), localBasePort:6660, connectAddress:"127.0.0.1", support:"tested", tunnelReady:true, roleSpecificGameArguments:true,
    defaultHostGameArguments:"-P 6660", defaultJoinGameArguments:"-P 6661",
    gameArgumentsHint:"Keep wargus.exe with its matching Stratagus installation and extracted Warcraft II assets. JOIN's native port 6661 leaves the required helper port 6660 free.",
    note:"Confirmed on two PCs through GNH: matching Wargus/Stratagus versions and map files. HOST: create a direct-IP game on UDP 6660. JOIN: enter the GNH room code, then add/connect to server IP 127.0.0.1 in Wargus, without a :port suffix. The helper owns 6660 and the JOIN game uses -P 6661. Extra players need a separate peer-mesh test.",
  },
  openclonk: {
    ...tcp("OpenClonk", "11111,11112"), localBasePort:11111, connectAddress:"127.0.0.1:11111", support:"tested", tunnelReady:true, roleSpecificGameArguments:true,
    defaultHostGameArguments:"", defaultJoinGameArguments:"",
    gameArgumentsHint:"GNH uses OpenClonk's supported TCP transport. The host's TCP 11111 game reference is rewritten to the helper's TCP 11112 session endpoint. JOIN's native TCP listener uses 11122 to keep helper ports free.",
    note:"Confirmed on two PCs through GNH with matching OpenClonk versions. HOST: create a network game normally. JOIN: enter the room code, then join 127.0.0.1:11111 from the in-game network menu. Leave game arguments empty. Native UDP is disabled for this profile and the reference advertises only the helper TCP endpoint. Extra peer connections require separate multiplayer validation.",
  },

  minecraft_java: {
    ...tcp("Minecraft Java Edition", "25565"),
    support:"tested",
    connectAddress: "127.0.0.1:25565", localBasePort: 25565,
    dedicatedServerToggle: true, defaultDedicatedServerEnabled: true,
    dedicatedServerRequiredOnHost: true, roleSpecificGameArguments: true,
    dedicatedServerHint: "Select your Minecraft Java server.jar. Server 26.3 requires Java 25.",
    defaultServerArguments: "-Xms512M -Xmx1024M nogui",
    dedicatedServerArgumentsHint: "Select server.jar, not server.bat. Memory switches are passed to Java before -jar. Accept Minecraft's EULA in eula.txt first. Use Server options for operators and world settings. Omit nogui to show Minecraft's own window. Existing properties are backed up; authentication stays unchanged.",
    gameArgumentsHint: "Select your Minecraft launcher, start the same Java Edition version as the server, then Multiplayer > Direct Connection > 127.0.0.1:25565. Launcher arguments do not automatically select a Minecraft account/version.",
    note: "HOST: use the matching server.jar and Java runtime, accept eula.txt, then click Host. GNH starts the Java server in its own console and waits for TCP 25565. JOIN: enter the GNH room code and connect inside Minecraft Java to 127.0.0.1:25565. Use matching client/server versions and mod sets. Use Server options for operators, console commands and Stop & save.",
  },
  atomic_bomberman_andrei_ace: {
    ...mixed("Atomic Bomberman Andrei-Ace", "1997"),
    support:"tested",
    localBasePort: 1997, connectAddress: "127.0.0.1:1997", tunnelReady: true,
    roleSpecificGameArguments: true,
    note: "HOST: open LAN > Host game. JOIN: enter the room code in GNH, then LAN > Join by IP > 127.0.0.1:1997. Use matching game/protocol versions. TCP lobby/setup and encrypted QUIC/UDP gameplay share port 1997; both enter GNH. Choose the direct LAN/IP mode for this session.",
  },
  atomic_bomberman_elraro: {
    ...mixed("Atomic Bomberman Elraro", "27410"),
    support:"tested",
    localBasePort: 27410, connectAddress: "127.0.0.1:27410", tunnelReady: true,
    dedicatedServerToggle: true, defaultDedicatedServerEnabled: true,
    dedicatedServerHint: "atomic_server.exe from the matching Atomic Bomberman Elraro build",
    dedicatedServerImages: ["atomic_server.exe"],
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "--connect {connect}", defaultJoinGameArguments: "--connect {connect}",
    defaultInGameHostGameArguments: "--host 27410",
    defaultServerArguments: "--port 27410 --hidden",
    dedicatedServerArgumentsHint: "The first player to join is the lobby administrator. --hidden disables native LAN discovery; direct GNH connections still work. Optional --game-dir points to your installed assets. Leave native --online/--upnp off for this GNH session.",
    note: "HOST: GNH can start atomic_server.exe and then connect atomic.exe to the local server. Without the dedicated option, the HOST game uses --host 27410. JOIN uses --connect 127.0.0.1:27410 through GNH. UDP gameplay and the game's TCP fallback use the same port. The first player configures and starts the match in the lobby.",
  },
  open_atomic_bomberman_97: {
    ...udp("Atomic Bomberman Open 97", "8000"),
    support:"tested",
    localBasePort: 8000, connectAddress: "127.0.0.1:8000", tunnelReady: true,
    roleSpecificGameArguments: true,
    gameArgumentsHint: "Keep OPEN-BM95.exe next to the original game assets, or supply the original game folder as a quoted positional argument. Host/join using the direct LAN/IP menus.",
    note: "Direct LAN mode connects two machines. HOST: Start Network Game > Host LAN Game (UDP 8000). JOIN: enter the room code in GNH, then Join by IP Address / Join Network Game and enter 127.0.0.1:8000. The host's seed and roster/map setup travel through the same UDP session. Use this direct LAN/IP mode for GNH; the game's online lobby codes belong to its separate matchmaker.",
  },
  timeshift: {
    ...udp("TimeShift", "7777"), lanRoutePort: 55024, localBasePort: 40000,
    dedicatedServerToggle: false, tunnelReady: true, roleSpecificGameArguments: true,
    defaultHostGameArguments: "", defaultJoinGameArguments: "",
    connectAddress: "127.0.0.2:7777",
    note: "Install the same TimeShift Co-op version on both PCs (game patch 1.2). HOST: Co-op, choose a chapter and LAN. JOIN: enter the GNH room code, then select the room in the Co-op LAN list or use 127.0.0.2:7777 in Direct connection. Choose READY in the pause menu on both PCs. Let GNH launch the game.",
  },
  darkwood: {
    ...mixed("Darkwood", "7777,7778"), localBasePort: 7777,
    dedicatedServerToggle: false, tunnelReady: true, roleSpecificGameArguments: true,
    defaultHostGameArguments: "", defaultJoinGameArguments: "",
    connectAddress: "127.0.0.1:7777",
    note: "Install the same Darkwood Co-op/BepInEx mod on both PCs. HOST: host a co-op world on port 7777. JOIN: enter the GNH room code, then use the mod's IP connection to 127.0.0.1, port 7777. UDP 7777 carries play and TCP 7778 carries world synchronization. Keep the two default ports together. Steam P2P is a different transport; select the mod's IP/UDP option.",
  },
  skyrim_together_reborn: {
    ...udp("The Elder Scrolls V: Skyrim Special Edition", "10578"), localBasePort: 40000,
    tunnelReady: true, roleSpecificGameArguments: true,
    defaultHostGameArguments: "", defaultJoinGameArguments: "",
    defaultDedicatedServerEnabled: true, dedicatedServerRequiredOnHost: true,
    dedicatedServerImages: ["SkyrimTogetherServer.exe"],
    dedicatedServerHint: "SkyrimTogetherServer.exe from the same Skyrim Together Reborn installation",
    dedicatedServerArgumentsHint: "Normally empty. Configure config\\STServer.ini while the server is stopped; uPort must be 10578. Existing passwords and gameplay settings stay in that file.",
    hostGameArgumentsHint: "Launch SkyrimTogether.exe and connect in the Together menu to 127.0.0.1:10578 after loading a save.",
    joinGameArgumentsHint: "Launch SkyrimTogether.exe, load a save, then connect in the Together menu to 127.0.0.1:40000.",
    note: "Requires a compatible Skyrim Special Edition build and matching Skyrim Together Reborn on every PC. HOST: select SkyrimTogetherServer.exe; GNH starts the local server before the client. In the Together menu connect HOST to 127.0.0.1:10578 and JOIN to 127.0.0.1:40000. Configure the same content/mods and the server port 10578 first.",
  },

  hidden_dangerous: { ...ipxWrapper("Hidden & Dangerous", "had", 55275), support: "tested", note: "Select the original Hidden & Dangerous executable with IPXWrapper installed. Start HOST/JOIN in GNH, then create or join an IPX multiplayer game in the game menus." },
  cultures2: { ...udp("Cultures 2", "2302-2400"), lanRoutePort: 55019, localBasePort: 40000, dedicatedServerToggle: false, tunnelReady: true, connectAddress: "127.0.0.1", note: "HOST: create a LAN/Direct-IP game. JOIN: enter the GNH room code, then select the room in the game browser or enter 127.0.0.1. GNH routes DirectPlay discovery and Connect to the same IPv4 helper endpoint. Let GNH launch both copies." },
  alien_nations: { ...directPlay("Alien Nations"), dedicatedServerToggle: false, tunnelReady: true, note: "Complete the R2P launcher setup once. GNH keeps the selected launcher path and starts its AN.exe with the DirectPlay route. HOST creates a TCP/IP game; JOIN selects TCP/IP and enters 127.0.0.2 if asked for an address." },
  gforce: { ...udp("G-Force", "44139", "tested"), localBasePort: 40000, dedicatedServerToggle: false, tunnelReady: true, connectAddress: "127.0.0.1:40000", note: "Install the matching co-op mod on both PCs. HOST loads a game to open the local IP server on UDP 44139. JOIN uses Connect by IP / F8 with 127.0.0.1:40000; GNH saves that address in GForceCoop.ini before launching JOIN. Use IP mode for this GNH session." },
  hidden_dangerous2: { ...udp("Hidden & Dangerous 2", "2302,31567-31570"), lanRoutePort: 55020, localBasePort: 40000, dedicatedServerToggle: false, tunnelReady: true, connectAddress: "127.0.0.1", note: "HOST: create a normal LAN game. JOIN: enter the GNH room code, then choose the room in the LAN browser (or enter 127.0.0.1 when prompted). GNH routes DirectPlay control and the separate UDP gameplay channel; let GNH launch both copies." },
  amnesia_dark_descent: { ...udp("Amnesia: The Dark Descent", "27960", "tested"), localBasePort: 27960, dedicatedServerToggle: false, tunnelReady: true, connectAddress: "127.0.0.1:27960", note: "Install matching Amnesia Co-op versions on both PCs. HOST chooses Host by IP on UDP 27960. JOIN chooses Join by IP, with Host IP 127.0.0.1 and Port 27960 in coop.cfg. GNH carries that direct-IP session; Steam invitations use a separate transport." },
  jericho: { ...udp("Clive Barker's Jericho", "28100,28199"), lanRoutePort: 55021, localBasePort: 40000, dedicatedServerToggle: false, tunnelReady: true, connectAddress: "LAN browser through GNH", note: "HOST: Install the same Jericho Co-op mod on both PCs and choose Local network when hosting. JOIN: enter the GNH room code, then choose the HOST in the in-game LAN browser. If the game asks for an IP, use 127.0.0.2. Let GNH launch both game copies." },
  crysis: { ...tcp("Crysis", "64288"), support: "tested", inGameSupport: "tested", localBasePort: 64288, dedicatedServerToggle: false, tunnelReady: true, connectAddress: "Co-op code in game", roleSpecificGameArguments: true, defaultHostGameArguments: "+sv_port 64087", defaultJoinGameArguments: "", note: "HOST: create a co-op campaign and wait for its co-op code. JOIN: enter the GNH room code first, then Multiplayer → Co-op game → Join a friend and enter the HOST co-op code. Both copies use the same mod version. Keep GNH running; local campaign saves remain in Crysis." },
  bmw_m3_challenge: {
    ...mixed("BMW M3 Challenge", "34297,34298,34347"),
    support: "tested",
    inGameSupport: "tested",
    dedicatedSupport: "tested",
    lanRoutePort: 55010,
    localBasePort: 40000,
    note: "HOST: create a normal LAN game after GNH launches the game. JOIN: enter the GNH room code, then select the HOST in the game LAN browser. Keep both helpers running.",
    connectAddress: "LAN browser through GNH",
  },
  zero_ad: {
    ...udp("0 A.D. Empires Ascendant", "20595"),
    support: "tested",
    inGameSupport: "tested",
    dedicatedSupport: "tested",
    localBasePort: 20595,
    connectAddress: "127.0.0.1:20595",
    note: "HOST: create a multiplayer game on UDP 20595. JOIN: enter the room code in GNH, then use Multiplayer > Join Game with address 127.0.0.1 and the game's normal port 20595. Disable the game's UPnP while using GNH and match versions/mods on both PCs.",
  },
  juiced: {
    ...udp("Juiced", "8666,8667"),
    support: "tested",
    inGameSupport: "tested",
    dedicatedSupport: "tested",
    lanRoutePort: 55011,
    localBasePort: 40000,
    connectAddress: "LAN browser through GNH",
    note: "HOST: create a normal LAN game after GNH launches the game. JOIN: enter the GNH room code, then select the HOST in the game LAN browser. Keep GNH running on both PCs during the game.",
  },
  fear2: {
    ...udp("F.E.A.R. 2: Project Origin", "27888"),
    support: "tested",
    inGameSupport: "tested",
    dedicatedSupport: "tested",
    lanRoutePort: 55012,
    localBasePort: 40000,
    connectAddress: "LAN browser through GNH",
    note: "HOST: create a normal LAN game after GNH launches the game. JOIN: enter the GNH room code, then select the HOST in the game LAN browser. Keep GNH running on both PCs during the game.",
    dedicatedServerHint: "FEAR2Server.exe from the matching dedicated server distribution",
  },
  daikatana: {
    ...udp("Daikatana", "27992"),
    support: "tested",
    inGameSupport: "tested",
    dedicatedSupport: "tested",
    lanRoutePort: 55013,
    localBasePort: 40000,
    connectAddress: "LAN browser through GNH",
    note: "HOST: create a multiplayer server on UDP 27992. JOIN: enter the GNH room code, then select the HOST in the LAN browser or connect to 127.0.0.1:40000. Keep GNH running on both PCs during the game.",
    dedicatedServerHint: "daikatana.exe with dedicated server arguments",
    defaultServerArguments: "+set dedicated 1 +set port 27992 +map e1m1a",
  },
  delta_force_bhd_coop: {
    ...udp("Delta Force: Black Hawk Down Coop", "32768"),
    support: "tested", inGameSupport: "tested", dedicatedSupport: "tested",
    lanRoutePort: 55023, localBasePort: 40000, connectAddress: "LAN browser through GNH",
    note: "HOST creates a LAN co-op session using Jointops_64Hz.exe. JOIN uses Jointops.exe from the same Coop folder, opens Multiplayer, then Search. Both players first enter the same GNH room. This mod uses the Joint Operations framework.",
    dedicatedServerHint: "Jointops_64Hz.exe from the co-op mod installation",
  },
  delta_force_bhd: {
    ...udp("Delta Force: Black Hawk Down", "17479,21575"),
    support: "tested",
    inGameSupport: "tested",
    dedicatedSupport: "tested",
    lanRoutePort: 55014,
    localBasePort: 40000,
    connectAddress: "LAN browser through GNH",
    note: "HOST: create a normal LAN game after GNH launches the game. JOIN: enter the GNH room code, then select the HOST in the game LAN browser. Keep GNH running on both PCs during the game.",
    dedicatedServerHint: "dfbhd.exe or the dedicated server executable supplied with your installation",
  },
  midnight_club2: {
    ...udp("Midnight Club II", "9741"),
    lanRoutePort: 55015,
    localBasePort: 40000,
    connectAddress: "LAN browser through GNH",
    note: "HOST: create a normal LAN game after GNH launches the game. JOIN: enter the GNH room code, then select the HOST in the game LAN browser. Keep GNH running on both PCs during the game.",
  },
  toca_race_driver2: {
    ...udp("TOCA Race Driver 2", "10975,10976"),
    support: "tested",
    inGameSupport: "tested",
    dedicatedSupport: "tested",
    lanRoutePort: 55016,
    localBasePort: 40000,
    connectAddress: "LAN browser through GNH",
    note: "HOST: create a normal LAN game after GNH launches the game. JOIN: enter the GNH room code, then select the HOST in the game LAN browser. Keep GNH running on both PCs during the game.",
  },
  toca_race_driver3: {
    ...udp("TOCA Race Driver 3", "3658,40777"),
    lanRoutePort: 55017,
    localBasePort: 40000,
    connectAddress: "LAN browser through GNH",
    note: "HOST: create a normal LAN game after GNH launches the game. JOIN: enter the GNH room code, then select the HOST in the game LAN browser. Keep GNH running on both PCs during the game.",
  },
  vampire_redemption: {
    ...directPlay("Vampire: The Masquerade - Redemption"),
    support: "tested",
    inGameSupport: "tested",
    dedicatedSupport: "tested",
    ports: "2300-2400,27960",
    note: "HOST: start GNH and host a TCP/IP multiplayer story. JOIN: enter the GNH code, then use TCP/IP with 127.0.0.2. Keep GNH running on both PCs during the game.",
  },
  terraria: {
    ...tcp("Terraria", "7777"),
    connectAddress: "127.0.0.1:7777",
    roleSpecificGameArguments: true,
    defaultJoinGameArguments: "-join 127.0.0.1 -port {connect_port}",
    joinGameArgumentsHint: "Terraria opens the character selection for the local GNH tunnel when its build supports the JOIN arguments. If needed, use Multiplayer > Join via IP.",
    dedicatedServerToggle: true,
    dedicatedServerRequiredOnHost: true,
    dedicatedServerHint: "TerrariaServer.exe from your Terraria installation",
    dedicatedServerImages: ["TerrariaServer.exe"],
    defaultServerArguments: "-config serverconfig.txt -port 7777 -noupnp",
    dedicatedServerArgumentsHint: "Keep serverconfig.txt next to TerrariaServer.exe. Choose a world in the server console if prompted and wait for TCP 7777 before joining.",
  },
  worms_world_party_remastered: {
    ...mixed("Worms World Party Remastered", "17011,17012"),
    localBasePort: 40172,
    connectAddress: "Local Network in Worms",
    note: "Create or join the GNH room by code. Let GNH launch w2.exe on both PCs and open Local Network after the routes are installed. HOST creates a match and JOIN selects it. GNH carries the UDP 17012 room advertisement and TCP 17011 game connection.",
  },
  road_rash_30th_anniversary: {
    ...udp("Road Rash 30th Anniversary Edition", "6995,6996", "tested", "Uses the same Road Rash native UDP bridge as the retail profile: 6995 discovery, 6996 handoff and the negotiated gameplay port. Create or join a Mano-to-Mano TCP/IP game in the LAN browser."),
    localBasePort: 40000,
    connectAddress: "LAN browser — automatic Road Rash bridge",
  },
  rise_of_the_triad_ludicrous: {
    editablePorts: true,
    localBasePort: 5069,
    ...udp("Rise of the Triad: Ludicrous Edition", "5069", "tested", "HOST: create a LAN multiplayer server after GNH launches the game. JOIN: enter the room code in GNH, let GNH launch the game, then select the HOST in the normal LAN lobby/server browser. GNH routes native lobby discovery and selected-server UDP through this room using IPv4. Keep GNH running; use matching game versions and content. Lobby routing still needs a two-PC gameplay test."),
    connectAddress: "127.0.0.1:5069",
    roleSpecificGameArguments: true,
    joinGameArgumentsHint: "Launch normally and join from the in-game LAN lobby or Join Address.",
  },
  sin_gold: {
    editablePorts: true,
    localBasePort: 27015,
    ...udp("SiN Gold", "27015", "tested", "HOST: create a LAN multiplayer server after GNH launches the game. JOIN: enter the room code in GNH, let GNH launch the game, then select the HOST in the normal LAN lobby/server browser. GNH routes native lobby discovery and selected-server UDP through this room using IPv4. Keep GNH running; use matching game versions and content. Lobby routing still needs a two-PC gameplay test."),
    connectAddress: "127.0.0.1:27015",
    roleSpecificGameArguments: true,
    defaultJoinGameArguments: "+connect {connect}",
  },
  sin_reloaded: {
    editablePorts: true,
    localBasePort: 28010,
    ...udp("SiN Reloaded", "28010", "tested", "HOST: create a LAN multiplayer server after GNH launches the game. JOIN: enter the room code in GNH, let GNH launch the game, then select the HOST in the normal LAN lobby/server browser. GNH routes native lobby discovery and selected-server UDP through this room using IPv4. Keep GNH running; use matching game versions and content. Lobby routing still needs a two-PC gameplay test."),
    connectAddress: "127.0.0.1:28010",
    roleSpecificGameArguments: true,
    joinGameArgumentsHint: "Launch normally and select the HOST in the in-game LAN browser.",
  },
  blood_refreshed_supply: {
    editablePorts: true,
    localBasePort: 5069,
    ...udp("Blood: Refreshed Supply", "5069", "tested", "HOST: create a LAN multiplayer server after GNH launches the game. JOIN: enter the room code in GNH, let GNH launch the game, then select the HOST in the normal LAN lobby/server browser. GNH routes native lobby discovery and selected-server UDP through this room using IPv4. Keep GNH running; use matching game versions and content. Lobby routing still needs a two-PC gameplay test."),
    connectAddress: "127.0.0.1:5069",
  },
  turok2_remastered: {
    editablePorts: true,
    localBasePort: 5069,
    ...udp("Turok 2: Seeds of Evil (Remastered)", "5069", "tested", "HOST: create a LAN multiplayer server after GNH launches the game. JOIN: enter the room code in GNH, let GNH launch the game, then select the HOST in the normal LAN lobby/server browser. GNH routes native lobby discovery and selected-server UDP through this room using IPv4. Keep GNH running; use matching game versions and content. Lobby routing still needs a two-PC gameplay test."),
    connectAddress: "127.0.0.1:5069",
  },
  outlaws_remastered: {
    editablePorts: true,
    localBasePort: 5069,
    ...udp("Outlaws + Handful of Missions: Remaster", "5069", "tested", "HOST: create a LAN multiplayer server after GNH launches the game. JOIN: enter the room code in GNH, let GNH launch the game, then select the HOST in the normal LAN lobby/server browser. GNH routes native lobby discovery and selected-server UDP through this room using IPv4. Keep GNH running; use matching game versions and content. Lobby routing still needs a two-PC gameplay test."),
    connectAddress: "127.0.0.1:5069",
    roleSpecificGameArguments: true,
    joinGameArgumentsHint: "Launch normally and join from the in-game LAN lobby or Join Address.",
  },
  emulator_mesen: {
    ...tcp("Nintendo Nes", "2000"),
    support: "tested",
    connectAddress: "127.0.0.1:2000",
    note: "HOST: open a matching ROM in Mesen, then Tools > Netplay > Start Server on TCP port 2000. JOIN: click Join in GNH, then Tools > Netplay > Connect to Server: host 127.0.0.1, port 2000. Both PCs must use this GNH version and the same netplay port. Enter 127.0.0.1 on JOIN so the connection uses GNH; entering the HOST LAN IP connects directly. Select your controller in Mesen. Use the same Mesen version and ROM; disable run-ahead for netplay.",
    gameArgumentsHint: "Optional emulator arguments only. Open the ROM and start/join netplay in the emulator; GNH does not download games or emulate controllers.",
  },
  emulator_mesen_s: {
    ...tcp("Nintendo Snes", "2000"),
    support: "tested",
    connectAddress: "127.0.0.1:2000",
    note: "HOST: open a matching ROM in Mesen-S, then Tools > Netplay > Start Server on TCP port 2000. JOIN: click Join in GNH, then Tools > Netplay > Connect to Server: host 127.0.0.1, port 2000. Both PCs must use this GNH version and the same netplay port. Enter 127.0.0.1 on JOIN so the connection uses GNH; entering the HOST LAN IP connects directly. Select your controller in Mesen-S. Use the same emulator version and ROM. This preset targets the legacy Mesen-S executable you selected.",
    gameArgumentsHint: "Optional emulator arguments only. Open the ROM and start/join netplay in the emulator; GNH does not download games or emulate controllers.",
  },
  emulator_project64: {
    ...tcp("Nintendo 64", "6400"),
    support: "tested",
    connectAddress: "127.0.0.1:6400",
    note: "Requires the AQZ Netplay Input Plugin (play64.com); standard Project64 alone has no netplay. Configure AQZ and its real controller plugin on every PC, then open the same ROM/save. HOST: in the AQZ window type /host 6400. JOIN: after GNH Join, type /join 127.0.0.1:6400. HOST types /start once everyone is ready. This preset carries AQZ TCP, including its input fallback; native optional UDP is not tunneled. Do not use a public AQZ server or another host IP.",
    gameArgumentsHint: "Optional emulator arguments only. Open the ROM and start/join netplay in the emulator; GNH does not download games or emulate controllers.",
  },
  emulator_dolphin: {
    ...udp("Nintendo - Gamecube/Wii", "2626", "tested"),
    connectAddress: "127.0.0.1:40000",
    note: "HOST: in Dolphin use Tools > Start NetPlay, choose Direct Connection and host on UDP port 2626, then select the game. JOIN: after GNH Join, use Direct Connection with address 127.0.0.1 and port 40000. These ports are intentionally different: the JOIN helper maps local UDP 40000 to HOST UDP 2626. Enter 127.0.0.1 on JOIN so the connection uses GNH; entering the HOST LAN IP connects directly. HOST assigns controllers and starts the game. Use the same Dolphin build, game revision and settings. Do not use a Dolphin traversal code with this GNH preset.",
    gameArgumentsHint: "Optional emulator arguments only. Open the ROM and start/join netplay in the emulator; GNH does not download games or emulate controllers.",
  },
  emulator_kega_fusion: {
    ...udp("Sega - Genesis / 32X", "5394", "tested"),
    connectAddress: "127.0.0.1:5394",
    note: "Kega Fusion EX uses the original Fusion 3.64 netplay. Both load the same ROM in the same emulator version. HOST: File > Netplay > Start Netplay Game on UDP 5394. JOIN: after GNH Join, use File > Netplay > Join Netplay Game and address 127.0.0.1. Configure the local Port 1 controller on each PC. Two-player route is experimental; test admission and both controllers before longer play.",
    gameArgumentsHint: "Optional emulator arguments only. Open the ROM and start/join netplay in the emulator; GNH does not download games or emulate controllers.",
    localBasePort: 5394,
  },

  black_and_white_ultimate: {
    ...tcp("Black & White: Ultimate", "2611,2612,6014"),
    support: "tested",
    tunnelReady: true,
    localBasePort: 40000,
    connectAddress: "127.0.0.1",
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "",
    defaultJoinGameArguments: "",
    hostGameArgumentsHint: "Select Ultimate\\BWUltimate.exe. Open Join Online Game > On your Local Network on both PCs; PC1 hosts after PC3 joins it.",
    joinGameArgumentsHint: "Leave empty. Launch through GNH, open Join Online Game > On your Local Network, and select the HOST computer.",
    note: "Confirmed through GNH on two PCs: discovery, successful join and a short in-game session, with matching native TCP/UDP totals. Requires Retail Black & White with matching Ultimate versions and maps. Supports one HOST and one JOIN. Launch both games through GNH and open their Local Network menus; game traffic uses the common GNH P2P/relay transport.",
  },
  jazz_jackrabbit_2: {
    ...tcp("Jazz Jackrabbit 2", "10052"),
    support: "tested",
    tunnelReady: true,
    connectAddress: "127.0.0.1",
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "",
    defaultJoinGameArguments: "-connect {connect}",
    hostGameArgumentsHint: "Select Jazz2.exe, then New Game > Party Mode > Local Network TCP > Start a new game. Use port 10052.",
    joinGameArgumentsHint: "JOIN starts with -connect 127.0.0.1. The Jazz2 adapter carries the game's TCP and UDP sockets inside the same GNH TCP tunnel.",
    note: "Confirmed through GNH on two PCs after the initial TCP handshake fix: native client request 0x1A and matching UDP totals in both directions. HOST creates the Local Network TCP game before JOIN connects with -connect 127.0.0.1. Both native TCP and UDP use the GNH TCP adapter. Use matching versions and levels.",
  },
  keeperfx: {
    ...udp("Dungeon Keeper / KeeperFX", "5556", "tested"),
    tunnelReady: true,
    localBasePort: 40000,
    connectAddress: "127.0.0.1:40000",
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "",
    defaultJoinGameArguments: "-connect {connect}",
    hostGameArgumentsHint: "Select keeperfx.exe. Create a game using Multiplayer > ENET/UDP on port 5556.",
    joinGameArgumentsHint: "JOIN uses -connect {connect} to join the ENET/UDP room through 127.0.0.1:40000. Requires a current KeeperFX version with -connect support.",
    note: "Tested through GNH with matching native packet/byte counters on HOST and JOIN. Requires KeeperFX and the original Dungeon Keeper data. HOST creates an ENET/UDP room on UDP 5556. JOIN launches keeperfx.exe with -connect 127.0.0.1:40000. Use matching KeeperFX versions, maps and game data on every PC.",
  },
  // Recent Direct IP profiles; support status follows the observed live tests.
  devilutionx: {
    ...tcp("Diablo / DevilutionX", "6112"),
    tunnelReady: true,
    connectAddress: "127.0.0.1 — Client-Server (TCP), port 6112",
    gameArgumentsHint: "Select devilutionx.exe. Original Diablo/Hellfire data must already be installed. Use Multi Player > Client-Server (TCP) on both PCs.",
    note: "HOST: create a Client-Server (TCP) game on port 6112. JOIN: choose Join Game in the same TCP menu and enter 127.0.0.1. Use matching DevilutionX versions and the same Diablo/Hellfire mode. The GOG button provides the original game data; the DevilutionX button opens the engine project.",
  },
  morrowind_tes3mp: {
    legacyName: "The Elder Scrolls III: Morrowind / TES3MP",
    ...udp("The Elder Scrolls III: Morrowind", "25565", "tested"),
    tunnelReady: true,
    localBasePort: 40000,
    connectAddress: "127.0.0.1:40000",
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "--connect={connect}",
    defaultJoinGameArguments: "--connect={connect}",
    hostGameArgumentsHint: "Select tes3mp.exe. HOST client connects to its local tes3mp-server.exe on 127.0.0.1:25565 with --connect={connect}.",
    joinGameArgumentsHint: "Select tes3mp.exe. JOIN uses --connect={connect}; GNH expands this to 127.0.0.1:40000. Append --password=your_password for a protected server.",
    dedicatedServerHint: "tes3mp-server.exe from the same TES3MP installation",
    dedicatedServerImages: ["tes3mp-server.exe"],
    defaultDedicatedServerEnabled: true,
    dedicatedServerRequiredOnHost: true,
    dedicatedServerArgumentsHint: "Leave empty for the normal TES3MP server. Set General port=25565 in tes3mp-server-default.cfg. Configure Morrowind data and the server scripts before hosting.",
    note: "Requires TES3MP and an installed/configured Morrowind data directory. Select tes3mp.exe as Game and tes3mp-server.exe as Dedicated server on HOST. GNH starts the server and waits for UDP 25565 before starting the local client; JOIN connects automatically through 127.0.0.1:40000. Two-PC testing confirmed matching helper packet/byte counters in both directions. Keep TES3MP versions, content files and plugin order identical on all PCs.",
  },
  call_of_juarez_bound_in_blood: {
    ...udp("Call of Juarez: Bound in Blood", "27632", "tested"),
    tunnelReady: true,
    localBasePort: 40000,
    connectAddress: "127.0.0.1:40000",
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "",
    defaultJoinGameArguments: "-join {connect}",
    hostGameArgumentsHint: "Select CoJBiBGame_x86.exe. Create a LAN game on UDP 27632.",
    joinGameArgumentsHint: "JOIN tries -join {connect}. If the menu remains open, select the HOST in the LAN browser; the scoped route also redirects native UDP 27632 to GNH.",
    note: "Confirmed on two PCs with matching GNH gameplay packet and byte counters in both directions. HOST creates a LAN game on UDP 27632. JOIN launches through GNH; select the HOST in the LAN browser if -join leaves the menu open. Use matching game patches, maps and multiplayer modifications.",
  },
  call_of_juarez: {
    ...udp("Call of Juarez", "26000,26100", "tested"),
    tunnelReady: true,
    localBasePort: 40000,
    connectAddress: "127.0.0.1:40001",
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "",
    defaultJoinGameArguments: "-join {connect}",
    hostGameArgumentsHint: "Select CoJ.exe or CoJ_DX10.exe. In Multiplayer > Create LAN Game > Server Settings use Game port 26100 for this preset.",
    joinGameArgumentsHint: "JOIN starts with -join {connect}, expanded to 127.0.0.1:40001. If the menu remains open, select the HOST in the LAN browser after launching through GNH.",
    note: "Confirmed on two PCs with matching GNH gameplay packet and byte counters in both directions. HOST creates a LAN game with Game port 26100. JOIN launches through GNH using -join {connect} or selects the HOST in the LAN browser. Use matching game patches and maps.",
  },
  brothers_in_arms_earned_in_blood: {
    ...udp("Brothers in Arms: Earned in Blood", "7777,7778,8777", "tested"),
    tunnelReady: true,
    localBasePort: 40000,
    connectAddress: "127.0.0.1:40000",
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "",
    defaultJoinGameArguments: "",
    hostGameArgumentsHint: "Select System\\EiB.exe. Create a LAN multiplayer or cooperative Skirmish game.",
    joinGameArgumentsHint: "Leave empty. Start EiB.exe through GNH, then select the HOST in the multiplayer LAN browser.",
    note: "Confirmed on two PCs: LAN discovery, successful join and bidirectional gameplay traffic through GNH. HOST creates a LAN multiplayer or cooperative Skirmish game. JOIN leaves launch arguments empty and selects the HOST in the LAN browser. Use the same GNH version and matching game patches, maps and mods on both PCs.",
  },
  // The earlier Direct IP additions are also confirmed by two-PC tests.
  sm64coopdx: {
    ...udp("Super Mario 64", "7777", "tested"),
    tunnelReady: true,
    localBasePort: 40000,
    connectAddress: "127.0.0.1:40000",
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "",
    defaultJoinGameArguments: "--client 127.0.0.1 {connect_port} --console",
    hostGameArgumentsHint: "HOST: create a Direct Connection game on port 7777. Keep the normal game menus for choosing the save and settings.",
    joinGameArgumentsHint: "JOIN starts Direct Connection automatically: --client 127.0.0.1 {connect_port} --console. The port resolves to 40000. A console window also opens; keep it open while playing.",
    note: "Confirmed on two PCs with matching bidirectional GNH packet and byte counters. HOST creates a Direct Connection game on UDP 7777. JOIN starts automatically against GNH at 127.0.0.1:40000 with --client and --console. Keep the console open while playing.",
  },
  srb2: {
    ...udp("Sonic Robo Blast 2", "5029", "tested"),
    tunnelReady: true,
    localBasePort: 40000,
    connectAddress: "127.0.0.1:40000",
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "",
    defaultJoinGameArguments: "-connect {connect}",
    hostGameArgumentsHint: "HOST: open Multiplayer > Host Game and create a server on UDP 5029. An unlisted game is sufficient for a GNH room.",
    joinGameArgumentsHint: "JOIN: -connect {connect} starts SRB2 against 127.0.0.1:40000. Alternatively, enter that address in Specify server address or use the console command connect 127.0.0.1:40000.",
    dedicatedServerHint: "The SRB2 executable (optional dedicated mode)",
    defaultServerArguments: "-dedicated -port 5029",
    dedicatedServerArgumentsHint: "Optional SRB2 dedicated server: -dedicated -port 5029. Configure the map and gametype in SRB2's server configuration.",
    note: "Confirmed on two PCs with matching bidirectional GNH packet and byte counters. SRB2 uses UDP 5029 on HOST; JOIN connects to GNH at 127.0.0.1:40000. Use matching game versions and addons.",
  },
  insane: {
    ...directPlay("1NSANE"),
    support: "tested",
    tunnelReady: true,
    gameArgumentsHint: "Select the installed 1NSANE game executable. HOST creates a TCP/IP multiplayer session; JOIN selects TCP/IP and uses 127.0.0.2 when asked for the host address.",
    note: "Confirmed on two PCs through GNH after the asymmetric UDP fix: HOST and JOIN game packet/byte counters match in both directions. Select TCP/IP and Client-Server on both PCs; JOIN uses 127.0.0.2 when asked for an address.",
  },
  settlers4: {
    ...mixed("The Settlers IV: Gold Edition", "3000,3105"),
    support: "tested",
    tunnelReady: true,
    localBasePort: 3000,
    connectAddress: "127.0.0.1 — enter host address, then Search Host",
    gameArgumentsHint: "Select the Gold Edition game executable. HOST creates a LAN game; JOIN enters 127.0.0.1 as the host address and clicks Search Host.",
    note: "Confirmed on two PCs through GNH with matching packet/byte counters in both directions. Let GNH launch the game on both PCs. HOST creates a LAN game; JOIN enters 127.0.0.1 and clicks Search Host. Use matching Gold Edition versions.",
  },
  // More Windows game profiles.
  atomic_bomberman_fan_remake: {
    ...tcp("Atomic Bomberman GoldenCode", "4711"),
    tunnelReady: true,
    connectAddress: "127.0.0.1:4711",
    note: "GoldenCode's fan remake uses direct TCP/IP on TCP 4711 by default. HOST creates the network game on port 4711; JOIN uses 127.0.0.1 as the master/server address so the connection enters GNH.",
  },
  battle_city: {
    ...mixed("Battle City Multiplayer", "2596,2597", "The supplied KryoNet remake uses TCP 2596 for its reliable connection and UDP 2597 for game updates. JOIN connects to 127.0.0.1; GNH exposes the original fixed ports locally."),
    tunnelReady: true,
    connectAddress: "127.0.0.1",
  },
  knights_and_merchants: {
    ...tcp("Knights and Merchants / KaM Remake", "56789"),
    tunnelReady: true,
    connectAddress: "127.0.0.1:56789",
    dedicatedServerToggle: true,
    defaultDedicatedServerEnabled: false,
    dedicatedServerHint: "KaM_DedicatedServer.exe",
    dedicatedServerImages: ["KaM_DedicatedServer.exe"],
    dedicatedServerArgumentsHint: "KaM Remake dedicated server uses TCP 56789 by default. Usually leave arguments empty and configure the server in its normal settings file.",
    note: "KaM Remake direct-connect multiplayer uses TCP 56789. UDP 56788 is LAN announce/discovery only and is intentionally not tunneled; JOIN direct-connects to 127.0.0.1:56789.",
  },
  rollercoaster_tycoon_2: {
    legacyName: "RollerCoaster Tycoon 2 / OpenRCT2",
    ...tcp("RollerCoaster Tycoon 2", "11753"),
    tunnelReady: true,
    connectAddress: "127.0.0.1:11753",
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "",
    defaultJoinGameArguments: "join 127.0.0.1 --port 11753",
    hostGameArgumentsHint: "HOST: GNH launches the real OpenRCT2 binary. Leave arguments blank, then create the multiplayer server in OpenRCT2 on TCP 11753.",
    joinGameArgumentsHint: "JOIN: GNH resolves OpenLauncher to the installed openrct2.exe and starts it with: join 127.0.0.1 --port 11753.",
    note: "OpenRCT2 multiplayer uses TCP 11753 by default. GNH 0.7.081 resolves a selected OpenLauncher.exe to the installed openrct2.exe; JOIN then starts OpenRCT2 directly against 127.0.0.1:11753 so real game traffic enters the helper tunnel.",
  },
  simcity_4: {
    legacyName: "SimCity 4 / SC4MP",
    ...tcp("SimCity 4", "7240"),
    tunnelReady: true,
    connectAddress: "127.0.0.1:7240",
    dedicatedServerToggle: true,
    defaultDedicatedServerEnabled: false,
    dedicatedServerHint: "sc4mpserver.exe",
    dedicatedServerImages: ["sc4mpserver.exe"],
    forceElevatedGameLaunch: true,
    defaultGameArguments: "--host 127.0.0.1 --port 7240",
    gameArgumentsHint: "Select sc4mpclient.exe. The default arguments connect the SC4MP client to GNH at 127.0.0.1:7240; edit them if your SC4MP build uses a different CLI.",
    dedicatedServerArgumentsHint: "SC4MP server default port is TCP 7240. Usually no additional arguments are required when the server is configured for that port.",
    note: "SC4MP uses a TCP server connection; this profile tunnels TCP 7240. HOST runs sc4mpserver.exe locally; both players use sc4mpclient.exe against 127.0.0.1:7240. GNH does not directly launch SimCity 4; that final handoff belongs to SC4MP.",
  },
  simpsons_hit_and_run: {
    legacyName: "The Simpsons: Hit & Run / SHAR MP",
    ...udp("The Simpsons: Hit & Run", "7777"),
    tunnelReady: true,
    connectAddress: "127.0.0.1:7777",
    localBasePort: 7777,
    dedicatedServerToggle: true,
    defaultDedicatedServerEnabled: true,
    dedicatedServerRequiredOnHost: true,
    dedicatedServerHint: "SHARMPServer.exe",
    dedicatedServerImages: ["SHARMPServer.exe"],
    defaultServerArguments: "--port 7777",
    defaultGameArguments: "-launch",
    dedicatedServerArgumentsHint: "SHAR MP gameplay uses RakNet on UDP 7777. GNH waits until the local HOST server has bound UDP 7777 before launching the game client.",
    gameArgumentsHint: "Recommended: -launch. In Lucas Mod Launcher enable Multiplayer (Beta) once and keep its Server settings at Host 127.0.0.1, Port 7777; JOIN then reaches the remote RakNet server through GNH UDP 7777.",
    note: "SHAR MP gameplay uses RakNet UDP 7777. HOST runs SHARMPServer.exe locally; JOIN exposes GNH on 127.0.0.1:7777 so the Multiplayer (Beta) client sends its RakNet traffic into the Direct P2P/relay tunnel. TCP 7777 is only relevant to the optional public server-listing path and is not required for a private GNH room.",
  },
  lego_racers_steponit: {
    name: "LEGO Racers / Step On It",
    protocol: "mixed",
    support: "tested",
    ports: "47218,47219",
    connectAddress: "LAN browser — GNH virtual LAN",
    tunnelReady: true,
    note: "GNH 0.7.081 provides a VPN-free virtual LAN for Step On It. HOST discovery on UDP 47217 is relayed to JOIN; on same-LAN tests the JOIN helper continuously shadows the physical HOST advertisement with a GNH local-LAN multicast/broadcast replay sourced from the JOIN PC, so the room resolves to the local TCP 47220 shim instead of the remote PC's native dynamic signaling port. WebRTC signaling crosses GNH on TCP 47218 and SDP candidates are pinned to each PC's GNH UDP 47219 proxy. The helper logs first WebRTC TX/RX counters, emits STEP ON IT FULL GNH PATH CONFIRMED only after discovery, signaling and bidirectional WebRTC UDP have all crossed GNH, and then reports a 10-second STEP ON IT UDP HEALTH window with TX/RX packet rate, inter-packet gaps and helper-frame sequence gaps/reordering for out-of-sync diagnosis.",
  },

  // Confirmed with the current helper.
  quake2: {
    legacyName: "Quake II / Yamagi",
    ...udp("Quake II", "27910", "tested"),
    dedicatedServerToggle: true,
    defaultDedicatedServerEnabled: false,
    inGameSupport: "tested",
    dedicatedSupport: "tested",
    inGamePorts: "27910",
    inGameLocalBasePort: 40000,
    inGameGameArguments: "",
    inGameGameArgumentsHint: "Confirmed in-game mode: HOST creates the server from Quake II; JOIN opens the console and runs connect 127.0.0.1:40000.",
    inGameNote: "Confirmed original Quake II handshake on UDP 27910.",
    dedicatedServerHint: "quake2.exe or a compatible dedicated Quake II server executable",
    dedicatedServerImages: ["q2ded.exe"],
    dedicatedServerRequiredOnHost: true,
    defaultGameArguments: "+connect {connect}",
    gameArgumentsHint: "Dedicated alpha: both game clients use +connect {connect}. HOST resolves to 127.0.0.1:27910; JOIN resolves to 127.0.0.1:40000.",
    defaultServerArguments: "+set dedicated 1 +set ip 127.0.0.1 +set port 27910 +map base1",
    dedicatedServerArgumentsHint: "Dedicated alpha preset. Change base1 to another installed map if required.",
    serverLaunchDelayMs: 2500,
    note: "Dedicated-server launch preset is configured but still needs a live two-PC confirmation.",
  },
  quake3: {
    ...udp("Quake III Arena", "27960", "tested"),
    dedicatedServerToggle: true,
    defaultDedicatedServerEnabled: false,
    inGameSupport: "tested",
    dedicatedSupport: "tested",
    inGamePorts: "27960",
    inGameLocalBasePort: 40000,
    inGameGameArguments: "",
    inGameGameArgumentsHint: "Confirmed in-game mode: HOST creates the server from Quake III Arena; JOIN opens the console and runs /connect 127.0.0.1:40000.",
    inGameNote: "Confirmed Quake III Arena direct-IP mode on UDP 27960.",
    dedicatedServerHint: "quake3.exe, quake3ded.exe or q3ded.exe",
    dedicatedServerImages: ["quake3ded.exe", "q3ded.exe", "ioq3ded.x86_64.exe", "ioq3ded.x86.exe"],
    dedicatedServerRequiredOnHost: true,
    defaultGameArguments: "+connect {connect}",
    gameArgumentsHint: "Dedicated alpha: both game clients use +connect {connect}. HOST resolves to 127.0.0.1:27960; JOIN resolves to 127.0.0.1:40000.",
    defaultServerArguments: "+set dedicated 1 +set net_ip 127.0.0.1 +set net_port 27960 +map q3dm1",
    dedicatedServerArgumentsHint: "Dedicated alpha preset. Change q3dm1 to another installed map if required.",
    serverLaunchDelayMs: 3000,
    note: "Dedicated-server launch preset is configured but still needs a live two-PC confirmation.",
  },
  ut99: udp("Unreal Tournament (1999)", "7777", "tested", "Confirmed with Unreal Tournament. Join through 127.0.0.1:40000; the helper maps it to host UDP 7777."),

  // UDP profiles ready for game-by-game testing.
  age_of_mythology: ageOfMythologyDirectPlay8("Age of Mythology"),
  age_of_mythology_titans: ageOfMythologyDirectPlay8("Age of Mythology: The Titans"),
  cnc_generals: cncGeneralsLan("Command & Conquer: Generals"),
  cnc_generals_zero_hour: cncGeneralsLan("Command & Conquer: Generals Zero Hour"),
  battlefield_1942: {
    ...udp(
      "Battlefield 1942",
      "14567",
      "tested",
      "Native two-PC capture confirms Battlefield 1942 gameplay on HOST UDP 14567 with an ephemeral JOIN source port. GNH uses the game's native +joinServer IP:port path, so JOIN connects straight to the helper and does not depend on the UDP 22000-22010 LAN browser sweep.",
    ),
    tunnelReady: true,
    localBasePort: 2300,
    dedicatedServerToggle: true,
    dedicatedServerRequiredOnHost: true,
    dedicatedSupport: "tested",
    inGameSupport: "tested",
    dedicatedServerHint: "BF1942_w32ded.exe or BFServerManager.exe",
    dedicatedServerImages: ["BF1942_w32ded.exe"],
    dedicatedServerArgumentsHint: "Usually leave arguments empty and configure the server with its normal Battlefield 1942 server settings/manager. GNH waits for UDP 14567 to bind before launching BF1942.exe.",
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "",
    defaultJoinGameArguments: "+restart 1 +joinServer {connect} +isInternet 0",
    connectAddress: "127.0.0.1:2300 — automatic Direct IP join",
    hostGameArgumentsHint: "HOST: GNH launches the selected dedicated server first, waits until UDP 14567 is actually listening, then launches BF1942.exe. The client is never started before the server is ready.",
    joinGameArgumentsHint: "JOIN: GNH launches BF1942.exe with +restart 1 +joinServer {connect} +isInternet 0. {connect} resolves to 127.0.0.1:2300, which the helper relays to HOST UDP 14567; the LAN server browser is bypassed.",
  },
  battlefield_vietnam: {
    ...udp(
      "Battlefield Vietnam",
      "15567",
      "tested",
      "Native two-PC capture confirms Battlefield Vietnam gameplay on HOST UDP 15567 with an ephemeral JOIN source port. GNH uses the game's native +joinServer IP:port path, so JOIN connects straight to the helper and does not depend on the UDP 22000-22010 LAN browser sweep.",
    ),
    tunnelReady: true,
    localBasePort: 2300,
    dedicatedServerToggle: true,
    dedicatedServerRequiredOnHost: true,
    dedicatedSupport: "tested",
    inGameSupport: "tested",
    dedicatedServerHint: "bfvietnam_w32ded.exe or BVServerManager.exe",
    dedicatedServerImages: ["bfvietnam_w32ded.exe"],
    dedicatedServerArgumentsHint: "Usually leave arguments empty and configure the server with its normal Battlefield Vietnam server settings/manager. GNH waits for UDP 15567 to bind before launching BfVietnam.exe.",
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "",
    defaultJoinGameArguments: "+restart 1 +joinServer {connect} +isInternet 0",
    connectAddress: "127.0.0.1:2300 — automatic Direct IP join",
    hostGameArgumentsHint: "HOST: GNH launches the selected dedicated server first, waits until UDP 15567 is actually listening, then launches BfVietnam.exe. The client is never started before the server is ready.",
    joinGameArgumentsHint: "JOIN: GNH launches BfVietnam.exe with +restart 1 +joinServer {connect} +isInternet 0. {connect} resolves to 127.0.0.1:2300, which the helper relays to HOST UDP 15567; the LAN server browser is bypassed.",
  },
  battlefield_2: {
    ...udp(
      "Battlefield 2",
      "16567,29900",
      "tested",
      "Native two-PC capture confirms Battlefield 2 HOST LAN beacons FE FD 02 across UDP 29900-29950, GameSpy status/query traffic on HOST UDP 29900 and gameplay on HOST UDP 16567. GNH reproduces the HOST beacon locally, then relays the real 29900 query and 16567 gameplay while leaving BFHub/GameSpy Internet servers native.",
    ),
    tunnelReady: true,
    localBasePort: 2300,
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "",
    defaultJoinGameArguments: "",
    connectAddress: "LAN / server browser, or Connect to IP: 127.0.0.1",
    hostGameArgumentsHint: "HOST: start the dedicated/listen server normally. When a dedicated server executable is selected, GNH waits until UDP 16567 and 29900 are actually bound before it launches BF2.exe.",
    joinGameArgumentsHint: "JOIN: launch Battlefield 2 normally and open Multiplayer > Local/LAN server browser. GNH reproduces the native HOST FE FD 02 LAN beacon locally across UDP 29900-29950; BF2 then queries the synthetic room server on UDP 29900 and uses UDP 16567 for gameplay. Manual fallback: Connect to IP 127.0.0.1 routes to the same active GNH room.",
  },
  gta_3_gtac: {
    ...mixed(
      "Grand Theft Auto III",
      "22000-22010",
      "GTA Connected profile. GNH carries TCP+UDP 22000-22010 so multiple GTA Connected servers can coexist in the same room. GTA III uses 22000 as its primary automatic connect port.",
    ),
    tunnelReady: true,
    localBasePort: 22000,
    dedicatedServerToggle: true,
    dedicatedServerRequiredOnHost: true,
    defaultDedicatedServerEnabled: true,
    dedicatedSupport: "tested",
    defaultServerArguments: '-config "server-gta3.xml"',
    dedicatedServerHint: "Choose GTA Connected Server.exe. Add server files installs missing XML files and resources.",
    dedicatedServerArgumentsHint: 'Use -config "server-gta3.xml" for this game.',
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "/connect 127.0.0.1:22000",
    defaultJoinGameArguments: "/connect 127.0.0.1:22000",
    connectAddress: "127.0.0.1:22000 — GTA III primary server",
    hostGameArgumentsHint: "HOST: select GTA Connected Launcher.exe and the GTA III Server.exe. GNH waits for both UDP and TCP 22000, then launches Launcher.exe /connect 127.0.0.1:22000. TCP+UDP 22000-22010 remain available through the room.",
    joinGameArgumentsHint: "JOIN: GNH launches GTA Connected Launcher.exe /connect 127.0.0.1:22000. Any additional GTA Connected server on 22001-22010 is also tunneled and can be selected manually by localhost port.",
  },
  gta_vice_city_gtac: {
    ...mixed(
      "Grand Theft Auto: Vice City",
      "22000-22010",
      "GTA Connected Vice City profile. GNH carries TCP+UDP 22000-22010; Vice City uses 22001 as its primary server and the Vice City Gang Wars server on 22002 is available through the same room.",
    ),
    tunnelReady: true,
    localBasePort: 22000,
    dedicatedServerToggle: true,
    dedicatedServerRequiredOnHost: true,
    defaultDedicatedServerEnabled: true,
    dedicatedSupport: "tested",
    defaultServerArguments: '-config "server-vc.xml"',
    dedicatedServerHint: "Choose GTA Connected Server.exe. Add server files installs missing XML files and resources.",
    dedicatedServerArgumentsHint: 'Use -config "server-vc.xml" for this game.',
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "/connect 127.0.0.1:22001",
    defaultJoinGameArguments: "/connect 127.0.0.1:22001",
    connectAddress: "127.0.0.1:22001 — Vice City primary server; Gang Wars: 127.0.0.1:22002",
    hostGameArgumentsHint: "HOST: GNH starts the selected Vice City GTA Connected Server.exe, waits for UDP+TCP 22001, then launches the shared Launcher.exe /connect 127.0.0.1:22001. Gang Wars on 22002 is tunneled too.",
    joinGameArgumentsHint: "JOIN: GNH launches GTA Connected Launcher.exe /connect 127.0.0.1:22001. For Vice City Gang Wars, connect to 127.0.0.1:22002; both TCP and UDP are carried through the same room.",
  },
  gta_san_andreas_gtac: {
    ...mixed(
      "Grand Theft Auto: San Andreas",
      "22000-22010",
      "GTA Connected San Andreas profile. GNH carries TCP+UDP 22000-22010 and uses 22003 as the primary automatic connect port for the San Andreas server.",
    ),
    tunnelReady: true,
    localBasePort: 22000,
    dedicatedServerToggle: true,
    dedicatedServerRequiredOnHost: true,
    defaultDedicatedServerEnabled: true,
    dedicatedSupport: "tested",
    defaultServerArguments: '-config "server-sa.xml"',
    dedicatedServerHint: "Choose GTA Connected Server.exe. Add server files installs missing XML files and resources.",
    dedicatedServerArgumentsHint: 'Use -config "server-sa.xml" for this game.',
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "/connect 127.0.0.1:22003",
    defaultJoinGameArguments: "/connect 127.0.0.1:22003",
    connectAddress: "127.0.0.1:22003 — San Andreas primary server",
    hostGameArgumentsHint: "HOST: GNH starts the selected San Andreas GTA Connected Server.exe, waits for UDP+TCP 22003, then launches the shared Launcher.exe /connect 127.0.0.1:22003. TCP+UDP 22000-22010 remain available through the room.",
    joinGameArgumentsHint: "JOIN: GNH launches GTA Connected Launcher.exe /connect 127.0.0.1:22003. Additional servers anywhere in 22000-22010 are already tunneled.",
  },
  gta_4_gtac: {
    ...mixed(
      "Grand Theft Auto IV: Complete Edition",
      "22000-22010",
      "GTA Connected GTA IV profile. GNH carries TCP+UDP 22000-22010. The primary GTA IV server uses 22004, with additional GTA IV servers on 22005 and 22006 available through the same room.",
    ),
    tunnelReady: true,
    localBasePort: 22000,
    dedicatedServerToggle: true,
    dedicatedServerRequiredOnHost: true,
    defaultDedicatedServerEnabled: true,
    dedicatedSupport: "tested",
    defaultServerArguments: '-config "server-iv.xml"',
    dedicatedServerHint: "Choose GTA Connected Server.exe. Add server files installs missing XML files and resources.",
    dedicatedServerArgumentsHint: 'Use -config "server-iv.xml" for this game.',
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "/connect 127.0.0.1:22004",
    defaultJoinGameArguments: "/connect 127.0.0.1:22004",
    connectAddress: "127.0.0.1:22004 — primary; additional GTA IV servers: 22005 / 22006",
    hostGameArgumentsHint: "HOST: GNH starts the selected GTA IV GTA Connected Server.exe, waits for UDP+TCP 22004, then launches the shared Launcher.exe /connect 127.0.0.1:22004. Additional servers on 22005/22006 are tunneled too.",
    joinGameArgumentsHint: "JOIN: GNH launches GTA Connected Launcher.exe /connect 127.0.0.1:22004. Additional GTA IV servers are reachable at 127.0.0.1:22005 and 127.0.0.1:22006; the full 22000-22010 range is carried through the room.",
  },

  codename_eagle: {
    ...udp(
      "Codename: Eagle",
      "210,212",
      "tested",
      "Codename: Eagle LAN relay alpha based on the native two-PC capture: HOST advertisements are UDP 212 -> broadcast 210, JOIN discovery requests are UDP 210 -> HOST 212, and gameplay then switches to UDP 212 <-> 212. UDP 211 is the legacy Internet/master-server path and is intentionally not relayed.",
    ),
    tunnelReady: true,
    connectAddress: "LAN browser",
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "",
    defaultJoinGameArguments: "",
    hostGameArgumentsHint: "HOST: launch normally, open Multiplayer/LAN and create the game. GNH isolates native UDP 210/212 from the physical LAN and relays the 212 -> 210 room advertisement.",
    joinGameArgumentsHint: "JOIN: launch normally and use the LAN browser. Do not use +connect; GNH replays the HOST UDP 212 -> 210 advertisement and preserves the native 210 -> 212 discovery request before gameplay changes to 212 <-> 212.",
  },
  flatout2: {
    ...udp(
      "FlatOut 2",
      "23756,23757",
      "tested",
      "H276 native-LAN relay based on the two-PC capture: HOST advertises the room as UDP 23757 -> broadcast 23757, then JOIN and HOST exchange selected/game traffic on fixed UDP 23756 <-> 23756. The helper replays the LAN advertisement and gives each relay peer a stable loopback identity while leaving FlatOut packet payloads unchanged. Native capture showed no FlatOut TCP or UDP 23758 traffic.",
    ),
    tunnelReady: true,
    connectAddress: "LAN browser — automatic",
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "",
    defaultJoinGameArguments: "",
    hostGameArgumentsHint: "HOST: launch normally, open Multiplayer/LAN and create the room. H276 captures native UDP 23757 room advertisements and relays UDP 23756 gameplay; no -host command-line preset is used.",
    joinGameArgumentsHint: "JOIN: launch normally and use the LAN browser. The remote HOST is presented as a helper-owned 127.0.0.2 peer; do not enter the physical HOST LAN address.",
  },
  myth3: {
    ...mixed(
      "Myth III: The Wolf Age",
      "3453",
      "H277 native-LAN relay based on the two-PC capture: LAN discovery is UDP to broadcast port 3453 from an ephemeral source port, then JOIN opens the real game stream to HOST TCP 3453. GNH replays the HOST UDP advertisement from a virtual 127.0.0.2 peer and exposes the TCP relay on 127.0.0.2:3453 so the game can follow its normal LAN-discovered address without touching the physical LAN.",
    ),
    tunnelReady: true,
    localBasePort: 40000,
    connectAddress: "LAN browser — automatic",
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "",
    defaultJoinGameArguments: "",
    hostGameArgumentsHint: "HOST: launch normally and create a LAN game. H277 captures the native UDP 3453 broadcast advertisement and relays TCP 3453 through GNH.",
    joinGameArgumentsHint: "JOIN: launch normally and use the LAN browser. The discovered HOST is presented as 127.0.0.2 and the subsequent TCP 3453 connection is handled by the helper; do not enter the physical HOST LAN address.",
  },
  wheel_of_time: {
    ...udp(
      "The Wheel of Time",
      "7777,7778,8777",
      "tested",
      "H285 Wheel of Time GOG browser relay. GNH locally injects the standard UE1 LAN-beacon reply from virtual HOST 127.0.0.2:8777 into WoT browser sockets; the game then performs its native status query on virtual 127.0.0.2:7778 and joins gameplay on 127.0.0.2:7777. Legacy REPORTQUERY routing remains for older builds. Packet payloads remain unchanged.",
    ),
    tunnelReady: true,
    connectAddress: "LAN browser — automatic",
    dedicatedServerToggle: true,
    defaultDedicatedServerEnabled: false,
    defaultServerArguments: "Arena_01.wot -server",
    dedicatedServerHint: "Select WoT.exe in the System folder.",
    dedicatedServerArgumentsHint: "Arena_01.wot -server starts a dedicated arena server.",
    serverLaunchDelayMs: 4000,
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "",
    defaultJoinGameArguments: "",
    hostGameArgumentsHint: "Leave blank and host in the game, or enable the dedicated server.",
    joinGameArgumentsHint: "Leave blank and select the session in the LAN browser.",
    note: "Select the session in the LAN browser.",
  },
  guns_gore_cannoli_2: {
    ...udp(
      "Guns, Gore & Cannoli 2",
      "47777,7777",
      "tested",
      "0.6.343 native-LAN profile for the BepInEx GGC2LanModule path. HOST periodically advertises the LAN room from an ephemeral UDP source to subnet broadcast UDP 47777; selected gameplay uses UDP 7777. GNH passively captures and relays the HOST advertisement. On JOIN, GNH uses BepInEx's own Mono.Cecil runtime to patch GGC2LanModule's ConnectViaIP(string) call and preserve the known Arial→AriZZ startup workaround, with an automatic .gnh-original backup. If an upstream DLL update replaces the module, GNH detects the clean build and safely reapplies both recognized patches. Only a GNH-launched JOIN process forces the selected room to virtual helper HOST 127.0.0.2:7777; HOST and manual/no-GNH launches keep the module's original discovered IP. No discovery timing step and no 64-bit Unity process hook are required.",
    ),
    tunnelReady: true,
    connectAddress: "LAN browser — automatic · virtual helper HOST 127.0.0.2:7777",
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "",
    defaultJoinGameArguments: "",
    hostGameArgumentsHint: "HOST: GGC2LanModule/BepInEx must already be installed. Launch ggc2.exe normally and choose HOST LAN SERVER. GNH listens passively for the periodic UDP 47777 LAN advertisement and relays UDP 7777 gameplay.",
    joinGameArgumentsHint: "JOIN: GGC2LanModule/BepInEx must already be installed. GNH safely patches the module with the launch-aware route shim and the known Arial→AriZZ startup workaround when that exact literal is present. Upstream DLL replacements are detected and re-patched automatically. GNH JOIN launches use virtual HOST 127.0.0.2:7777, while manual/no-GNH launches immediately keep the original discovered LAN IP. Choose FIND LAN SERVER normally; no relay-first timing step is required.",
  },
  swat4_stetchkov_syndicate: {
    ...udp(
      "SWAT 4: The Stetchkov Syndicate",
      "10480-10483",
      "tested",
      "0.6.313 capture-based LAN relay. Native discovery begins with a GameSpy FE FD 02 broadcast to UDP 10481, followed by directed UDP 10481/10482 queries and UDP 10480 gameplay. GNH relays the 10480-10483 family and presents helper replies as virtual non-loopback server 198.18.0.2 so the LAN browser never depends on the HOST's physical 192.168.x.x address. The expansion executable Swat4X.exe also covers original SWAT 4 maps available in TSS multiplayer/co-op.",
    ),
    tunnelReady: true,
    connectAddress: "LAN browser — automatic",
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "",
    defaultJoinGameArguments: "",
    hostGameArgumentsHint: "HOST: launch Swat4X.exe normally and create a LAN multiplayer/co-op server. 0.6.313 relays the GameSpy 10481 bootstrap, directed 10481/10482 query stages and UDP 10480 gameplay.",
    joinGameArgumentsHint: "JOIN: launch Swat4X.exe normally and use the LAN server browser. Look for LAN DISCOVERY BROADCAST RELAYED, LAN DISCOVERY REPLY RELAYED and ROOM DISCOVERY CONFIRMED; replies are presented as virtual server 198.18.0.2 on native SWAT ports.",
  },
  far_cry: {
    ...udp(
      "Far Cry",
      "5678,49001",
      "tested",
      "0.6.313 native-capture Far Cry profile. LAN discovery is CryNetwork multicast UDP 234.5.6.7:5678; the HOST answers from UDP 49001 and selected gameplay stays on UDP 49001. GNH redirects the JOIN multicast into helper UDP 40000, re-injects it on the HOST multicast group, and returns the HOST reply through helper UDP 40001 as virtual server 198.18.0.1:49001.",
    ),
    tunnelReady: true,
    connectAddress: "LAN browser — multicast 234.5.6.7:5678 + UDP 49001",
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "",
    defaultJoinGameArguments: "",
    hostGameArgumentsHint: "HOST: create a normal LAN multiplayer game. GNH receives the remote JOIN query through the relay and re-emits it locally to multicast 234.5.6.7:5678; CryNetwork replies from UDP 49001.",
    joinGameArgumentsHint: "JOIN: open the normal LAN browser. 0.6.313 captures multicast 234.5.6.7:5678 before it reaches the physical LAN, relays it to HOST, and declares ROOM DISCOVERY CONFIRMED only after the HOST UDP 49001 reply returns through the helper.",
  },
  far_cry_2: {
    ...udp(
      "Far Cry 2",
      "9002,9004",
      "tested",
      "0.6.313 native-LAN relay from the two-PC capture: UDP 9004 carries AG_LANMM browser/matchmaking broadcasts and UDP 9002 carries the selected gameplay session. Payload bytes are initially preserved unchanged, including the native session advertisement fields.",
    ),
    tunnelReady: true,
    connectAddress: "LAN browser — automatic",
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "",
    defaultJoinGameArguments: "",
    hostGameArgumentsHint: "HOST: create a LAN game normally. GNH captures native UDP 9004 LAN matchmaking broadcasts and routes UDP 9002 gameplay.",
    joinGameArgumentsHint: "JOIN: use the normal LAN browser. If a room is visible but join fails, capture-based AG_LANMM payload addressing will be the next thing to inspect.",
  },
  painkiller_black: {
    ...udp(
      "Painkiller Black Edition",
      "3455",
      "tested",
      "0.6.313 capture-based profile. Native traffic uses UDP 3455 with an ephemeral JOIN source. GNH preserves that source-port transition, injects relay traffic into the HOST game on its resolved physical LAN IPv4 (Painkiller may not listen on loopback), and presents HOST replies to JOIN as 127.0.0.2:3455 without changing payload bytes.",
    ),
    tunnelReady: true,
    connectAddress: "LAN browser — automatic · virtual HOST 127.0.0.2:3455",
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "",
    defaultJoinGameArguments: "",
    hostGameArgumentsHint: "HOST: host normally. Native capture proves UDP 3455 is the multiplayer game/query port used by this test.",
    joinGameArgumentsHint: "JOIN: use the normal LAN/server browser. GNH catches the UDP 3455 broadcast, returns the remote server as 127.0.0.2:3455, and preserves the native ephemeral source-port transition. Do not enter 198.18.0.1.",
  },
  sacred_gold: {
    ...mixed(
      "Sacred Gold",
      "2005-2006",
      "0.6.313 Sacred GameServer child-process discovery route built from the native two-PC capture, 0.6.307 owner telemetry, and the supplied GameServer.exe binary: HOST room advertisements are UDP ephemeral -> 255.255.255.255:2005, while selected gameplay is TCP ephemeral -> HOST 2006. GameServer.exe directly imports WS2_32 ordinal 19/send and ordinal 4/connect, does not import sendto, and its disassembly shows a connected SOCK_DGRAM broadcast path. HOST follows that child and patches only its ordinal-19/send IAT slot; original broadcasts remain first and UDP 2005 is never owned by GNH. TCP 2006 gameplay stays on the proven mixed relay.",
    ),
    tunnelReady: true,
    localBasePort: 40000,
    connectAddress: "LAN browser — automatic",
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "",
    defaultJoinGameArguments: "",
    hostGameArgumentsHint: "HOST: create a LAN multiplayer game normally. 0.6.313 follows GameServer.exe and patches only its WS2_32 ordinal-19/send IAT as soon as the child appears. Look for GAMESERVER CHILD DISCOVERED, GAMESERVER DISCOVERY MIRROR ARMED, GAMESERVER SEND MIRROR PATH HIT, then HOST LAN ADVERTISEMENT MIRRORED. TCP 2006 gameplay is unchanged.",
    joinGameArgumentsHint: "JOIN: launch Sacred.exe normally and use the LAN browser. Discovery is not declared remote-PASS until HOST LAN ADVERTISEMENT MIRRORED and HOST ADVERTISEMENT DELIVERED appear. 0.6.313 targets GameServer.exe's verified connected-UDP ordinal-19/send path.",
  },
  sacred_2_gold: {
    ...mixed(
      "Sacred 2 Gold",
      "7001,7011",
      "0.6.343 native two-PC capture profile. JOIN discovery is fixed UDP 7000 -> broadcast UDP 7001 with a 44-byte S2GS query; HOST replies UDP 7001 -> JOIN UDP 7000 and the selected session/game stream uses TCP 7011. GNH now generates the captured S2GS discovery query itself through the relay, delivers the byte-identical HOST reply from virtual 127.0.0.2:7001 to local UDP 7000, and forces any selected TCP 7011 endpoint through the helper listener at 127.0.0.2:7011. This removes dependence on Sacred 2's hidden broadcast API and prevents same-LAN TCP gameplay bypass.",
    ),
    tunnelReady: true,
    localBasePort: 40000,
    connectAddress: "LAN browser — automatic · virtual HOST 127.0.0.2 / TCP 7011",
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "",
    defaultJoinGameArguments: "",
    hostGameArgumentsHint: "HOST: launch sacred2.exe normally and create a LAN multiplayer game. Native capture shows the HOST replies on UDP 7001 and accepts the selected session on TCP 7011.",
    joinGameArgumentsHint: "JOIN: launch sacred2.exe normally and use the LAN browser. GNH sends the native 44-byte S2GS UDP 7000->7001 query through the relay on your behalf, injects the HOST reply from virtual 127.0.0.2:7001 to local UDP 7000, and redirects the selected TCP 7011 stream to 127.0.0.2:7011 so same-LAN tests cannot bypass the helper.",
  },
  call_of_duty: {
    ...udp("Call of Duty", "28960"),
    dedicatedServerToggle: true,
    defaultDedicatedServerEnabled: false,
    inGameSupport: "tested",
    dedicatedSupport: "tested",
    inGamePorts: "28960",
    inGameLocalBasePort: 40000,
    inGameGameArguments: "+set r_ignorehwgamma 1 +set vid_restart",
    inGameGameArgumentsHint: "In-game host alpha. Server-browser discovery is not tunnelled; use the game's own LAN/direct-IP flow for local testing.",
    dedicatedServerHint: "CoDMP.exe (the same executable can be launched once as the dedicated server and again as the game client)",
    defaultGameArguments: "+set net_port 28961 +connect {connect} +set r_ignorehwgamma 1 +set vid_restart",
    gameArgumentsHint: "Dedicated mode: this field stays fully user-editable. GNH adds the required +set net_port 28961 and +connect {connect} only to the actual launch command when they are missing, and mirrors server fs_game when needed; your saved custom arguments are not rewritten.",
    defaultServerArguments: "+set dedicated 1 +set net_ip 127.0.0.1 +set net_port 28960 +exec server.cfg",
    dedicatedServerArgumentsHint: "Keep your mod/config arguments if needed. Helper adds +set net_ip 127.0.0.1 and +set net_port 28960 when they are missing.",
    serverLaunchDelayMs: 6000,
    note: "Confirmed Call of Duty dedicated profile. Gameplay server is UDP 28960; helper mirrors the server fs_game into the client, ensures a map/rotation is started, and bypasses LAN/server-browser discovery with +connect {connect}.",
  },
  call_of_duty2: {
    ...udp("Call of Duty 2", "28960"),
    support: "tested",
    dedicatedServerHint: "Select CoD2MP_s.exe itself. The same EXE is launched twice: first as dedicated server, then as the game client with different arguments.",
    defaultGameArguments: "+set net_port 28961 +connect {connect}",
    gameArgumentsHint: "This field stays fully user-editable. GNH adds the required +set net_port 28961 and +connect {connect} only to the actual launch command when they are missing, and mirrors server fs_game when needed; the saved text is left exactly as you entered it.",
    defaultServerArguments: "+set dedicated 1 +set net_ip 127.0.0.1 +set net_port 28960 +exec server.cfg",
    dedicatedServerArgumentsHint: "The local server must listen on 127.0.0.1 or 0.0.0.0. Remove any net_ip 192.168.x.x line from server.cfg.",
    serverLaunchDelayMs: 2500,
    note: "Confirmed CoD2 dedicated-server profile. Server UDP 28960, game-client local UDP 28961; {connect} resolves to HOST 127.0.0.1:28960 and JOIN 127.0.0.1:40000.",
  },
  descent3: udp("Descent 3", "2092"),
  empire_earth_aoc: {
    ...mixed(
      "Empire Earth - The Art of Conquest",
      "33334-33336",
      "Empire Earth: The Art of Conquest uses the confirmed relay split: UDP 33334 plus TCP 33335-33336.",
    ),
    support: "tested",
    localBasePort: 33334,
  },
  hexen2: {
    ...udp("Hexen II", "26901"),
    support: "tested",
    dedicatedServerToggle: true,
    inGamePorts: "26900",
    inGameLocalBasePort: 26900,
    inGameGameArguments: "",
    inGameGameArgumentsHint: "In-game mode: leave arguments empty. HOST creates the multiplayer server from the Hexen II menus; JOIN opens multiplayer and connects to 127.0.0.1 inside the game.",
    inGameNote: "In-game host mode uses UDP 26900. The helper does not inject -listen, +map or +connect; hosting and joining are done from the game menus.",
    dedicatedServerHint: "h2ded.exe / h2deded.exe",
    dedicatedServerImages: ["h2ded.exe", "h2deded.exe"],
    defaultGameArguments: "+connect {connect}",
    gameArgumentsHint: "Dedicated mode: both clients may use +connect {connect}. HOST resolves to 127.0.0.1:26901; JOIN resolves to 127.0.0.1:40000.",
    defaultServerArguments: "-dedicated 4 -ip 127.0.0.1 -port 26901 +coop 1 +map demo1",
    dedicatedServerArgumentsHint: "Use h2ded.exe with -dedicated 4 -ip 127.0.0.1 -port 26901 +coop 1 +map demo1.",
    serverLaunchDelayMs: 5000,
    note: "Confirmed dedicated mode on UDP 26901. Remote clients keep isolated callback channels and unique 127.0.0.x identities on HOST.",
  },
  hexen2_portals: {
    ...udp("Hexen II: Portal of Praevus", "26901"),
    dedicatedServerImages: ["h2ded.exe", "h2deded.exe"],
    support: "tested",
    dedicatedServerToggle: true,
    inGamePorts: "26900",
    inGameLocalBasePort: 26900,
    inGameGameArguments: "-portals",
    inGameGameArgumentsHint: "In-game mode: use only -portals. HOST creates the multiplayer server from the Portal menus; JOIN connects to 127.0.0.1 inside the game.",
    inGameNote: "In-game Portal mode uses UDP 26900. The helper injects only -portals; hosting and joining are done from the game menus.",
    dedicatedServerHint: "h2ded.exe / h2deded.exe",
    defaultGameArguments: "-portals +connect {connect}",
    gameArgumentsHint: "Dedicated mode: use -portals +connect {connect}. HOST resolves to 127.0.0.1:26901; JOIN resolves to 127.0.0.1:40000.",
    defaultServerArguments: "-portals -dedicated 4 -ip 127.0.0.1 -port 26901 +coop 1 +map tibet1",
    dedicatedServerArgumentsHint: "Use the same h2ded.exe with -portals -dedicated 4 -ip 127.0.0.1 -port 26901 +coop 1 +map tibet1.",
    serverLaunchDelayMs: 5000,
    note: "Confirmed Portal dedicated mode on UDP 26901 with per-session callback routing and unique HOST loopback identities.",
  },
  jedi_academy: {
    ...udp(
      "Star Wars Jedi Knight: Jedi Academy",
      "29070",
      "tested",
      "Confirmed through the helper on UDP 29070. JOIN launches directly at the helper localhost mapping so a same-LAN server cannot bypass the relay.",
    ),
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "",
    defaultJoinGameArguments: "+connect {connect}",
    hostGameArgumentsHint: "HOST: no connect argument is added; create/start the multiplayer server normally on UDP 29070.",
    joinGameArgumentsHint: "JOIN: helper launches jamp.exe with +connect {connect}; {connect} resolves to 127.0.0.1:40000 and forces traffic through the helper instead of the physical LAN.",
  },
  kingpin: udp(
    "Kingpin: Life of Crime",
    "31510",
    "tested",
    "Confirmed Kingpin profile. JOIN connects through 127.0.0.1:40000 and the helper forwards the session to HOST UDP 31510.",
  ),
  midtown_madness: directPlay("Midtown Madness"),
  midtown_madness2: directPlay("Midtown Madness 2"),
  mohaa: udp("Medal of Honor: Allied Assault / OpenMoHAA", "12203"),
  // Need for Speed series. The selector keeps these in release order through Shift
  // while the visible labels stay on the games' official titles.
  nfs2: {
    ...tcp("Need for Speed II", "1030"),
    note: "NFS2SE/NFSIISEN TCP multiplayer uses fixed TCP 1030. JOIN enters 127.0.0.1 in the game; the helper listens locally on TCP 1030 and relays the stream to HOST TCP 1030.",
  },
  nfs3: {
    ...tcp("Need for Speed III: Hot Pursuit", "9803"),
    note: "NFS3 Modern Patch v1.6.1 uses TCP 9803 by default. Use the same port on every player. Original/legacy compatibility uses TCP 1030; if you deliberately select legacy 1030 in NFS3, change this helper profile port to 1030 for that test.",
  },
  nfs_high_stakes: {
    ...tcp("Need for Speed: High Stakes", "1030"),
    note: "Need for Speed: High Stakes direct-IP/network play uses TCP 1030. JOIN uses 127.0.0.1 so the connection terminates on the helper TCP listener instead of bypassing the relay over LAN.",
  },
  nfs_porsche: {
    ...mixed(
      "Need for Speed: Porsche Unleashed",
      "9442",
      "GNH 0.6.364 fixed-port Peer to Peer - IP profile. Select PEER TO PEER - IP, not LAN GAMES (LAN uses IPX). HOST creates the race; JOIN enters 127.0.0.1. The helper listens locally on TCP and UDP 9442.",
    ),
    // NFS Porsche connects to the fixed game port itself. Unlike ordinary
    // Direct IP profiles it cannot be pointed at the generic UDP 40000
    // listener, so TCP and UDP must both be exposed on localhost:9442.
    localBasePort: 9442,
  },
  nfs_rivals: {
    ...mixed(
      "Need for Speed: Rivals",
      "42127,14219,17502-17503",
      "Use matching TurboRivals versions on both PCs. Start GNH and TurboRivals without administrator rights. HOST runs TurboRivals normally (or optionally via the dedicated-server controls). JOIN points TurboRivals at 127.0.0.1 so gosredirector/backend traffic enters the helper. GNH carries TurboRivals TCP 42127/14219/17502 and UDP 17502-17503, then routes NFS14.exe gameplay UDP 3659 through a Rivals-only virtual player mesh without taking ownership of the game's native UDP 3659 socket. HOST stays 127.0.0.1:3659; remote players use stable 127.0.0.2-127.0.0.7 identities and deterministic helper endpoints for up to six players. EA App must remain running and signed in.",
    ),
    support: "tested",
    dedicatedServerHint: "TurboRivals.exe",
    dedicatedServerToggle: true,
    defaultDedicatedServerEnabled: false,
    defaultServerArguments: "--run-server --entitlements online",
    dedicatedServerArgumentsHint: "Use the same TurboRivals installation as the launcher. Run both as a standard user. Keep EA App/game ownership checks unchanged; GNH only transports the replacement backend connection.",
    connectAddress: "TurboRivals JOIN host/address: 127.0.0.1",
    hostsAliases: ["gosredirector.ea.com"],
  },
  nfs_hp2: {
    ...tcp("Need for Speed: Hot Pursuit 2", "8511"),
    support: "tested",
    note: "Confirmed helper route: JOIN keeps TCP 8511 on the localhost relay path while the normal session browser remains available.",
  },
  nfs_underground: {
    ...mixed(
      "Need for Speed: Underground",
      "3658,10800,10900,10901,10980",
      "h167 NFSU: close nfsuclient.exe on JOIN. The helper now relays the real HOST TCP 10900 Redirector instead of inventing a fixed SESS/MASK, rewrites only its returned ADDR to localhost, and then carries the server-generated session through TCP 10901 plus UDP 10800/3658. Keep ps2nfs04.ea.com mapped to 127.0.0.1 on both PCs.",
    ),
    support: "tested",
    dedicatedServerHint: "nfsuserver.1.0.1.exe",
    dedicatedServerRequiredOnHost: true,
    hostsAliases: ["ps2nfs04.ea.com"],
    localBasePort: 3658,
  },
  nfs_underground2: {
    ...udp(
      "Need for Speed: Underground 2",
      "3658",
      "tested",
      "Confirmed after h161: lobby and race gameplay work, and UDP 3658 is observed through the helper relay. The title-specific process-wide route guard remains armed to prevent same-LAN bypass.",
    ),
  },
  nfs_most_wanted: {
    ...mixed(
      "Need for Speed: Most Wanted",
      "9900,9999,3658",
      "NFS Most Wanted helper profile: TCP 9900, UDP 9999 LAN discovery and UDP 3658 gameplay cross the helper. JOIN exposes TCP 9900 on 127.0.0.1, discovery proxy 127.0.0.1:9998 and gameplay proxy 127.0.0.1:3657. Targeted Winsock hooks cover SPEED.EXE and relevant DLL/ASI modules next to the game; server.cfg is not rewritten.",
    ),
    localBasePort: 9998,
    connectAddress: "Use the normal Most Wanted LAN server entry; UDP 9999 discovery, TCP 9900 and UDP 3658 gameplay are redirected through the JOIN helper automatically",
  },
  nfs_prostreet: {
    ...mixed(
      "Need for Speed: ProStreet",
      "10104,10105",
      "ProStreet Patch 1.1 LAN profile. Live tracing confirmed UDP 10104 as the primary LAN path and UDP 10105 as a second ProStreet channel. HOST should run Online\\Launcher.exe. On JOIN, non-loopback :10104 is forced through the fixed helper listener 127.0.0.1:10104; the relay also carries exact UDP 10105, and helper replies are presented as the original LAN server peer.",
    ),
    localBasePort: 10104,
    dedicatedServerHint: "Online\\Launcher.exe (ProStreet Patch 1.1 LAN Server)",
    dedicatedServerRequiredOnHost: true,
    connectAddress: "Use the normal ProStreet LAN server entry; TCP/UDP 10104 is redirected through the JOIN helper automatically and UDP 10105 is carried by the relay",
  },
  nfs_shift: {
    ...mixed(
      "Need for Speed: Shift",
      "18201,18206,3658,1042",
      "Alpha Shift profile using the documented fixed PC multiplayer endpoints: TCP 18201/18206 and UDP 18206/3658/1042. The large outgoing 55000-56000 range is intentionally not pre-bound; start with these stable endpoints and use the helper log to identify any additional per-session ports needed by LAN mode.",
    ),
    support: "tested",
    localBasePort: 40000,
    connectAddress: "Use the normal Shift LAN session entry; JOIN UDP 1042/3658/18206 is redirected through private localhost proxies 40000-40002 while native game ports remain free",
    forceElevatedGameLaunch: true,
  },
  quake: {
    ...udp(
      "Quake",
      "26000",
      "tested",
      "One Quake profile with a protocol selector. NetQuake uses UDP 26000 plus the classic dynamic callback bridge; QuakeWorld / ezQuake uses UDP 27500 without the NetQuake callback rewrite.",
    ),
    quakeModeSelectable: true,
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "",
    defaultJoinGameArguments: "",
    dedicatedServerHint: "NetQuake: a compatible dedicated engine; QuakeWorld: mvdsv.exe, qwsv.exe or another QW server",
  },
  rtcw: { ...udp("Wolfenstein - Return to Castle", "27960"), legacyName: "Wolfenstein - Return to Castle / ioRTCW" },
  rune: {
    ...udp(
      "Rune ( Classic )",
      "7777",
      "tested",
      "Confirmed on UDP 7777. JOIN launches directly at the helper localhost mapping so no manual IP entry is required.",
    ),
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "",
    defaultJoinGameArguments: "{connect}",
    hostGameArgumentsHint: "HOST: no connect argument is added; create/start the Rune server normally.",
    joinGameArgumentsHint: "JOIN: helper launches Rune with {connect}; this resolves to 127.0.0.1:40000 for the standard UDP mapping and connects automatically.",
  },
  serious_sam_fe: {
    ...mixed(
      "Serious Sam Classic: The First Encounter",
      "25600-25603",
      "Serious Engine 1 uses both TCP and UDP for multiplayer. JOIN exposes TCP and UDP 25600-25603 on localhost at their original ports; use direct connect, not Search LAN Games.",
    ),
    localBasePort: 25600,
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "",
    defaultJoinGameArguments: "+connect 127.0.0.1 +port {connect_port}",
    hostGameArgumentsHint: "HOST: no connect argument is added; create/start the multiplayer server normally in Serious Sam.",
    joinGameArgumentsHint: "JOIN: helper launches SeriousSam.exe with +connect 127.0.0.1 +port {connect_port}. Serious Sam opens its Join menu with the localhost server preselected so you can choose a player profile before joining. Do not use Search LAN Games; {connect_port} resolves to localhost TCP/UDP 25600.",
  },
  serious_sam_se: {
    ...mixed(
      "Serious Sam Classic: The Second Encounter",
      "25600-25616",
      "Serious Engine 1 uses both TCP and UDP for multiplayer. JOIN exposes TCP and UDP 25600-25616 on localhost at their original ports; use the preselected direct Join menu instead of Search LAN Games.",
    ),
    localBasePort: 25600,
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "",
    defaultJoinGameArguments: "+connect 127.0.0.1 +port {connect_port}",
    hostGameArgumentsHint: "HOST: no connect argument is added; create/start the multiplayer server normally in Serious Sam.",
    joinGameArgumentsHint: "JOIN: helper launches SeriousSam.exe with +connect 127.0.0.1 +port {connect_port}. Serious Sam opens its Join menu with the localhost server preselected so you can choose a player profile before joining. Do not use Search LAN Games; {connect_port} resolves to localhost TCP/UDP 25600.",
  },
  soldier_of_fortune: {
    ...udp(
      "Soldier of Fortune",
      "28910-28911",
      "tested",
      "Direct-IP UDP profile using Soldier of Fortune's native host port 28910 and GameSpy/query port 28911. JOIN launches straight at the helper localhost mapping so the LAN browser is not required.",
    ),
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "",
    defaultJoinGameArguments: "+connect {connect}",
    hostGameArgumentsHint: "HOST: no connect argument is added; create/start the multiplayer server normally. The helper relays UDP 28910-28911.",
    joinGameArgumentsHint: "JOIN: helper launches SoF.exe with +connect {connect}; {connect} resolves to 127.0.0.1:40000, which maps to the HOST's UDP 28910. The game's local client socket may use a different source port such as 28901; that is expected.",
  },
  starcraft: {
    ...udp(
      "StarCraft / Brood War",
      "6112",
      "tested",
      "One profile covers both the original StarCraft and Brood War because both launch through StarCraft.exe and use the same Storm UDP 6112 path. JOIN stays forced through helper 127.0.0.1:40000. Hotfix124 also preserves the HOST-side peer identity: HOST StarCraft binds its own UDP 6112 socket to 127.0.0.1 while every relayed JOIN is injected from a stable 127.0.0.X:6112 helper peer instead of a random source port.",
    ),
  },
  tribes: {
    legacyName: "Starsiege: Tribes 1 / playt1",
    ...udp(
      "Starsiege: Tribes 1",
      "28001",
      "tested",
      "Confirmed native direct-connect path on UDP 28001. The LAN/server browser is not required: on JOIN open the Tribes console with ~ and run connect(\"127.0.0.1:28001\");. For an ordinary same-LAN test, replace 127.0.0.1 with the HOST LAN IP.",
    ),
    localBasePort: 28001,
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "",
    defaultJoinGameArguments: 'connect("127.0.0.1:28001");',
    hostGameArgumentsHint: "HOST: launch Tribes normally and create the server. The tested server/game port is UDP 28001.",
    joinGameArgumentsHint: 'JOIN: Game launch arguments default to connect("127.0.0.1:28001"); so the helper launches Tribes straight at the tunneled HOST. The command is passed as one literal game argument so the quoted IP:port is preserved.',
  },
  tribes2: {
    legacyName: "Starsiege: Tribes 2 / playt2",
    ...udp(
      "Starsiege: Tribes 2",
      "28000",
      "tested",
      "PlayT2 / TribesNEXT uses UDP 28000 as the default game-server port. JOIN can bypass server-list/LAN discovery from the console with JoinGame(\"127.0.0.1:28000\");; the helper exposes the HOST through the same fixed localhost port.",
    ),
    localBasePort: 28000,
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "",
    defaultJoinGameArguments: "-nologin -connect {connect}",
    hostGameArgumentsHint: "HOST: launch Tribes 2 normally and host on UDP 28000 (the default $Host::Port).",
    joinGameArgumentsHint: "JOIN: Game launch arguments default to -nologin -connect {connect}; {connect} resolves to 127.0.0.1:28000, so PlayT2 / TribesNEXT connects straight to the tunneled HOST without using the server browser.",
  },
  unreal: {
    ...udp(
      "Unreal",
      "7777",
      "tested",
      "Unreal Gold uses the same IPDrv UDP 7777 gameplay path as the working UT2004 bridge. On JOIN, selecting a same-LAN server is forced through 127.0.0.1:40000 -> helper relay -> HOST UDP 7777, and helper replies are presented back to IPDrv as the original LAN server :7777 peer.",
    ),
  },
  ut2004: {
    ...udp(
      "Unreal Tournament 2004",
      "7777",
      "tested",
      "UT2004 LAN browser can discover a same-LAN server directly, but JOIN-side route hooks force the selected server's UDP 7777 gameplay endpoint through the helper. Any non-loopback :7777 destination is redirected to 127.0.0.1:40000, which maps through the relay to HOST UDP 7777. LAN discovery itself is left native for now.",
    ),
  },
  warcraft2_bne: ipxWrapper("Warcraft II: Battle.net Edition", "war2bne", 54912),
  wolf_et: {
    legacyName: "Wolfenstein: Enemy Territory / ET Legacy",
    ...udp("Wolfenstein: Enemy Territory", "27960"),
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "",
    defaultJoinGameArguments: "+connect {connect}",
    hostGameArgumentsHint: "HOST: launch normally and start the server on UDP 27960.",
    joinGameArgumentsHint: "JOIN: helper launches the game with +connect {connect}; {connect} resolves to 127.0.0.1:40000 and forces the connection through the helper relay.",
  },

  // Additional requested direct-IP/LithTech/Quake-engine games.
  aliens_vs_predator2: {
    ...udp("Aliens versus Predator 2", "27888-27900"),
    localBasePort: 27888,
    dedicatedServerHint: "AVP2Serv.exe or the server executable supplied by your installation",
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "",
    defaultJoinGameArguments: "",
    hostGameArgumentsHint: "HOST: launch normally, choose Multiplayer LAN and host the game. UDP 27888-27900 is carried through the helper relay.",
    joinGameArgumentsHint: "JOIN: use Search LAN in the game. No IP address is entered manually; the helper captures the LithTech LAN discovery traffic and relays it to HOST.",
    note: "Aliens versus Predator 2 LithTech LAN profile. The game only exposes a LAN server browser in this setup, so JOIN captures UDP 27888-27900 on the native LAN ports and carries discovery plus session traffic through the helper relay.",
  },
  deus_ex: {
    ...mixed(
      "Deus Ex",
      "7790-7792",
      "Unreal-engine multiplayer alpha. The game normally starts at port 7790 and can use adjacent session/query ports.",
    ),
    localBasePort: 7790,
  },
  half_life: {
    legacyName: "Half-Life / Xash3D",
    ...udp("Half-Life", "27015"),
    support: "tested",
    dedicatedServerHint: "hlds.exe (optional)",
    dedicatedServerArgumentsHint: "Example: -game valve -console -port 27015 +map crossfire",
    note: "JOIN connects to 127.0.0.1:40000. GNH forwards the connection to the host on UDP 27015.",
  },
  half_life_blue_shift: {
    legacyName: "Half-Life: Blue Shift / Xash3D",
    ...udp("Half-Life: Blue Shift", "27015"),
    defaultGameArguments: "-game bshift -console",
    gameArgumentsHint: "Stock Blue Shift is single-player. This profile is for a Blue Shift co-op/multiplayer mod that uses the bshift game directory and GoldSrc UDP 27015.",
    dedicatedServerHint: "hlds.exe or the server launcher supplied by the Blue Shift co-op mod",
    dedicatedServerArgumentsHint: "Typical base: -game bshift -console -port 27015; add the map/config required by your co-op mod.",
    note: "Launcher/tunnel profile for Blue Shift multiplayer conversions. The unmodified Blue Shift campaign itself does not provide native multiplayer.",
  },
  half_life_opposing_force: {
    legacyName: "Half-Life: Opposing Force / Xash3D",
    ...udp("Half-Life: Opposing Force", "27015"),
    defaultGameArguments: "-game gearbox -console",
    gameArgumentsHint: "Opposing Force uses the gearbox game directory. Add +connect {connect} when using a dedicated server and automatic connection.",
    dedicatedServerHint: "hlds.exe (optional)",
    dedicatedServerArgumentsHint: "Example: -game gearbox -console -port 27015 +map op4_bootcamp",
    note: "GoldSrc Opposing Force multiplayer alpha on UDP 27015.",
  },
  medal_of_honor_spearhead: {
    ...udp("Medal of Honor: Allied Assault — Spearhead / OpenMoHAA", "12203"),
    dedicatedServerHint: "spearhead dedicated server executable (optional)",
  },
  medal_of_honor_breakthrough: {
    ...udp("Medal of Honor: Allied Assault — Breakthrough / OpenMoHAA", "12203"),
    dedicatedServerHint: "breakthrough dedicated server executable (optional)",
  },
  nolf: {
    ...udp("No One Lives Forever", "27888"),
    localBasePort: 27888,
    dedicatedServerHint: "NOLF dedicated server executable (optional)",
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "+UseJoystick 0 +MouseLook 1",
    defaultJoinGameArguments: "+UseJoystick 0 +MouseLook 1",
    hostGameArgumentsHint: "HOST preset is visible in the field: +UseJoystick 0 +MouseLook 1. Create the multiplayer server from the game on UDP 27888.",
    joinGameArgumentsHint: "JOIN preset is visible in the field: +UseJoystick 0 +MouseLook 1. Open the normal NOLF LAN server browser and select the server returned through the helper. Do not use +connect; NOLF 1.003 disables that console command.",
    note: "Confirmed UDP 27888 relay profile. JOIN keeps the selected server on the helper-owned route and peer identity after discovery.",
  },
  nolf2: {
    ...udp("No One Lives Forever 2", "26888"),
    localBasePort: 26888,
    dedicatedServerHint: "NOLF2 dedicated server executable (optional)",
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "-GOMULTIHOST",
    defaultJoinGameArguments: "-GOMULTIJOIN",
    hostGameArgumentsHint: "HOST preset is visible in the field: -GOMULTIHOST. The tested Modernizer listen server opens UDP 26888.",
    joinGameArgumentsHint: "JOIN preset is visible in the field: -GOMULTIJOIN. Open the normal NOLF2 LAN browser and select the room there; helper captures and relays UDP 26888 automatically.",
    note: "Confirmed after h161: NOLF2 joins through the normal LAN browser, UDP 26888 crosses the helper relay, and remote gameplay/movement works.",
  },
  soldier_of_fortune2: {
    ...udp(
      "Soldier of Fortune II: Double Helix",
      "20100",
      "tested",
      "Quake 3-engine direct-IP profile using UDP 20100 by default. JOIN launches straight at the helper localhost mapping so the LAN browser is not required.",
    ),
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "",
    defaultJoinGameArguments: "+connect {connect}",
    hostGameArgumentsHint: "HOST: no connect argument is added; create/start the multiplayer server normally on UDP 20100.",
    joinGameArgumentsHint: "JOIN: helper launches SoF2MP.exe with +connect {connect}; {connect} resolves to 127.0.0.1:40000 and forces the connection through the helper instead of the LAN browser.",
    dedicatedServerHint: "SoF2MP.exe / dedicated server executable",
    dedicatedServerArgumentsHint: "Example: +set dedicated 2 +set net_ip 127.0.0.1 +set net_port 20100 +exec server.cfg",
  },

  // Legacy catalog: fixed TCP titles plus profiles corrected to the DirectPlay 4 bridge.
  age_of_empires: directPlay("Age of Empires"),
  age_of_empires2: directPlay("Age of Empires II: The Age of Kings"),
  revolt: {
    ...ipxWrapper("Re-Volt", "revolt", 55277),
    prominentNotice: "Use the Retail edition with IPXWrapper installed on both PCs. In Multiplayer select IPX Connection, then Start Game on HOST or Join Game on JOIN.",
  },
  ignition: ipxWrapper("Ignition", "ignition", 54922),
  postal: ipxWrapper("POSTAL: Classic and Uncut", "postal", 55263),
  aliens_vs_predator_1999: ipxWrapper("Aliens versus Predator (1999)", "avp", 55215),
  atomic_bomberman: ipxWrapper("Atomic Bomberman", "atomic", 54792),
  red_alert2: ipxWrapper("Command & Conquer: Red Alert 2", "ra2", 54913),
  red_alert2_yuri: ipxWrapper("Command & Conquer: Red Alert 2 — Yuri's Revenge", "yuri", 54914),
  dark_colony: {
    ...ipxWrapper("Dark Colony", "darkcolony", 55209),
    usesIso: true,
    prominentNotice: "Game CD required: select the ISO below. GNH mounts it automatically before launch.",
  },
  delta_force: ipxWrapper("Delta Force", "deltaforce", 55254),
  delta_force2: ipxWrapper("Delta Force 2", "deltaforce2", 55214),
  diablo1: ipxWrapper("Diablo", "diablo1", 54910),
  dune2000: ipxWrapper("Dune 2000", "dune2000", 55204),
  dungeon_keeper: ipxWrapper("Dungeon Keeper", "dungeonkeeper", 55231),
  dungeon_keeper_deeper_dungeons: ipxWrapper("Dungeon Keeper: Deeper Dungeons", "dungeonkeeper_dd", 55249),
  f1_97: ipxWrapper("Formula 1 97: Championship Edition", "f197", 55238),
  gta2: ipxWrapper("Grand Theft Auto 2", "gta2", 55228),
  moto_racer: ipxWrapper("Moto Racer", "motoracer1", 55255),
  moto_racer2: ipxWrapper("Moto Racer 2", "motoracer2", 55220),
  sega_touring_car: ipxWrapper("SEGA Touring Car Championship", "segatouringcar", 55252),
  lords_of_magic_se: ipxWrapper("Lords of Magic SE", "lords_magic_se", 55259),
  star_wars_episode_i_racer: ipxWrapper("STAR WARS Episode I: Racer", "star_wars_racer", 55260),
  worms_2_plus: ipxWrapper("Worms 2 Plus", "worms2_plus", 55261),
  fifa_98: ipxWrapper("FIFA: Road to World Cup 98", "fifa98", 55246),
  daytona_usa_deluxe: {
    ...ipxWrapper("Daytona USA Deluxe Edition", "daytonausa", 55250),
    usesIso: true,
    isoRequired: true,
    dxwndProfile: 0,
    prominentNotice: "Select DAYTONA USA Deluxe.exe and the game ISO. Keep DxWnd.exe in the game folder or a DxWnd subfolder; GNH prepares and starts it automatically.",
  },
  hyperblade: {
    ...ipxWrapper("HyperBlade", "hyperblade", 54921),
    usesIso: true,
    isoRequired: true,
    dxwndProfile: 0,
    prominentNotice: "Select the game executable and ISO. Keep DxWnd.exe in the game folder or a DxWnd subfolder; GNH prepares and starts it automatically.",
  },
  test_drive5: ipxWrapper("Test Drive 5", "testdrive5", 55236),
  heroes3_ipx: ipxWrapper("Heroes of Might and Magic III Complete", "heroes3", 55266),
  stronghold_crusader_ipx: ipxWrapper("Stronghold Crusader HD", "stronghold_crusader_hd", 55269),
  stronghold_crusader_extreme_ipx: ipxWrapper("Stronghold Crusader Extreme HD", "stronghold_crusader_extreme_hd", 55270),
  settlers3_ipx: ipxWrapper("The Settlers III: Ultimate Collection", "settlers3", 55271),
  total_annihilation_ipx: ipxWrapper("Total Annihilation", "total_annihilation", 55272),
  dungeon_keeper2_ipx: ipxWrapper("Dungeon Keeper 2", "dk2", 55212),
  hexen2_ipx: ipxWrapper("Hexen 2", "hexen2", 55257),
  hexen2_portals_ipx: ipxWrapper("Hexen 2 - Portal of Praevus", "hexen2_praevus", 55258),
  interstate76_ipx: ipxWrapper("Interstate '76", "i76", 55248),
  mageslayer: {
    ...ipxWrapper("MageSlayer", "mageslayer", 55229),
    dxwndProfile: 0,
    prominentNotice: "Select MAGESLAY.EXE. Keep DxWnd.exe in the game folder or a DxWnd subfolder; GNH starts the game through DxWnd.",
  },
  monster_truck_madness: ipxWrapper("Monster Truck Madness", "mtm", 55233),
  monster_truck_madness2: ipxWrapper("Monster Truck Madness 2", "mtm2", 55234),
  motocross_madness_ipx: ipxWrapper("Motocross Madness", "motocross", 55239),
  motocross_madness2_ipx: ipxWrapper("Motocross Madness 2", "motocross2", 55240),
  midtown_madness_ipx: ipxWrapper("Midtown Madness", "midtown", 55241),
  midtown_madness2_ipx: ipxWrapper("Midtown Madness 2", "midtown2", 55242),
  nfs2_ipx: ipxWrapper("Need for Speed 2: SE", "nfs2se", 55243),
  nfs3_ipx: ipxWrapper("Need for Speed 3: Hot Pursuit", "nfs3hp", 55244),
  nfs_high_stakes_ipx: ipxWrapper("Need for Speed 4: High Stakes", "nfs4hs", 55245),
  starcraft_ipx: ipxWrapper("StarCraft", "starcraft", 54911),
  dark_angael: { ...ipxWrapper("Dark Angael", "dark_angael", 55273), support: "tested" },
  kknd2_krossfire: { ...ipxWrapper("Krush Kill 'N Destroy 2: Krossfire", "kknd2", 55274), support: "tested" },
  toca2_ipx: ipxWrapper("TOCA 2 Touring Cars", "toca2", 55256),
  twisted_metal2: {
    ...ipxWrapper("Twisted Metal 2", "tm2", 55221),
    dxwndProfile: 0,
    prominentNotice: "Select TM2.exe. Keep DxWnd.exe in the game folder or a DxWnd subfolder; GNH starts the game through DxWnd.",
  },
  sega_rally2_ipx: ipxWrapper("Sega Rally Championship 2", "segarally2", 55251),
  starcraft_brood_war_ipx: ipxWrapper("StarCraft: Brood War", "starcraftbw", 55253),


  // Requested legacy-network experiments. Titles that fail the native path can
  // be moved onto the supplied IPXWrapper/Web-Lobby route without changing
  // their saved profile keys.
  cnc_generals_zero_hour_remastered: {
    name: "Command & Conquer: Generals Zero Hour Remastered", protocol: "udp", support: "tested", tunnelReady: true, inGameHostOnly: true, editablePorts: false,
    ports: "8086,8088", connectAddress: "Open Network in ZHR",
    note: "Tested with two PCs on the same LAN over direct GNH P2P. Internet play is unverified. On both PCs select ZeroHourRemastered64.exe and click Patch once to download the LAN build and license (30 MB). Leave automatic launch on. HOST creates a game in Multiplayer > Network. JOIN selects it in the LAN list. Two players, same build and maps.",
  },
  red_alert3: {
    name: "Command & Conquer - Red Alert 3", protocol: "udp", support: "tested", tunnelReady: true, inGameHostOnly: true, editablePorts: false,
    ports: "8086-8095", localBasePort: 40000, connectAddress: "LAN browser · UDP 8086 / 8094 / 8095",
    note: "Tested with two PCs on the same LAN over direct GNH P2P. Internet play is unverified. Select RA3.exe (1.12) on both PCs. Let GNH start the game, then open Network.",
  },
  midnight_club_la: {
    ...udp("Midnight Club: Los Angeles", "31000", "tested", "HOST: run larecomp_relay_server.exe locally on UDP 31000. Both players select 127.0.0.1:31000 in LARecomp. Use System Link."),
    localBasePort: 31000, connectAddress: "127.0.0.1:31000", tunnelReady: true,
    dedicatedServerToggle: true, dedicatedServerImages: ["larecomp_relay_server.exe"],
    dedicatedServerHint: "Select larecomp_relay_server.exe on HOST for UDP 31000.",
  },
  soldat: {
    ...udp("Soldat", "23073", "tested", "HOST: start the dedicated server with starter.exe and wait for UDP 23073. JOIN: enter 127.0.0.1 and port 40000 in Join Game. Leave the local game port at 23073. Use matching game versions and install maps beforehand."),
    localBasePort: 40000, connectAddress: "127.0.0.1:40000", tunnelReady: true,
    dedicatedServerToggle: true, dedicatedServerImages: ["soldatserver.exe"],
    dedicatedServerHint: "Select Soldat starter.exe on HOST. Start the server on UDP 23073.",
  },
  opensoldat: {
    ...udp("OpenSoldat", "23073", "tested", "HOST: start the game server on UDP 23073 and wait for the GNH listener report. JOIN: use Direct IP 127.0.0.1 port 23073. The LAN list is not forwarded. Install matching maps beforehand."),
    localBasePort: 23073, connectAddress: "127.0.0.1:23073", tunnelReady: true,
    dedicatedServerToggle: true, dedicatedServerImages: ["opensoldatserver.exe", "soldatserver.exe"],
    dedicatedServerHint: "Select opensoldatserver.exe on HOST for UDP 23073.",
  },
  openkeeper: {
    ...mixed("Dungeon Keeper 2 – OpenKeeper", "7575-7578", "On both PCs, select OpenKeeper.bat and click Patch → EXE once. HOST: copy the code and click Continue and start. Create the game on port 7575. JOIN: enter the code after GNH registers the room, then connect to 127.0.0.1:7575 in the game."),
    support: "tested", localBasePort: 7575, tunnelReady: true, connectAddress: "127.0.0.1:7575",
  },
  dungeon_keeper2: {
    ...mixed(
      "Dungeon Keeper 2",
      "7575",
      "Dungeon Keeper 2 native TCP/IP uses the fixed 7575 endpoint. Hotfix126 forces both TCP and UDP 7575 through an isolated 127.0.0.2:7575 helper endpoint, while the HOST game is pinned to 127.0.0.1:7575 and relayed JOIN peers keep stable 127.0.0.X:7575 identities. Use the normal TCP/IP/LAN multiplayer UI; the old generic 2300-2400 profile was only reaching the physical LAN.",
    ),
    localBasePort: 7575,
    connectAddress: "127.0.0.2:7575 — forced TCP/UDP relay endpoint",
  },
  future_cop_lapd: ipxWrapper("Future Cop: LAPD", "futurecop", 55217),
  get_medieval: ipxWrapper("Get Medieval", "getmedieval", 54920),
  laser_arena: ipxWrapper("Laser Arena", "laserarena", 55247),
  machines_wired_for_war: ipxWrapper("Machines: Wired for War", "machines", 55223),
  motorhead: ipxWrapper("Motorhead", "motorhead", 55232),
  rival_realms: ipxWrapper("Rival Realms", "rivalrealms", 55210),
  speed_demons: ipxWrapper("Speed Demons", "speeddemons", 55235),
  ultimate_race_pro: ipxWrapper("Ultim@te Race Pro", "ultimateracepro", 55237),

  motocross_madness: {
    ...directPlay("Motocross Madness"),
    note: "Motocross Madness DirectPlay alpha. Live hotfix118-era logs prove UDP 47624 enumeration and the dynamic reverse TCP callback reach REQUESTPLAYERID, but the packet still advertised the JOIN public/NAT SockAddr. Hotfix119 applies the same outer callback sanitization plus nested Winsock SPData virtualization that completed Sega Rally 2, while keeping TCP/UDP 2300-2400 on the shared 127.0.0.2:2400 helper peer.",
  },
  motocross_madness2: {
    ...directPlay("Motocross Madness 2"),
    note: "Motocross Madness 2 shares the Motocross Madness DirectPlay compatibility path. Hotfix119 proactively enables the same public/NAT callback sanitization and nested Winsock SPData rewrite on MCM2 so testing starts from the fixed MCM1/Sega Rally 2 admission path rather than repeating the known REQUESTPLAYERID leak.",
  },
  sega_rally2: {
    ...directPlay("Sega Rally 2"),
    note: "Sega Rally 2 DirectPlay alpha. Live testing confirms UDP 47624 enumeration and a dynamic reverse TCP callback can cross the helper, but the join can still expose a public/NAT SockAddr during REQUESTPLAYERID. Hotfix117 sanitizes that callback identity to the helper proxy before HOST DirectPlay sees it. If typed player-name/IP text is invisible on Windows 10/11, use a DirectDraw/Direct3D compatibility wrapper such as dgVoodoo2 and test XP SP2 compatibility + High-DPI scaling override; this is a rendering issue, not a relay-input issue.",
  },
  take_no_prisoners: ipxWrapper("Take No Prisoners", "tnp", 54915),
  carmageddon2: ipxWrapper("Carmageddon II: Carpocalypse Now", "carma2", 55218),
  forsaken: {
    legacyName: "Forsaken / ProjectX",
    ...udp(
      "Forsaken",
      "2300",
      "tested",
      "Confirmed ProjectX relay profile: UDP 2300 remains on the helper route through QuickJoin and the match-start peer handoff.",
    ),
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "",
    defaultJoinGameArguments: "-QuickJoin -TCP {connect}",
    hostGameArgumentsHint: "HOST: create the ProjectX multiplayer game normally. ProjectX listens on UDP 2300 and the helper forwards remote room traffic to it.",
    joinGameArgumentsHint: "JOIN: helper launches ProjectX with -QuickJoin -TCP {connect}; {connect} resolves to 127.0.0.1:40000 so the LAN browser is not required.",
    localBasePort: 40000,
  },
  heroes3: {
    ...directPlay("Heroes of Might and Magic III Complete"),
    prominentNotice: "On HOST, set the multiplayer Game Name to Mygame (exact spelling).",
    note: "CONFIRMED: use the multiplayer Game Name 'Mygame'. Other session names can prevent Join from completing. Router UPnP must be OFF for reliable legacy DirectPlay networking.",
  },
  interstate76: {
    ...udp(
      "Interstate '76",
      "21157",
      "tested",
      "Confirmed helper relay on UDP 21157. Use Melee > Multi Melee, choose Host or Join, then Internet and select Siljo 127.0.0.1. The helper keeps the native ANet peer port while routing the session through the relay.",
    ),
    localBasePort: 21157,
    prominentNotice: "Open Melee → Multi Melee, choose Host or Join, then Internet → Siljo 127.0.0.1.",
  },
  interstate76_nitro: {
    ...udp(
      "Interstate '76: Nitro Pack",
      "21157",
      "tested",
      "Confirmed bidirectional ANet2 helper relay. Use Melee > Multi Melee, choose Host or Join, then Internet and select Siljo 127.0.0.1. The helper redirects that local entry to the remote room while preserving the ANet2 session flow.",
    ),
    localBasePort: 21157,
    prominentNotice: "Open Melee → Multi Melee, choose Host or Join, then Internet → Siljo 127.0.0.1.",
  },
  interstate82: directPlay("Interstate '82"),
  diablo2: tcp("Diablo II", "4000,6112"),
  star_trek_away_team: ipxWrapper("Star Trek: Away Team", "star_trek_away_team", 55262),
  star_wars_gb: {
    ...directPlay("Star Wars: Galactic Battlegrounds Saga"),
    note: "Confirmed DirectPlay 4 helper profile with same-network EnumSessionsReply semantics plus a virtual remote peer on JOIN. Router UPnP must be OFF: native testing proved that legacy DirectPlay can advertise the router WAN address when UPnP is enabled. In helper mode, WAN SockAddr values are sanitized and dpwsockx.dll TCP connects are forced back through 127.0.0.2:2400 before REQUESTPLAYERID.",
  },
  star_wars_gb_clone_campaigns: {
    ...directPlay("Star Wars: Galactic Battlegrounds: Clone Campaigns"),
    note: "Clone Campaigns uses the same DirectPlay 4 same-network reply and forced TCP proxy path as Galactic Battlegrounds. Keep it separate so the expansion executable/config can be saved independently. Keep router UPnP OFF, matching the confirmed Galactic Battlegrounds DirectPlay requirement.",
  },
  jedi_knight: {
    ...ipxWrapper("Star Wars Jedi Knight: Dark Forces II", "jedi_knight_df2", 55267),
    note: "Moved to the confirmed IPXWrapper path because the DirectPlay/TCP-IP helper route can exchange relay traffic without completing a real game join. Install IPXWrapper beside JK.EXE, choose the game's IPX/LAN multiplayer mode, and let GNH create/resolve the room plus write ipxwrapper.ini automatically.",
  },
  jedi_knight_mots: {
    ...ipxWrapper("Star Wars Jedi Knight: Mysteries of the Sith", "jedi_knight_mots", 55268),
    note: "Moved to the confirmed IPXWrapper path because the DirectPlay/TCP-IP helper route does not complete a real game join. Install IPXWrapper beside JKM.EXE, choose IPX/LAN multiplayer, and let GNH create/resolve the room plus write ipxwrapper.ini automatically.",
  },
  stronghold_crusader: {
    ...directPlay("Stronghold Crusader"),
    note: "DirectPlay 4 profile. Router UPnP must be OFF. Native LAN testing also confirmed that both PCs must use the same Stronghold Crusader.exe build; identical FileVersion text is not enough, so compare SHA256 hashes if a session will not enumerate or join.",
  },
  total_annihilation: {
    ...directPlay("Total Annihilation"),
    note: "Confirmed DirectPlay profile when router UPnP is OFF. Uses the normal shared DirectPlay path; the old TA-only route experiment remains removed.",
  },

  // Commandos uses its own dedicated server and the same two TCP+UDP ports.
  commandos: {
    ...mixed(
      "Commandos: Behind Enemy Lines",
      "4321-4322",
      "Commandos uses mpserver.exe rather than the generic DirectPlay transport. On HOST select mpserver.exe as the dedicated server; both players connect the multiplayer game to 127.0.0.1.",
    ),
    dedicatedServerHint: "mpserver.exe (required on HOST unless you launch it manually)",
    localBasePort: 4321,
    serverLaunchDelayMs: 1500,
    dedicatedServerRequiredOnHost: true,
  },

  // Requested and popular classic DirectPlay titles.
  commandos_bcd: {
    ...mixed(
      "Commandos: Beyond the Call of Duty",
      "4321-4322",
      "Beyond the Call of Duty uses the same mpserver.exe-style mixed transport as Commandos 1. On HOST select mpserver.exe; both players connect the multiplayer game to 127.0.0.1.",
    ),
    dedicatedServerHint: "mpserver.exe (required on HOST unless you launch it manually)",
    localBasePort: 4321,
    serverLaunchDelayMs: 1500,
    dedicatedServerRequiredOnHost: true,
  },
  blood2: {
    ...udp(
      "Blood II: The Chosen",
      "27888",
      "tested",
      "Blood II H236 native LithTech UDP bridge. LAN discovery/query and the selected gameplay session all target HOST UDP 27888; JOIN client source-port changes are preserved through the relay instead of using the old DirectPlay 2300-2400 profile.",
    ),
    localBasePort: 40000,
    connectAddress: "LAN browser — automatic Blood II bridge",
    dedicatedServerHint: "CLIEN1.EXE / Blood II multiplayer executable",
    note: "Use the normal Blood II LAN browser. H236 presents the relayed HOST as a synthetic remote LAN peer and preserves the JOIN discovery-to-gameplay client source-port transition observed in the successful local capture.",
  },
  carmageddon_tdr2000: {
    ...ipxWrapper("Carmageddon TDR 2000 / Carmageddon 3", "carmageddon_tdr2000", 55264),
    note: "Carmageddon TDR 2000 / Carmageddon 3 now uses the confirmed IPXWrapper path instead of the experimental DirectPlay bridge. Install IPXWrapper beside tdr2000.exe, choose the game's IPX/LAN multiplayer mode, and let GNH create/resolve the room plus write ipxwrapper.ini automatically. The failed Carmageddon-specific DirectPlay admission rewrites are no longer used, so this profile cannot affect the shared DirectPlay handler.",
  },
  colin_mcrae_rally2: {
    ...ipxWrapper("Colin McRae Rally 2.0", "cmr2", 55265),
    note: "Colin McRae Rally 2.0 uses its native DirectPlay IPX service provider through IPXWrapper instead of the TCP/IP DirectPlay bridge. Install IPXWrapper beside CMR2.exe, choose IPX Network Game in CMR2, and let GNH create/resolve the room plus write ipxwrapper.ini automatically. This bypasses the HOST freeze seen during the TCP/IP DirectPlay player-admission callback sequence.",
  },
  outlaws: directPlay("Outlaws (Classic)"),
  swat3: {
    ...mixed(
      "SWAT 3: Tactical Game of the Year",
      "16638,16639,16640",
      "SWAT 3 native LAN/P2P bridge. Native capture confirmed UDP 16638 gameplay, TCP 16639 bidirectional peer connections, and UDP 16640 LAN advertisements sourced from 16638. The helper rewrites the embedded LAN peer address to a synthetic remote identity and tunnels both forward and reverse TCP/UDP traffic. DirectPlay 2300-2400 and UDP 47624 are not used.",
    ),
    support: "tested",
    connectAddress: "LAN browser — automatic SWAT 3 bridge",
    localBasePort: 16638,
    forceElevatedGameLaunch: true,
  },
  road_rash: {
    ...udp(
      "Road Rash",
      "6995,6996",
      "tested",
      "Road Rash H231 native LAN bridge. Native capture confirms UDP 6995 advertisements and negotiated high-port gameplay (observed 65400); the helper learns the gameplay port from the handoff and routes it through a private proxy. This profile does not use DirectPlay 2300-2400.",
    ),
    localBasePort: 40000,
    connectAddress: "LAN browser — automatic Road Rash bridge",
  },
  claw: { ...directPlay("Captain Claw"), legacyName: "Claw / Captain Claw" },
  crimson_skies: directPlay("Crimson Skies"),
  mechwarrior3: directPlay("MechWarrior 3"),
  mechwarrior4: directPlay("MechWarrior 4: Mercenaries"),
  openttd: {
    legacyName: "Transport Tycoon Deluxe / OpenTTD",
    ...mixed(
      "Transport Tycoon Deluxe",
      "3979",
      "OpenTTD direct-IP multiplayer uses TCP and UDP 3979 by default. JOIN launches directly at the helper's localhost endpoint; HOST can start a normal listen server or an optional dedicated server.",
    ),
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "",
    defaultJoinGameArguments: "-n {connect}",
    hostGameArgumentsHint: "HOST: start a normal OpenTTD multiplayer server. Default game port is TCP/UDP 3979.",
    joinGameArgumentsHint: "JOIN: helper launches OpenTTD with -n {connect}; {connect} resolves to 127.0.0.1:3979 for the mixed tunnel.",
    dedicatedServerHint: "openttd.exe (optional dedicated mode with -D)",
    defaultServerArguments: "-D",
    dedicatedServerArgumentsHint: "Optional: launch openttd.exe with -D to run a dedicated server. Port 3979 remains the default unless your openttd.cfg changes server_port.",
  },
  settlers3: {
    ...directPlay("The Settlers III"),
    forceElevatedGameLaunch: true,
    note: "Settlers III h165 keeps exactly the executable you selected. S3_United_Standalone.exe is never replaced with S3.EXE; the elevated broker now follows any 32-bit child process spawned by the standalone wrapper and hooks DirectPlay there. S3.EXE remains relay-confirmed only as a reference. Router UPnP must be OFF.",
  },
  settlers2_rttr: {
    ...tcp("The Settlers II: Return to the Roots", "3665"),
    note: "Return to the Roots is relay-confirmed on TCP 3665. IMPORTANT: do not use the LAN browser. HOST creates a Direct IP game; JOIN must choose Direct IP / Connect to IP and enter 127.0.0.1 (port 3665 if requested). The helper then carries that TCP connection through the relay.",
  },
  xiii: {
    ...udp(
      "XIII (Classic)",
      "7777,7099",
      "tested",
      "XIII uses UDP 7777 for the actual server connection and UDP 7099 only for ping/status. Because helper ports are assigned from the sorted host-port list, 127.0.0.1:40000 maps to status UDP 7099 and 127.0.0.1:40001 maps to gameplay UDP 7777. JOIN uses a fixed route hook so the synthetic peer 198.18.0.1:7777 is forced through 127.0.0.1:40001 instead of escaping over LAN.",
    ),
    connectAddress: "198.18.0.1:7777 — XIII gameplay UDP 7777 forced through helper",
    roleSpecificGameArguments: true,
    defaultHostGameArguments: "",
    defaultJoinGameArguments: "",
    hostGameArgumentsHint: "HOST: create a multiplayer server normally. XIII gameplay is UDP 7777; UDP 7099 is ping/status only.",
    joinGameArgumentsHint: "JOIN relay test: launch XIII, press F2 and use SWITCHLEVEL 198.18.0.1:7777. The route hook maps gameplay UDP 7777 -> helper 127.0.0.1:40001 -> HOST UDP 7777. Do not use the HOST LAN IP for the relay test.",
    dedicatedServerHint: "ServerLauncher.exe / UCC.exe (optional)",
  },
  directplay_generic: directPlay("Generic DirectPlay 4 game"),

  custom: {
    name: "Custom Auto (TCP + UDP)",
    protocol: "mixed",
    support: "tested",
    ports: "",
    editablePorts: true,
    connectAddress: "127.0.0.1",
    note: "Enter the game port(s). Auto mode safely starts both TCP and UDP tunnels on the same ports, because the transport cannot be known reliably until the game opens its sockets.",
  },
};

const upnpOffProfiles = new Set<string>([
  "heroes3",
  "star_wars_gb",
  "star_wars_gb_clone_campaigns",
  "stronghold_crusader",
  "settlers3",
  "total_annihilation",
]);

const gameDescriptions: Record<string, string> = {
  borderlands_pre_sequel: "Fight alongside other Vault Hunters on Elpis, using low gravity and oxygen boosts to explore the moon and uncover Jack’s rise to power.",
  borderlands: "Choose a Vault Hunter and take on bandits, wildlife and bosses across Pandora while hunting for the Vault. This LAN profile targets the original game.",
  borderlands_2: "Join the Crimson Raiders against Handsome Jack. Explore Pandora, collect weapons and combine class abilities in a cooperative campaign.",
  borderlands_3: "Travel between planets aboard Sanctuary III, hunt for Vaults and take on the Calypso twins with your crew.",
  silent_hill: "Explore Silent Hill together in Silent Hill United.",
  jazzpunk: "Play the surreal spy comedy together using the co-op mod.",
  mega_man_x: "Play Mega Man X co-op with the SNES recompilation.",
  house_of_the_dead_2: "Team up in the arcade rail shooter using hotd2-re.",
  cruisinusa: "Race across the United States in the HD mod of the arcade racer. Host a race or join a friend by IP.",
  diablo_first_person: "Explore the original Diablo's towns and dungeons from a first-person perspective. This fan modification uses DevilutionX while retaining Diablo's combat, character progression and cooperative adventuring.",
  thug2_coop: "Skate through cities, complete challenges and follow the World Destruction Tour. The THUG2 Co-op mod adds cooperative story play, shared goals and synchronized progression to THEMOD.",
  penumbra_black_plague: "Continue Philip's search through an underground research facility, solving physical puzzles and avoiding its inhabitants. Quasi Interactive's co-op add-on lets several players explore the story together.",
  penumbra_requiem: "Penumbra's Requiem expansion follows a puzzle-focused journey through strange chambers and machinery. The Black Plague and Requiem co-op add-on also supports this campaign through its separate Requiem launcher.",
  gothic3_coop: "Explore Myrtana, Nordmar and Varant in Gothic 3's open-world role-playing adventure. G3 Together adds a shared campaign, cooperative combat and synchronized progress while the host maintains the world save.",
  subnautica_nitrox: "Explore an alien ocean, gather resources, build underwater bases and survive together. Nitrox adds multiplayer with a player-hosted Subnautica server.",
  the_long_dark: "Explore the frozen wilderness, manage warmth and supplies and survive harsh weather. Sky Co-op Reborn adds shared survival to The Long Dark through MelonLoader.",
  stardew_valley: "Build a farm in Pelican Town, grow crops, raise animals, explore the mines and share everyday life with friends in Stardew Valley native co-op.",
  longbow2: "Fly the AH-64D Apache Longbow and coordinate helicopter missions in Jane's Longbow 2. Longbow2x64 provides a modern Windows graphics and input runtime while retaining the original TCP/IP multiplayer.",
  penumbra_overture: "Explore a deserted mine, solve physical puzzles and survive its creatures. The Penumbra: Overture Co-op mod adds a shared campaign with a player-hosted world.",
  thief2_metal_age: "Sneak through the industrial city as Garrett, steal valuables and avoid guards. The NewDark Thief2MP build enables cooperative missions with matching game files on every PC.",
  gothic_coop: "Enter the penal colony inside the magical barrier, choose a camp and develop the nameless hero. GothicCoop adds cooperative exploration through its Union plugin.",
  gothic2_coop: "Continue the nameless hero\u2019s journey around Khorinis in Gothic II: Gold Edition. The GothicCoop G2A Union plugin enables cooperative exploration with a player hosting the world.",
  prey_2017_coop: "Explore the Talos I space station as Morgan Yu in this science-fiction immersive sim. Prey Co-op adds shared campaign play, with one player hosting the world and friends joining the adventure.",
  zed_online: "Zed Online recreates the classic real-time strategy game Z: command robot squads, capture territories and factories, and battle for control of the map.",
  stunt_rally: "Stunt Rally is a rally driving game with winding tracks, jumps, loops and a built-in track editor. Race on varied terrain with community cars and tracks.",
  revolt_rvgl: "RVGL modernizes Re-Volt’s radio-controlled car racing with improved rendering, cross-platform multiplayer and a large collection of community cars and tracks.",
  wargus: "Wargus brings Warcraft II’s fantasy real-time strategy to the Stratagus engine, with classic factions, base building, campaigns and custom multiplayer maps. Requires the original game data.",
  openclonk: "OpenClonk is an open-source action and strategy game about mining, constructing settlements and exploring destructible landscapes, with cooperative adventures and competitive scenarios.",

  minecraft_java: "Minecraft Java Edition is a sandbox adventure about exploring procedurally generated worlds, building, crafting and surviving together. Java Edition supports private multiplayer servers, custom maps and community mods.",
  atomic_bomberman_andrei_ace: "Andrei-Ace's Rust recreation of Atomic Bomberman features two to ten players, bots, teams, eleven arenas, configurable schemes and local or network battles.",
  atomic_bomberman_elraro: "Elraro's modern Atomic Bomberman recreation combines arena battles, computer opponents, teams and network lobbies, with original-game assets or its own generated graphics and sounds.",
  open_atomic_bomberman_97: "Atomic Bomberman Open 97 recreates the classic game's arenas, power-ups, diseases and bomb battles in a modern engine, with network play, shared match setup and a scheme editor.",
  skyrim_together_reborn: "Explore Skyrim as the Dragonborn, discover dungeons and complete quests in an open-world fantasy role-playing game. Skyrim Together Reborn adds cooperative adventuring with a separate multiplayer server.",

  darkwood: "Explore a changing forest, scavenge by day and defend your hideout by night in a top-down survival horror game. Darkwood Co-op adds a shared world and cooperative survival.",

  timeshift: "Fight across a dystopian future with a suit that can slow, stop and reverse time. The TimeShift Co-op mod adds cooperative play through the story campaign.",

  hidden_dangerous: "Lead a four-man British special-forces squad through World War II missions, combining tactical planning with first- and third-person combat.",
  cultures2: "Build and manage a Viking settlement, guide individual villagers and develop production chains in a strategy adventure inspired by Norse mythology.",
  alien_nations: "Develop a colony of one of three alien peoples, balance the needs of its inhabitants and trade or compete with neighbouring settlements.",
  gforce: "Play as secret-agent guinea pig Darwin and his fly companion Mooch, using gadgets, teamwork and miniature perspectives to infiltrate human-sized environments. The fan co-op mod adds a second player.",
  hidden_dangerous2: "Command an SAS team in tactical World War II missions with stealth, careful planning and direct control of individual soldiers. Sabre Squadron adds cooperative missions.",
  amnesia_dark_descent: "Explore a dark castle as Daniel, solve physical puzzles and evade its creatures while piecing together his lost memories. The fan co-op version lets two players explore the campaign together.",
  jericho: "Lead a paranormal military squad through a city trapped across different eras, combining firearms with supernatural abilities. The fan co-op mod lets several players control members of the squad.",
  crysis: "Use a nanosuit to approach tropical-island combat with strength, speed, armour or stealth. The fan co-op mod brings additional players into the original campaign.",

  bmw_m3_challenge: "Race the BMW M3 on the Nuerburgring GP circuit, with practice sessions, time trials and multiplayer races.",
  zero_ad: "Build an ancient civilization, gather resources, research technologies and lead armies in historical real-time strategy battles.",
  juiced: "Build a street racing crew, tune and customize cars, earn respect and challenge rival teams on city circuits.",
  fear2: "Combine tactical gunfights and slow-motion combat in a supernatural shooter, with competitive multiplayer modes.",
  daikatana: "Travel through four time periods in a first-person shooter with distinctive weapons, cooperative play and deathmatch.",
  delta_force_bhd_coop: "Play adapted Black Hawk Down campaign missions cooperatively, with objectives and checkpoints set in the Somalia Conflict environment.",
  delta_force_bhd: "Lead special forces through missions in Somalia, with urban firefights, vehicle support and team-based multiplayer battles.",
  midnight_club2: "Race cars and motorcycles through open city streets in Los Angeles, Paris and Tokyo, choosing shortcuts and competing online.",
  toca_race_driver2: "Compete across touring cars, rallycross, trucks and other motorsport disciplines on circuits around the world.",
  toca_race_driver3: "Drive a broad range of racing machines, from touring and GT cars to open-wheel racers, rally cars and off-road vehicles.",
  vampire_redemption: "Guide Christof from medieval Europe to the modern world in a vampire role-playing game, with cooperative storytelling and a Storyteller mode.",
  dark_angael: "Fight through a gothic world in a side-scrolling action game with exploration, weapons, supernatural powers and local network multiplayer.",
  kknd2_krossfire: "Command Survivors, Evolved or Series 9 robots in a post-apocalyptic real-time strategy game with campaigns and network battles.",

  terraria: "Explore a procedurally generated 2D world, dig for resources, craft equipment and build a base. Play alone or team up to explore biomes and fight bosses.",
  worms_world_party_remastered: "Command a team of worms in turn-based artillery battles on destructible terrain. Use bazookas, grenades and eccentric weapons in missions and multiplayer matches.",
  road_rash_30th_anniversary: "The 30th Anniversary Edition brings Road Rash's motorcycle racing and roadside combat back to modern Windows. Battle rival riders, dodge traffic and race head-to-head in the classic Mano-to-Mano multiplayer mode.",
  rise_of_the_triad_ludicrous: "Rise of the Triad: Ludicrous Edition remasters the explosive cult FPS with restored content, additional episodes, a level editor and modern controls. Its Comm-Bat multiplayer keeps the original's unusual weapons and chaotic arena battles.",
  sin_gold: "SiN Gold combines Ritual Entertainment's story-driven shooter with the Wages of SiN expansion. Play Colonel John R. Blade, investigate Elexis Sinclaire's experiments and take the game's futuristic arsenal into competitive multiplayer.",
  sin_reloaded: "SiN Reloaded remasters John R. Blade's fight against Elexis Sinclaire with updated graphics and modernized controls. It includes the original SiN campaign and Wages of SiN, alongside competitive multiplayer.",
  blood_refreshed_supply: "Blood: Refreshed Supply returns Caleb to a world of cultists, undead horrors and dark humour. This remaster combines the classic campaign and expansions with refreshed visuals, cooperative play and competitive Bloodbath matches.",
  turok2_remastered: "Nightdive's remaster of Turok 2: Seeds of Evil restores the dinosaur hunter's battle against the Primagen with updated rendering and modern controls. Multiplayer includes Rok Match, Team Rok Match, Frag Tag and Last Turok Standing.",
  outlaws_remastered: "Outlaws + Handful of Missions: Remaster follows former marshal James Anderson through a cinematic Wild West revenge story. Updated artwork and controls accompany classic shootouts, expansion missions and competitive multiplayer modes.",
  jazz_jackrabbit_2: "Jazz Jackrabbit 2 is a fast 2D platformer starring Jazz and Spaz, with cooperative and competitive multiplayer. This Direct IP profile uses the game's Local Network TCP mode and carries its TCP and UDP sockets through one GNH TCP tunnel.",
  black_and_white_ultimate: "Black & White is a god game in which you guide villagers and train a creature. Ultimate combines the original story and Creature Isle with expanded multiplayer features. Requires the Retail game and matching Ultimate versions on both PCs.",
  keeperfx: "KeeperFX expands and modernizes Dungeon Keeper with new campaigns and cooperative or competitive ENET/UDP multiplayer. Requires the original Dungeon Keeper game data.",
  devilutionx: "DevilutionX runs Diablo and Hellfire on modern PCs, with cooperative dungeon exploration, character progression and direct TCP multiplayer. This profile uses the DevilutionX engine with the original game data.",
  morrowind_tes3mp: "Explore Vvardenfell together using TES3MP, the multiplayer version of OpenMW for The Elder Scrolls III: Morrowind. A separate TES3MP server synchronizes the shared world and players.",
  call_of_juarez_bound_in_blood: "A Western first-person shooter following the McCall brothers, with competitive multiplayer built around frontier shootouts and objective modes.",
  call_of_juarez: "The original Western first-person shooter alternates between Billy Candle and Reverend Ray, with LAN multiplayer shootouts and team objectives.",
  brothers_in_arms_earned_in_blood: "A World War II tactical shooter focused on squad commands, suppression and flanking, with competitive LAN battles and cooperative Skirmish missions.",
  sm64coopdx: "sm64coopdx brings Super Mario 64 to PC with cooperative multiplayer in shared levels. This profile uses its Direct Connection mode through GNH.",
  srb2: "Sonic Robo Blast 2 is a fan-made 3D Sonic platformer with cooperative and competitive multiplayer. This profile connects directly to a privately hosted SRB2 game.",
  insane: "1NSANE is an off-road racing game with open terrain, vehicle damage and multiplayer race and flag modes. This profile uses the original TCP/IP multiplayer option.",
  settlers4: "The Settlers IV: Gold Edition combines settlement building, production chains and military expansion. This profile targets the original Gold Edition's LAN menu with a manually entered host address.",
  battlefield_1942: "Battlefield 1942 is DICE's World War II combined-arms shooter. This capture-based helper profile uses native UDP 14567, starts the selected dedicated server before the HOST client, and launches JOIN through the game's native +joinServer direct-connect path into the local GNH endpoint.",
  battlefield_vietnam: "Battlefield Vietnam brings the original Battlefield formula to the Vietnam War. This capture-based helper profile uses native UDP 15567, starts the selected dedicated server before the HOST client, and launches JOIN through the game's native +joinServer direct-connect path into the local GNH endpoint.",
  battlefield_2: "Battlefield 2 is DICE's modern combined-arms multiplayer shooter. This capture-based profile relays the native UDP 29900 GameSpy/LAN browser path and UDP 16567 gameplay path so JOIN can select the remote HOST from the in-game local/server browser.",
  gta_3_gtac: "Grand Theft Auto III multiplayer through GTA Connected. GNH carries GTA Connected TCP+UDP ports 22000-22010; GTA III uses 22000 by default.",
  gta_vice_city_gtac: "Grand Theft Auto: Vice City multiplayer through GTA Connected. GNH carries TCP+UDP 22000-22010; Vice City uses 22001 and Gang Wars can use 22002.",
  gta_san_andreas_gtac: "Grand Theft Auto: San Andreas multiplayer through GTA Connected. GNH carries TCP+UDP 22000-22010 and uses 22003 by default.",
  gta_4_gtac: "Grand Theft Auto IV: Complete Edition multiplayer through GTA Connected. GNH carries TCP+UDP 22000-22010; the primary server uses 22004 and extra servers can use 22005/22006.",
  quake2: "id Software's sci-fi arena shooter, run here with the Yamagi Quake II source port. Multiplayer keeps the original fast direct-IP feel while using the helper's dedicated Quake II network profile.",
  quake3: "id Software's pure arena shooter built around fast movement, weapon control and compact multiplayer maps. This profile is tuned for direct-IP Quake III matches through the helper.",
  ut99: "Epic's classic arena shooter with Deathmatch, CTF, Assault and other multiplayer modes. The helper keeps its Unreal Tournament network traffic inside the configured relay path.",
  age_of_mythology: "Ensemble Studios' mythology-themed real-time strategy game, mixing classical civilizations with gods and myth units. Direct-IP discovery and peer traffic are carried through the Siljo relay.",
  age_of_mythology_titans: 'The Titans expansion adds the Atlanteans, Titans and new mythological units to Age of Mythology. It uses the same proven Direct-IP relay path as the base game.',
  call_of_duty: 'The original World War II Call of Duty, focused on infantry combat and classic objective-based multiplayer. This profile prepares its direct-IP game traffic for the helper tunnel.',
  call_of_duty2: "Infinity Ward's second World War II Call of Duty, with larger battles and refined multiplayer gunplay. The helper provides a dedicated direct-IP profile for online sessions.",
  descent3: "A six-degrees-of-freedom sci-fi shooter built around fully 3D movement through mines and open environments. Its multiplayer profile keeps the game's network session routed through the helper.",
  empire_earth_aoc: "Empire Earth - The Art of Conquest expansion. This single Empire Earth-family profile uses the confirmed TCP/UDP 33334-33336 helper transport.",
  hexen2: "Raven Software's dark fantasy first-person action game powered by a Quake-derived engine. Multiplayer mixes class-based characters, spells and weapons across direct-IP sessions.",
  hexen2_portals: 'The Portal of Praevus expansion for Hexen II, adding new maps, enemies and the Demoness class. It shares the same multiplayer network profile as Hexen II.',
  jedi_academy: "Raven Software's Jedi action game centered on lightsaber combat, Force powers and multiplayer duels. The helper supports its direct-IP network path for classic online play.",
  kingpin: "Xatrix's gritty late-1990s first-person shooter built on the Quake II engine. Its multiplayer profile supports the game's direct-IP deathmatch and team sessions.",
  midtown_madness: "Microsoft's open-city arcade driving game set in Chicago. Multiplayer lets players race or roam together while the helper handles the selected network path.",
  midtown_madness2: 'The sequel expands the open-city driving formula to London and San Francisco. This profile is intended for its classic LAN/direct multiplayer modes.',
  mohaa: 'Medal of Honor: Allied Assault running with OpenMoHAA for modern compatibility. The helper prepares its classic World War II multiplayer traffic for direct-IP play.',
  nfs2: 'The second Need for Speed mixes exotic cars with arcade-style road racing. This profile is aimed at its original PC multiplayer mode.',
  nfs3: 'Need for Speed III introduces the Hot Pursuit police-chase formula alongside traditional racing. The helper provides a dedicated profile for its classic multiplayer traffic.',
  nfs_high_stakes: 'Need for Speed: High Stakes expands Hot Pursuit-style racing with career progression, damage and pink-slip events. Its multiplayer traffic is handled by the helper profile.',
  nfs_porsche: 'Need for Speed: Porsche Unleashed focuses entirely on Porsche cars across multiple eras. This profile supports its classic PC multiplayer mode through the helper.',
  nfs_hp2: 'Need for Speed: Hot Pursuit 2 returns to exotic-car racing and police pursuits. The helper provides a direct multiplayer profile for private sessions.',
  nfs_underground: 'Need for Speed: Underground shifts the series toward tuner culture, night racing and modified street cars. Its multiplayer profile is prepared for helper-assisted direct play.',
  nfs_underground2: 'Underground 2 expands the tuner formula with an open city, deeper customization and more event types. The helper keeps its multiplayer networking on the selected relay path.',
  nfs_most_wanted: 'Need for Speed: Most Wanted combines street racing with escalating police pursuits and blacklist progression. This profile is for its classic PC multiplayer networking.',
  nfs_prostreet: 'Need for Speed: ProStreet moves competition to organized race days with grip, drag, drift and speed events. The helper provides the configured multiplayer network path.',
  nfs_shift: 'Need for Speed: Shift takes the series toward cockpit-focused circuit racing and more simulation-oriented handling. This profile prepares its multiplayer traffic for the helper.',
  nfs_rivals: 'Need for Speed: Rivals uses TurboRivals to restore the retired AllDrive backend. GNH carries the TurboRivals host connection over its isolated Direct IP P2P/relay transport without changing EA App or game ownership checks.',
  quake: "id Software's landmark dark-fantasy first-person shooter. Classic direct-IP multiplayer is kept simple while the helper carries the configured game traffic between players.",
  revolt: "Acclaim's radio-controlled car racer, known for household-scale tracks, pickups and chaotic multiplayer. The helper provides a dedicated profile for network races.",
  rtcw: "Wolfenstein - Return to Castle running with the ioRTCW source port. Team-based Axis-versus-Allies multiplayer uses the helper's direct-IP network profile.",
  rune: "Human Head's Viking action game built on Unreal technology. Multiplayer focuses on melee combat, runes and arena-style matches through the configured helper profile.",
  serious_sam_fe: "The First Encounter is Croteam's fast, large-scale shooter built around huge enemy waves and cooperative play. The helper supports its classic direct-IP multiplayer sessions.",
  serious_sam_se: 'The Second Encounter expands classic Serious Sam with new worlds, weapons and larger encounters. Cooperative and competitive multiplayer use the same helper networking approach.',
  soldier_of_fortune: "Raven Software's tactical action shooter known for location-based damage and fast Quake II-derived multiplayer. This profile handles its classic direct-IP traffic.",
  starcraft: "Blizzard's classic real-time strategy game, including Brood War. LAN UDP 6112 is forced through the helper with stable virtual peer identities for reliable relay play.",
  tribes: 'The original Starsiege: Tribes running with playt1, focused on large outdoor maps, jetpacks and team objectives. Its multiplayer profile is set up for helper-assisted online sessions.',
  tribes2: 'Starsiege: Tribes 2 running with playt2, expanding the jetpack-based team combat with vehicles and larger battlefields. The helper provides its configured network path.',
  unreal: "Epic's original Unreal combines atmospheric single-player exploration with classic Unreal-engine multiplayer. This profile prepares direct-IP game traffic for the helper tunnel.",
  ut2004: 'Unreal Tournament 2004 is a fast arena shooter with Deathmatch, CTF, Onslaught, Assault and vehicle combat. The helper supports private direct-IP sessions through its game profile.',
  warcraft2_bne: "Blizzard's Battle.net Edition of Warcraft II combines the classic RTS campaign and multiplayer rules with later Windows networking. Here its legacy LAN play is handled through IPXWrapper.",
  wolf_et: 'Wolfenstein: Enemy Territory running with ET Legacy, a modernized continuation of the free class-based team shooter. The helper prepares its server traffic for private online play.',
  aliens_vs_predator2: "Monolith's Aliens versus Predator 2 combines Marine, Predator and Alien gameplay in a LithTech shooter. This helper profile carries its classic LAN server-browser discovery and UDP session traffic through the Siljo relay.",
  deus_ex: "Ion Storm's cyberpunk immersive sim also includes Unreal-engine competitive multiplayer. The helper provides a mixed TCP/UDP profile for those network sessions.",
  half_life: "Play classic Half-Life deathmatch on maps like Crossfire. GNH connects players to the host over UDP 27015.",
  half_life_blue_shift: "The original Blue Shift campaign is single-player. Use this profile with a compatible multiplayer or co-op mod installed in the bshift directory on both PCs.",
  half_life_opposing_force: "Gearbox's expansion adds new weapons and multiplayer maps to Half-Life. Join matches using the gearbox game directory on both PCs.",
  medal_of_honor_spearhead: "The Spearhead expansion for Medal of Honor: Allied Assault, used here with OpenMoHAA. It keeps the base game's World War II multiplayer foundation while adding new maps and content.",
  medal_of_honor_breakthrough: 'The Breakthrough expansion for Medal of Honor: Allied Assault, used here with OpenMoHAA. The helper provides the same network path as the base game and Spearhead.',
  nolf: "No One Lives Forever is Monolith's stylish 1960s spy shooter, mixing gadgets, stealth and action. Its multiplayer profile supports classic LithTech network sessions.",
  nolf2: "No One Lives Forever 2 continues Cate Archer's spy adventures with an upgraded LithTech engine. The helper provides a dedicated profile for its multiplayer traffic.",
  soldier_of_fortune2: "Soldier of Fortune II: Double Helix moves Raven's tactical shooter series to id Tech 3. Its multiplayer profile supports direct server sessions through the helper.",
  age_of_empires: "Ensemble Studios' original historical real-time strategy game, spanning ancient civilizations and resource-driven empire building. The helper supports its classic multiplayer network mode.",
  age_of_empires2: "Age of Empires II: The Age of Kings expands Ensemble's historical RTS formula with medieval civilizations, technologies and large multiplayer battles. The helper carries its legacy network session.",
  ignition: 'A compact arcade racer with isometric tracks, shortcuts and exaggerated vehicles. This profile uses IPXWrapper so its legacy LAN multiplayer can run through the Siljo room relay.',
  postal: 'POSTAL: Classic and Uncut combines the original 1997 top-down action game with the Special Delivery expansion. Its restored LAN multiplayer supports cooperative and versus play for up to 16 players, and GNH exposes that legacy LAN mode through IPXWrapper.',
  aliens_vs_predator_1999: "Rebellion's 1999 sci-fi action game offers very different Marine, Predator and Alien play styles. Its classic LAN multiplayer is configured through IPXWrapper.",
  atomic_bomberman_fan_remake: "GoldenCode's fan rewrite recreates Atomic Bomberman's fast arena battles, with configurable controls, computer opponents, team play and up to ten players locally or online. It uses data from the original game.",
  battle_city: "Battle City Multiplayer is a fan remake of Namco's classic tank action game, with destructible battlefields, base defense, classic stages and networked competitive play.",
  knights_and_merchants: "KaM Remake is a fan-made modernization of Knights and Merchants that preserves the original strategy game's economy, settlement building and tactical combat while adding modern compatibility, fixes and online multiplayer.",
  rollercoaster_tycoon_2: "OpenRCT2 is an open-source reimplementation and expansion of RollerCoaster Tycoon 2, keeping the classic theme-park management gameplay while adding modern platform support, fixes, quality-of-life improvements and multiplayer.",
  simcity_4: "SimCity 4 is a city-building simulation focused on zoning, transport, public services, budgets and interconnected regional cities. SC4MP extends it with shared multiplayer regions and synchronized city tiles.",
  simpsons_hit_and_run: "The Simpsons: Hit & Run is an open-world action-driving game set across Springfield, mixing missions, exploration, collectibles and vehicle-based mayhem. SHAR MP adds online multiplayer through the Donut Team mod ecosystem.",
  lego_racers_steponit: "Step On It is a fan recreation of LEGO Racers that rebuilds the kart-racing experience for modern systems, with restored shortcuts, expanded multiplayer features, split-screen play and additional community-focused improvements.",
  atomic_bomberman: 'A fast Bomberman-style action game built around chaotic local and LAN multiplayer rounds. The helper uses IPXWrapper for its legacy network mode.',
  cnc_generals: "Command & Conquer: Generals is EA Pacific's modern-warfare real-time strategy game. This alpha profile relays its native LAN lobby and peer-to-peer gameplay UDP paths.",
  cnc_generals_zero_hour: "Zero Hour expands Command & Conquer: Generals with new factions, units and Generals Challenge content. It uses the same LAN lobby and gameplay transport as the base game.",
  codename_eagle: "Refraction Games' vehicle-heavy alternate-history shooter and a direct ancestor of Battlefield. The helper relays the native LAN discovery/gameplay sequence on UDP 210/212 while leaving the legacy UDP 211 Internet/master-server path untouched.",
  flatout2: "Bugbear's destruction-heavy arcade racer. The helper follows the captured native LAN flow: UDP 23757 broadcast room advertisements followed by fixed UDP 23756 peer/game traffic, with physical-LAN peers isolated behind relay loopback identities.",
  myth3: "The third Myth real-time tactics game. H277 follows the captured native LAN path: UDP 3453 broadcast discovery from ephemeral source ports, followed by the selected peer's TCP 3453 game stream through the helper relay.",
  wheel_of_time: "Legend Entertainment's Unreal Engine fantasy FPS. The confirmed GOG path uses H285/H286's synthetic UE1 LAN-beacon handoff, native status UDP 2000→7778 and bidirectional gameplay on UDP 7777 through the helper.",
  red_alert2: "Westwood's fast-paced Command & Conquer real-time strategy sequel, built around Allied and Soviet armies. Classic LAN multiplayer is configured through IPXWrapper.",
  red_alert2_yuri: "Yuri's Revenge expands Red Alert 2 with Yuri's faction, new units and multiplayer options. It uses the same IPXWrapper relay approach while keeping a separate game profile.",
  dark_colony: 'A late-1990s real-time strategy game centered on a war between humans and the alien Taar. Its legacy LAN mode is routed through IPXWrapper.',
  delta_force: "NovaLogic's tactical first-person shooter is known for very large outdoor maps and long-range combat. The helper exposes its legacy LAN networking through IPXWrapper.",
  delta_force2: "Delta Force 2 expands NovaLogic's outdoor tactical combat with larger missions and environmental effects. Its legacy LAN mode uses IPXWrapper in the helper.",
  diablo1: "Blizzard's original action RPG sends players beneath Tristram for cooperative dungeon crawling and character progression. Classic LAN/IPX multiplayer is configured through IPXWrapper.",
  dune2000: "Westwood's Dune 2000 revisits the Dune II formula with updated presentation and Command & Conquer-style real-time strategy. Classic LAN multiplayer uses IPXWrapper.",
  dungeon_keeper: "Bullfrog's original dungeon-building strategy game lets players design an underground empire and fight rival keepers. Legacy multiplayer is carried through IPXWrapper.",
  dungeon_keeper_deeper_dungeons: 'Deeper Dungeons expands the original Dungeon Keeper with tougher scenarios and additional content. It keeps a separate profile while sharing the same IPXWrapper relay setup.',
  f1_97: 'Formula One 97: Championship Edition brings late-1990s Formula One racing to PC with licensed teams and circuits. Its legacy network mode is configured through IPXWrapper.',
  gta2: "DMA Design's top-down Grand Theft Auto sequel mixes open-city driving, missions and gang reputation. Its classic multiplayer mode is handled through IPXWrapper.",
  moto_racer: "Delphine's arcade motorcycle racer mixes road bikes, motocross and varied track styles. LAN multiplayer is configured through IPXWrapper.",
  moto_racer2: 'Moto Racer 2 expands the original with more tracks, bikes and both road and motocross racing. This helper profile uses IPXWrapper for multiplayer.',
  sega_touring_car: "SEGA Touring Car Championship is a Windows conversion of SEGA's fast arcade touring-car racer. Its legacy multiplayer path is configured through IPXWrapper.",
  lords_of_magic_se: "Lords of Magic Special Edition blends turn-based empire management with real-time fantasy battles. Its classic multiplayer route is configured through IPXWrapper and the Siljo Web Lobby relay.",
  star_wars_episode_i_racer: "STAR WARS Episode I: Racer is the high-speed podracing game based on The Phantom Menace. Its legacy LAN multiplayer is configured through IPXWrapper.",
  worms_2_plus: "Worms 2 Plus keeps the classic turn-based artillery battles and adds community fixes around the original Windows release. The helper uses IPXWrapper for its legacy multiplayer path.",
  fifa_98: "FIFA: Road to World Cup 98 is EA's late-1990s football game with national teams, clubs and indoor play. Its classic LAN multiplayer is configured through IPXWrapper.",
  daytona_usa_deluxe: "Daytona USA Deluxe Edition brings SEGA's arcade stock-car racing to Windows. This helper profile combines the Web Lobby/IPXWrapper route with automatic ISO mounting and DxWnd profile 0 launch.",
  hyperblade: "HyperBlade is a futuristic contact sport game played in enclosed arenas. This profile combines its Web Lobby/IPXWrapper route with automatic ISO mounting and DxWnd profile 0 launch.",
  test_drive5: 'Test Drive 5 is an arcade road racer with licensed sports cars, traffic and city-based courses. The helper uses IPXWrapper for its classic LAN mode.',
  cnc_generals_zero_hour_remastered: "Zero Hour Remastered brings Generals battles to the 64-bit engine. Use matching builds and open the LAN browser after joining GNH.",
  red_alert3: "Lead the Allies, Soviets or Empire of the Rising Sun. Use matching maps and version 1.12 for Network games.",
  midnight_club_la: "Race through Los Angeles with LARecomp. Use the same System Link relay for both players.",
  soldat: "A fast 2D multiplayer shooter with jetpacks, physics-based movement and team battles.",
  opensoldat: "Open-source side-scrolling multiplayer shooter with jetpacks and team matches.",
  openkeeper: "Tested with OpenKeeper-GNH.exe on both PCs over direct GNH P2P. Use matching builds and default ports.",
  dungeon_keeper2: "Bullfrog's dark fantasy strategy sequel combines dungeon management with battles against heroes and rival keepers. Its fixed TCP/UDP 7575 multiplayer path is relayed by the helper.",
  future_cop_lapd: "EA's futuristic action game combines transforming vehicle combat with missions and the cult Precinct Assault mode. Its legacy multiplayer has been moved to the proven IPXWrapper path.",
  get_medieval: 'A fantasy action game built around cooperative and competitive dungeon combat with distinct character classes. Its network profile uses IPXWrapper.',
  laser_arena: 'A late-1990s arena combat game built for multiplayer matches. Native TCP/UDP testing stayed on the physical LAN, so this profile now uses IPXWrapper.',
  machines_wired_for_war: 'Machines: Wired for War is a fully 3D real-time strategy game about constructing and commanding autonomous combat machines. Legacy LAN multiplayer uses IPXWrapper.',
  motorhead: 'Motorhead is a futuristic high-speed arcade racer known for sharp handling and dramatic track design. Its legacy multiplayer profile is configured through IPXWrapper.',
  rival_realms: 'Rival Realms is a fantasy real-time strategy game with multiple factions, heroes and conventional base building. The helper routes its legacy LAN mode through IPXWrapper.',
  speed_demons: 'Speed Demons is an aggressive arcade racing game with traffic, collisions and high-speed road competition. Its legacy multiplayer uses IPXWrapper.',
  ultimate_race_pro: 'A futuristic arcade racing game from the late 1990s with fast circuit competition. In this helper it uses IPXWrapper and the Siljo per-room IPX relay, confirmed in real gameplay.',
  motocross_madness: "Microsoft's off-road motocross racer mixes stadium events with large outdoor terrain. Legacy DirectPlay discovery and gameplay are virtualized through the helper.",
  motocross_madness2: 'The second Motocross Madness expands the bikes, events and open terrain of the original. Its DirectPlay profile includes extra route compatibility for reliable session admission.',
  sega_rally2: "SEGA's Windows conversion of the arcade rally classic features changing surfaces, tight stages and head-to-head racing. DirectPlay callbacks and player-address data are rewritten so sessions stay on the relay.",
  take_no_prisoners: "Raven Software's top-down action shooter mixes exploration with heavy weapon combat in a ruined city. Native DirectPlay/TCP-IP admission proved unreliable, so the helper uses IPXWrapper instead.",
  carmageddon2: 'Carmageddon 2 combines checkpoint racing with open-course vehicular mayhem and destructive opponents. This profile is intended for its classic PC multiplayer sessions.',
  forsaken: 'Forsaken is a six-degrees-of-freedom shooter with fast combat through enclosed 3D environments. The helper provides a dedicated profile for its classic multiplayer networking.',
  heroes3: 'Heroes of Might and Magic III combines turn-based exploration, kingdom management and tactical fantasy battles. This profile supports its classic multiplayer sessions through the helper.',
  interstate76: "Interstate '76 is a vehicle-combat game set in an alternate 1970s, mixing armed muscle cars with mission-driven road battles. The helper supports its legacy multiplayer network mode.",
  interstate76_nitro: "The Nitro Pack expands Interstate '76 with additional vehicles, missions and multiplayer content. It shares the base game's helper network approach.",
  interstate82: "Interstate '82 continues the vehicle-combat series into an alternate 1980s setting with faster cars and heavier weapons. This profile supports its classic multiplayer traffic.",
  diablo2: "Diablo II expands Blizzard's action RPG formula with larger acts, character classes and cooperative adventuring. The helper provides a dedicated profile for classic multiplayer connectivity.",
  star_trek_away_team: 'Star Trek: Away Team is a squad-based tactical game built around stealth, combat and specialized crew abilities. Its helper profile now uses the Web Lobby/IPXWrapper path instead of the unreliable native DirectPlay admission bridge.',
  star_wars_gb: 'Star Wars: Galactic Battlegrounds adapts Age of Empires-style real-time strategy to the Star Wars universe. The helper supports its classic multiplayer network path.',
  star_wars_gb_clone_campaigns: 'Clone Campaigns expands Galactic Battlegrounds with Clone Wars factions, units and campaigns. It shares the same helper network profile as the base game.',
  jedi_knight: 'Jedi Knight: Dark Forces II combines first-person shooting, lightsaber combat and Force powers. This catalog entry now uses the confirmed IPXWrapper room path.',
  jedi_knight_mots: 'Mysteries of the Sith expands Jedi Knight with new missions, Force powers and multiplayer content. This catalog entry now uses IPXWrapper instead of the non-working DirectPlay helper route.',
  stronghold_crusader: 'Stronghold Crusader brings castle building and medieval siege warfare to desert battlefields. The helper supports its direct multiplayer sessions for skirmish play.',
  heroes3_ipx: 'Optional IPXWrapper entry for Heroes of Might and Magic III Complete; the original helper profile remains available separately.',
  stronghold_crusader_ipx: 'Optional IPXWrapper entry for Stronghold Crusader HD; the DirectPlay profile remains available separately.',
  stronghold_crusader_extreme_ipx: 'Stronghold Crusader Extreme HD uses the confirmed IPXWrapper room path. Use the GOG release and keep IPXWrapper installed next to the game executable.',
  settlers3_ipx: 'Optional IPXWrapper entry for The Settlers III: Ultimate Collection; the confirmed DirectPlay profile remains available separately.',
  total_annihilation_ipx: 'Optional IPXWrapper entry for Total Annihilation; the confirmed UPnP-OFF DirectPlay profile remains available separately.',
  dungeon_keeper2_ipx: "Dungeon Keeper 2 IPXWrapper entry. The existing Direct IP profile remains available separately.",
  hexen2_ipx: "Hexen 2 IPXWrapper entry. The existing Direct IP profile remains available separately.",
  hexen2_portals_ipx: "Hexen 2: Portal of Praevus IPXWrapper entry. The existing Direct IP profile remains available separately.",
  interstate76_ipx: "Interstate '76 IPXWrapper entry. The existing Direct IP profile remains available separately.",
  mageslayer: "MageSlayer Windows IPX multiplayer profile using IPXWrapper.",
  monster_truck_madness: "Monster Truck Madness Windows IPX multiplayer profile using IPXWrapper.",
  monster_truck_madness2: "Monster Truck Madness 2 Windows IPX multiplayer profile using IPXWrapper.",
  motocross_madness_ipx: "Motocross Madness IPXWrapper entry. The existing DirectPlay profile remains available separately.",
  motocross_madness2_ipx: "Motocross Madness 2 IPXWrapper entry. The existing DirectPlay profile remains available separately.",
  midtown_madness_ipx: "Midtown Madness IPXWrapper entry. The existing DirectPlay profile remains available separately.",
  midtown_madness2_ipx: "Midtown Madness 2 IPXWrapper entry. The existing DirectPlay profile remains available separately.",
  nfs2_ipx: "Need for Speed 2: SE IPXWrapper entry. The existing Direct IP profile remains available separately.",
  nfs3_ipx: "Need for Speed 3: Hot Pursuit IPXWrapper entry. The existing Direct IP profile remains available separately.",
  nfs_high_stakes_ipx: "Need for Speed 4: High Stakes IPXWrapper entry. The existing Direct IP profile remains available separately.",
  starcraft_ipx: "StarCraft IPXWrapper entry. The existing UDP helper profile remains available separately.",
  toca2_ipx: "TOCA 2 Touring Cars uses IPXWrapper for multiplayer. Select IPX in the game.",
  twisted_metal2: "Twisted Metal 2 Windows IPX multiplayer profile using IPXWrapper.",
  sega_rally2_ipx: "Sega Rally Championship 2 IPXWrapper entry. The existing DirectPlay profile remains available separately.",
  starcraft_brood_war_ipx: "StarCraft: Brood War IPXWrapper entry. It reuses the same executable and cover as the existing combined StarCraft/Brood War helper profile.",
  total_annihilation: "Cavedog's large-scale real-time strategy classic centers on huge robotic armies, physics-driven artillery and expansive maps. The helper relays its DirectPlay setup and later TCP gameplay channels.",
  commandos: 'Commandos: Behind Enemy Lines is a real-time tactical stealth game about coordinating a small specialist squad behind enemy lines. This profile supports its classic network play.',
  commandos_bcd: "Beyond the Call of Duty expands the original Commandos with new missions, abilities and tougher tactical scenarios. It shares the base game's helper networking approach.",
  blood2: "Blood II: The Chosen is Monolith's dark supernatural first-person shooter built on LithTech. The helper provides a profile for its classic multiplayer networking.",
  blood2_nightmare: 'The Nightmare Levels expansion adds more Blood II missions and content while using the same underlying game technology. It shares the Blood II helper profile and reference page.',
  carmageddon_tdr2000: "Carmageddon TDR 2000 continues the series' destructive racing with open environments, opponents and vehicular combat. This helper profile uses IPXWrapper for its classic LAN multiplayer mode.",
  colin_mcrae_rally2: "Colin McRae Rally 2.0 is Codemasters' rally racer with point-to-point stages, changing surfaces and licensed cars. This helper profile uses IPXWrapper with the game's native IPX network option.",
  outlaws: "The classic Outlaws is LucasArts' western first-person shooter, distinct from later remastered releases. Its multiplayer is built around old-school deathmatch and network play.",
  guns_gore_cannoli_2: "Guns, Gore & Cannoli 2 is a side-scrolling action shooter set in the 1940s, following mobster Vinnie Cannoli through a violent World War II-era campaign with local and online co-op.",
  swat4_stetchkov_syndicate: "The Stetchkov Syndicate expands SWAT 4 with new missions, equipment and multiplayer content while retaining the tactical police gameplay built around careful room clearing, arrests and team coordination.",
  far_cry: "Crytek's original Far Cry is a tropical first-person shooter built around wide outdoor combat spaces, stealth, vehicles and firefights against mercenary forces across a remote island chain.",
  far_cry_2: "Far Cry 2 is Ubisoft Montreal's open-world first-person shooter set in a fictional African conflict, combining faction missions, vehicles, dynamic fire and weapon degradation across a large sandbox.",
  painkiller_black: "Painkiller Black Edition combines the original Painkiller and Battle Out of Hell expansion, delivering fast arena-style first-person combat against large supernatural enemy hordes.",
  sacred_gold: "Sacred Gold combines Sacred and the Underworld expansion in an open-world action RPG with multiple character classes, quests, loot and cooperative multiplayer across Ancaria.",
  sacred_2_gold: "Sacred 2 Gold combines Sacred 2: Fallen Angel with the Ice & Blood expansion, returning to Ancaria as an open-world action RPG with seven playable heroes, quests, loot, combat arts and cooperative multiplayer.",
  swat3: 'SWAT 3: Close Quarters Battle is a tactical police shooter focused on careful team movement, arrests and close-quarters operations. The helper supports its classic multiplayer networking.',
  road_rash: 'Road Rash mixes motorcycle racing with roadside combat, traffic and aggressive opponents. This profile is intended for the classic Windows multiplayer mode.',
  claw: "Play as Captain Claw, a pirate cat on the hunt for the Amulet of Nine Lives. This profile supports multiplayer in the Windows version.",
  crimson_skies: 'Crimson Skies is an alternate-history arcade flight-combat game featuring heavily armed aircraft and dramatic dogfights. The helper supports its classic DirectPlay multiplayer sessions.',
  mechwarrior3: "MechWarrior 3 puts players in heavyweight BattleMechs with detailed weapon, heat and damage management. Its classic multiplayer sessions use the helper's legacy network profile.",
  mechwarrior4: 'MechWarrior 4: Mercenaries expands BattleMech combat with customizable machines, campaigns and multiplayer battles. The helper provides a dedicated profile for network play.',
  openttd: 'OpenTTD is the open-source transport management game inspired by Transport Tycoon Deluxe. Multiplayer companies build competing or cooperative rail, road, sea and air networks through standard server play.',
  settlers3: 'The Settlers III blends economy management, settlement building and real-time military expansion. The helper supports its classic LAN multiplayer sessions.',
  settlers2_rttr: 'Return to the Roots modernizes The Settlers II: Veni, Vidi, Vici while preserving its classic economy and expansion gameplay. This profile supports multiplayer through the helper.',
  xiii: 'XIII (Classic) is the original cel-shaded 2003 first-person shooter, not the later remake. The helper provides a network profile for its classic PC multiplayer mode.',
};

let config: AppConfig = {
  ...defaultConfig,
  direct_game_executables: {},
  direct_game_arguments: {},
  direct_server_executables: {},
  direct_server_arguments: {},
  direct_server_argument_presets: {},
  direct_server_argument_preset: {},
  direct_use_dedicated_server: {},
  direct_add_hosts_entries: {},
};
let bridgeRunning = false;
let sessionLogEnabled = false;
let screenMirrorState: ScreenMirrorState | null = null;
let sessionTransitioning = false;
let joinRoomBusy = false;
type PcemRoomNameEvent = {
  room_code: string;
  game_name: string;
  app_mode: string;
  received_at_ms: number;
};
let joinedPcemRoom: { code: string; startedAt: number; gameName: string } | null = null;
let lastDirectProfile = defaultConfig.direct_profile;
let lastDirectIpProfile = defaultConfig.direct_profile;
let lastIpxWrapperProfile = Object.entries(directProfiles).find(([, profile]) => profile.protocol === "ipxwrapper")?.[0] || defaultConfig.direct_profile;
let lastDirectRole: DirectRole = defaultConfig.direct_role === "host" ? "host" : "join";
let pendingDirectLaunchRole: DirectRole | null = null;
let matchedDirectRoom: { profileId: string; roomCode: string; dedicated: boolean | null; ports: string } | null = null;
let detectedDedicatedHost: { profileId: string; roomCode: string } | null = null;
const pendingDirectReady = new Set<"udp" | "tcp">();
// 0.6.378 Battlefield Vietnam-only one-shot dedicated-server recovery.
// The generation token cancels a pending watcher whenever the room/tunnel is reset.
let battlefieldVietnamServerWatchGeneration = 0;
let dosboxProfiles: DosboxProfileInfo[] = [];
let dosboxThumbRequestToken = 0;
let relayCatalog: RelayCatalog = {
  ok: true,
  default: "si",
  nodes: {
    si: {
      key: "si",
      name: "Slovenia",
      host: defaultConfig.udp_relay_host,
      relay_url: "https://www.siljo-planet.net/?relay=relay.siljo-planet.net",
      ws_url: defaultConfig.relay_url,
      udp_port: defaultConfig.udp_relay_port,
      port_min: 2300,
      port_max: 2399,
    },
  },
};
let relayCatalogLoaded = false;
let lastUpdateCheck: UpdateCheckResult | null = null;

document.querySelector<HTMLDivElement>("#app")!.innerHTML = `
  <main class="shell">
    <section class="card hero">
      <div class="hero-brand">
        <div class="hero-heading">
          <img id="brandLogo" class="brand-logo" src="/branding/siljo-planet.webp" alt="Siljo Planet" width="150" height="57" />
          <div><p class="eyebrow">www.siljo-planet.net</p><h1>Game Network Helper</h1></div>
        </div>
        <p class="muted">
          Game Network Helper multiplayer 0.7.172 alpha — P2P-first networking with automatic relay fallback for Direct IP UDP/TCP/mixed/DirectPlay, DOSBox IPX/NullModem and IPXWrapper rooms, plus direct-only DOSBox Screen Mirror netplay.
        </p>
      </div>
      <div class="hero-actions">
        <button id="themeToggle" class="secondary small theme-toggle" type="button">☀ Light</button>
        <button id="relayHostPanelBtn" class="secondary small" type="button" aria-haspopup="dialog" hidden>Relay Host</button>
      </div>
    </section>

    <section class="stats" id="bridgeStats">
      <div class="stat-card"><span>Bridge</span><strong id="bridgeState">Stopped</strong></div>
      <div class="stat-card"><span>Peers</span><strong id="peerCount">0</strong></div>
      <div class="stat-card"><span>Path</span><strong id="linkMode">—</strong></div>
      <div class="stat-card"><span id="txLabel">PCem TX</span><strong id="capPackets">0</strong></div>
      <div class="stat-card"><span>Data TX/RX</span><strong><span id="relayTx">0</span>/<span id="relayRx">0</span></strong></div>
      <div class="stat-card"><span>Path RTT</span><strong><span id="relayRtt">0</span> ms</strong></div>
      <div class="stat-card"><span id="rxLabel">PCem RX</span><strong id="injected">0</strong></div>
      <div class="stat-card"><span>Dropped</span><strong id="dropped">0</strong></div>
    </section>

    <section class="grid">
      <div class="card">
        <h2 id="internetGameTitle">Internet game</h2>
        <label>Game connection type
          <select id="appMode">
            <option value="emulator">Emulator Multiplayer</option>
            <option value="direct_game">Direct IP / DirectPlay / Native Windows games</option>
            <option value="ipxwrapper">Windows IPXWrapper games</option>
            <option value="dosbox">DOSBox multiplayer — IPX + NullModem + Screen Mirror</option>
          </select>
        </label>
        <div id="emulatorSettings" class="emulator-select">
          <label>Emulator
            <select id="emulatorProfile">
              <option value="pcem">PCem</option>
              <option value="emulator_mesen">Nintendo Nes</option>
              <option value="emulator_mesen_s">Nintendo Snes</option>
              <option value="emulator_project64">Nintendo 64</option>
              <option value="emulator_dolphin">Nintendo - Gamecube/Wii</option>
              <option value="emulator_kega_fusion">Sega - Genesis / 32X</option>
            </select>
          </label>
          <p id="emulatorSummary" class="hint small-note emulator-summary"></p>
        </div>
        <div class="global-game-search">
          <label for="globalGameSearch">Search games</label>
          <div class="global-game-search-row">
            <input id="globalGameSearch" autocomplete="off" placeholder="Search games and emulators…" />
            <button id="globalGameSearchBtn" class="secondary" type="button">Search</button>
          </div>
          <select id="globalGameSearchResults" class="global-game-search-results" hidden aria-label="Game search results"></select>
          <p class="hint small-note global-game-search-hint">Searches Emulator Multiplayer, Direct IP / DirectPlay / Native, Windows IPXWrapper and all DOSBox profiles together.</p>
        </div>
        <label id="dataTransportField">Packet data transport
          <select id="dataTransport">
            <option value="udp">UDP data plane — recommended</option>
            <option value="websocket">WebSocket binary — fallback</option>
          </select>
        </label>
        <label id="pcemUdpPathField">PCem UDP path
          <select id="pcemUdpPath">
            <option value="p2p">P2P — dynamic full mesh / relay fallback</option>
            <option value="relay">Relay only — use selected relay server</option>
          </select>
        </label>
        <p class="hint small-note" id="pcemUdpPathHint">P2P builds a dynamic full mesh to every room member and uses the selected relay until all direct paths are ready; there is no 4-player hard limit. Relay only disables STUN/hole punching and keeps all PCem frame traffic on the selected relay.</p>
        <label id="relayNodeField" hidden>Relay location
          <select id="relayNode">
            <option value="si">Slovenia</option>
          </select>
        </label>
        <p class="hint small-note" id="relayNodeHint" hidden>Relay list is loaded from Siljo Planet. If it cannot be reached, the current Slovenia relay settings remain in use.</p>
        <label>Room code
          <input id="roomCode" autocomplete="off" maxlength="8" placeholder="Generated automatically" />
        </label>
        <p class="hint small-note">A code is generated automatically for a new host. A joining player enters the host's code here.</p>
        <div class="room-visibility-box">
          <label class="check room-visibility-check"><input type="checkbox" id="roomPublic" checked /> Public room</label>
          <p class="hint small-note">Checked: the room code can be shown in Games Web Lobby and activity. Unchecked: the room stays visible, but the code is shown as <strong>PRIVATE</strong>; share the real code only with invited players.</p>
        </div>
        <label id="gameNameField">Game name
          <input id="gameName" autocomplete="off" maxlength="80" placeholder="[PCEM] Game Name" />
        </label>
        <label id="pcemNetworkModeField">Network mode
          <select id="networkMode">
            <option value="tcp">TCP/IP only</option>
            <option value="both">Both: TCP/IP + IPX</option>
            <option value="ipx">IPX only</option>
          </select>
        </label>
      </div>

      <div class="card game-info-card" id="gameInfoCard" hidden>
        <div class="game-visual" id="gameInfoVisual">
          <img id="gameInfoImage" alt="" hidden />
          <div class="game-visual-placeholder" id="gameInfoPlaceholder" aria-hidden="true">GN</div>
        </div>
        <div class="row compact-row game-info-heading">
          <div>
            <p class="eyebrow">Game info</p>
            <h2 id="gameInfoTitle">Select a game</h2>
          </div>
        </div>
        <p class="game-info-description" id="gameInfoDescription"></p>
        <div class="game-info-badges">
          <span class="game-info-badge" id="gameInfoProtocol">Network profile</span>
          <span class="game-info-badge" id="gameInfoPorts">Ports</span>
          <span class="game-info-badge upnp-off-badge" id="gameInfoUpnp" hidden>⚠ UPnP: OFF</span>
        </div>
        <div class="game-info-footer">
          <button id="gameHelpBtn" class="secondary" type="button">Help / Forum ↗</button>
          <button id="pcGamingWikiBtn" class="secondary" type="button">PCGamingWiki ↗</button>
          <button id="engineModBtn" class="secondary" type="button" hidden>Engine / Mod ↗</button>
          <button id="chairloaderBtn" class="secondary" type="button" hidden>Chairloader ↗</button>
          <button id="melonloaderBtn" class="secondary" type="button" hidden>MelonLoader ↗</button>
          <button id="extraGameLinkBtn" class="secondary" type="button" hidden>More ↗</button>
          <button id="storeBtn" class="secondary" type="button" disabled>Retail</button>
        </div>
      </div>

      <div class="card wide dosbox-card" id="dosboxCard" hidden>
        <div class="row compact-row">
          <div>
            <p class="eyebrow">DOSBox multiplayer</p>
            <h2>DOSBox network launcher</h2>
          </div>
          <span class="mode-tag good">IPX + NullModem P2P / relay</span>
        </div>

        <div class="dosbox-profile-controls">
          <label>Game
            <select id="dosboxProfile"></select>
          </label>
        </div>

        <label>DOSBox folder</label>
        <div class="path-row">
          <input id="dosboxRoot" autocomplete="off" placeholder="D:\DosBox" />
          <button id="browseDosboxRootBtn" class="secondary" type="button">Browse</button>
        </div>
        <div class="button-row dosbox-action-row">
          <button id="installDosboxProfilesBtn" class="secondary" type="button">Add DOSBox profiles</button>
        </div>
        <label class="check"><input type="checkbox" id="launchDosboxGame" checked /> Launch selected DOSBox game automatically after Host/Join</label>
        <p class="hint small-note">GNH handles network setup and starts DOSBox directly. Close the HOST DOSBox window to close its room.</p>
        <div class="info-box" id="screenMirrorUpnpBox" hidden>
          <label class="check"><input id="screenMirrorUpnpEnabled" type="checkbox" /> Open Screen Mirror HOST ports with UPnP</label>
          <span>Optional, off by default. Maps only this HOST's input UDP and video TCP ports; JOIN never opens ports. If unavailable, keep the working manual forwarding. DOSBox IPX/NullModem and IPXWrapper use P2P/relay and do not need fixed game-port mappings.</span>
        </div>
        <p class="hint small-note" id="dosboxProfilePathHint">Missing embedded profiles are copied automatically to <code>&lt;DOSBox&gt;\start\cfg</code>. Existing .ini files are never overwritten automatically.</p>
      </div>

      <div class="card" id="pcemConnectionCard">
        <div class="row compact-row">
          <h2>PCem connection</h2>
          <span class="mode-tag good" id="backendBadge">Network adapter</span>
        </div>
        <label>How PCem connects to the helper
          <select id="bridgeBackend">
            <option value="pcap">Network adapter</option>
            <option value="localhost">Localhost wpcap.dll — isolated / no Npcap</option>
          </select>
        </label>

        <label>PCem.exe path</label>
        <div class="path-row">
          <input id="pcemPath" autocomplete="off" />
          <button id="browsePcemBtn" class="secondary">Browse</button>
        </div>

        <label class="check"><input type="checkbox" id="launchPcem" /> Launch PCem when hosting/joining</label>
        <button id="launchBtn" class="secondary">Launch PCem</button>

        <p class="hint small-note mode-separation">
          The PCem connection and Internet transport are independent. Both PCem connection modes can use Direct UDP or the WebSocket fallback.
        </p>
      </div>

      <div class="card wide backend-card" id="pcemBackendCard">
        <div id="localhostSettings">
          <div class="row compact-row">
            <div>
              <p class="eyebrow">Isolated localhost connection</p>
              <h2>Localhost wpcap.dll bridge</h2>
            </div>
            <span class="mode-tag caution">Automatic DLL install</span>
          </div>

          <div class="port-grid">
            <label>Helper UDP RX port <input id="helperUdpPort" type="number" min="1" max="65535" /></label>
            <label>PCem UDP RX port <input id="pcemUdpPort" type="number" min="1" max="65535" /></label>
          </div>

          <div class="info-grid">
            <div class="info-box">
              <strong>PCem adapter</strong>
              <span>Select <em>Siljo Planet Relay (localhost)</em> inside PCem.</span>
            </div>
            <div class="info-box">
              <strong>Required DLL</strong>
              <span>The portable file is <code>siljo-wpcap-x86.dll</code>; the helper installs it next to <code>PCem.exe</code> under the required name <code>wpcap.dll</code>.</span>
            </div>
            <div class="info-box">
              <strong>No physical adapter</strong>
              <span>Physical network adapters, TAP and direct LAN capture are bypassed.</span>
            </div>
          </div>

          <p class="hint">Broadcast, multicast, ARP, IPX and game-discovery frames are preserved. This mode bypasses physical capture, but Internet traffic still uses the selected Siljo relay transport. Launch PCem from this helper; it installs the staged DLL and passes the localhost ports automatically.</p>
        </div>

        <div id="legacyPcapCard" hidden>
          <div class="row compact-row">
            <div>
              <h2>Network adapter bridge</h2>
            </div>
            <button id="refreshAdaptersBtn" class="secondary small">Refresh adapters</button>
          </div>

          <div class="warning-box">
            Choose the same network adapter here and in PCem's PCAP/NE2000 settings. The helper sends PCem network traffic through the Internet room.
          </div>

          <label>Adapter used by PCem PCAP/NE2000
            <select id="adapterName">
              <option value="">Refresh and select an adapter</option>
            </select>
          </label>

          <div class="ip-grid">
            <label>Your PCem guest IP <input id="pcemIp" autocomplete="off" placeholder="10.77.0.10" /></label>
            <label>Peer PCem guest IP <input id="peerIp" autocomplete="off" placeholder="optional / legacy 2-player guard" /></label>
          </div>

          <div class="info-grid compact-info-grid">
            <div class="info-box">
              <strong>Automatic packet handling</strong>
              <span>IPv4, ARP and IPX/SPX 0x8137 are enabled automatically according to the selected network mode.</span>
            </div>
            <div class="info-box">
              <strong>Advanced settings</strong>
              <span>Capture, forwarding and injection switches remain available in <code>config.json</code> for diagnostics.</span>
            </div>
          </div>

          <p class="hint">Both players should select the adapter used by PCem. When testing two PCs on the same home network, use the Localhost wpcap.dll mode to avoid receiving the same game packet both directly over LAN and again through the relay.</p>
        </div>
      </div>

      <div class="card wide direct-game-card" id="directGameCard" hidden>
        <div class="row compact-row">
          <div>
            <p class="eyebrow" id="windowsGameEyebrow">GNH 0.7.172 · Direct IP / DirectPlay / Native</p>
            <h2 id="windowsGameTitle">Direct IP / DirectPlay / Native Windows games</h2>
          </div>
          <span class="mode-tag good" id="directRoleBadge">JOIN</span>
        </div>

        <div class="direct-grid">
          <label>Game profile
            <select id="directProfile"></select>
          </label>
          <label id="quakeModeField" hidden>Quake protocol
            <select id="quakeMode">
              <option value="netquake">NetQuake — UDP 26000</option>
              <option value="quakeworld">QuakeWorld / ezQuake — UDP 27500</option>
            </select>
          </label>
          <label>Edit settings
            <select id="directRole">
              <option value="host">HOST</option>
              <option value="join">JOIN</option>
            </select>
          </label>
          <label id="directPortsField"><span id="directPortsLabel">UDP game port(s)</span>
            <input id="directUdpPorts" autocomplete="off" placeholder="27960 or 7777,7778" />
          </label>
          <div class="connection-box">
            <span>JOIN target / in-game address</span>
            <strong id="directConnectAddress">127.0.0.1:40000</strong>
          </div>
        </div>

        <div id="chatOverlaySettings" class="chat-overlay-settings" hidden>
          <label class="chat-overlay-toggle"><input id="chatOverlayEnabled" type="checkbox" /> Use chat</label>
          <label>Chat name <input id="chatOverlayNick" maxlength="20" autocomplete="nickname" placeholder="Your chat name" /></label>
          <p class="hint">Included with GNH · room <strong id="chatOverlayRoom">assigned on Host/Join</strong> · Ctrl+Shift+Space to type, Enter to send, Escape to return to the game.</p>
        </div>

        <div class="info-grid">
          <div class="info-box">
            <strong>Host</strong>
            <span>Click Host room to use your HOST settings and create a room.</span>
          </div>
          <div class="info-box">
            <strong>Joining player</strong>
            <span>Click Join room and enter the code. GNH selects the game and uses your JOIN settings.</span>
          </div>
          <div class="info-box">
            <strong>Current scope</strong>
            <span>GNH 0.7.172 alpha uses lobby/rendezvous first, then moves supported game traffic to direct player-to-player paths. Direct IP, DirectPlay, DOSBox IPX/NullModem and Windows IPXWrapper keep the existing relay as automatic fallback. DOSBox Screen Mirror profiles are direct HOST connections only and never use the relay.</span>
          </div>
        </div>

        <div id="directProfileNotice" class="profile-notice" role="note" hidden>
          <strong id="profileNoticeTitle">Before you start</strong>
          <span id="profileNoticeText"></span>
        </div>
        <p class="hint" id="directProfileNote"></p>

        <label class="check direct-launch-option"><input type="checkbox" id="launchDirectGame" checked /> <span id="directLaunchLabel">Launch selected game automatically</span></label>

        <div class="info-box hosts-warning" id="upnpAutoMappingBox">
          <strong>Router UPnP port mapping (optional)</strong>
          <label class="check"><input type="checkbox" id="directUpnpEnabled" /> Automatically open this game's ports with UPnP when Host/Join starts</label>
          <span id="upnpAutoMappingHint">Disabled by default. The helper relay does not require UPnP; enable it only when you explicitly want router port mappings for this game.</span>
        </div>

        <div class="info-box hosts-warning upnp-warning" id="upnpWarning" hidden>
          <strong>⚠ Router UPnP: OFF</strong>
          <span>Keep UPnP disabled on your modem/router for this game. The helper also locks its automatic UPnP option OFF for this profile because legacy session discovery can otherwise advertise the wrong WAN address.</span>
        </div>

        <div class="settings-panel firewall-panel">
          <div class="row compact-row">
            <div>
              <p class="eyebrow">Windows Defender Firewall</p>
              <h2>Firewall preflight</h2>
            </div>
            <span class="mode-tag caution" id="firewallBadge">Not checked</span>
          </div>

          <p class="hint small-note">
            Select the game's executable once. The path is remembered separately for every profile. Firewall checks and repairs run only from the two buttons in this panel; Host/Join never changes Windows Firewall automatically.
          </p>

          <div class="program-config-row">
            <div class="program-path-block">
              <label id="programExeLabel">Game executable</label>
              <div class="path-row">
                <input id="directGameExe" autocomplete="off" placeholder="Select the game's .exe" />
                <button id="browseGameExeBtn" class="secondary">Browse game</button>
              </div>
            </div>
            <label class="program-args-block"><span id="directGameArgumentsLabel">Game launch arguments (optional)</span>
              <input id="directGameArguments" autocomplete="off" placeholder="Example: connect {connect}" />
            </label>
          </div>
          <p class="hint small-note" id="gameArgumentsHint">Arguments are remembered per profile. Tokens: {connect}, {room}, {role}.</p>

          <div class="program-config-row" id="directIsoField" hidden>
            <div class="program-path-block">
              <label>Game CD / ISO image</label>
              <div class="path-row">
                <input id="directIsoPath" autocomplete="off" placeholder="Select the game's .iso file" />
                <button id="browseIsoBtn" class="secondary">Browse ISO</button>
              </div>
              <p class="hint small-note" id="directIsoHint">The helper mounts this ISO with Windows before launching the game.</p>
            </div>
          </div>

          <div id="dedicatedServerField" hidden>
            <label class="check" id="useDedicatedServerField"><input type="checkbox" id="useDedicatedServer" /> <span id="dedicatedModeLabel">Use dedicated server mode</span></label>
            <p class="hint small-note" id="dedicatedRoomModeHint" hidden></p>
            <div class="program-config-row" id="dedicatedServerProgramRow">
              <div class="program-path-block">
                <label>Dedicated server executable or launcher (optional)</label>
                <div class="path-row">
                  <input id="directServerExe" autocomplete="off" placeholder="Select the server .exe, .bat, .cmd or .jar" />
                  <button id="browseServerExeBtn" class="secondary">Browse server</button>
                </div>
              </div>
              <div class="program-args-block server-argument-column"><label for="directServerArguments">Server launch arguments (optional)</label>
                <input id="directServerArguments" autocomplete="off" placeholder="Example: -ip 127.0.0.1 -port 26901 +exec server.cfg" />
              </div>
            </div>
            <div class="button-row" id="minecraftOptionsRow" hidden><button type="button" id="minecraftOptionsBtn" class="secondary">Server options &amp; administrators</button></div>
            <p class="hint small-note" id="dedicatedServerHint"></p>
            <p class="hint small-note" id="dedicatedServerArgumentsHint">Save named argument presets for this game with +. Select one before starting the server.</p>
          </div>

          <div class="button-row firewall-actions">
            <button id="checkFirewallBtn" class="secondary">Check firewall</button>
            <button id="repairFirewallBtn">Check and repair (UAC)</button>
            <button id="serverListBtn" class="secondary" type="button" hidden>Add server list</button>
            <button id="patchHostsBtn" class="secondary" type="button" hidden>Add to host</button>
            <button id="addGtaServerBtn" class="secondary" type="button" hidden>Add server files</button>
            <button id="ggc2PatchBtn" class="secondary" type="button" hidden>Patch LAN module</button>
            <button id="extraPatchBtn" class="secondary" type="button" hidden>Patch</button>
            <button id="longbow2PatchBtn" class="secondary" type="button" hidden title="Apply low-ping and helicopter update patches">Patch</button>
          </div>

          <p class="firewall-summary" id="firewallSummary">
            Normal Windows installations usually need only the standard “Allow access” prompt. This repair is for missing rules, old BLOCK entries and systems whose outbound policy is set to Block.
          </p>
        </div>
      </div>

      <div class="card wide" id="updatesCard">
        <div class="row compact-row">
          <div>
            <p class="eyebrow">Installer updates</p>
            <h2>Game Network Helper updates</h2>
          </div>
          <span class="mode-tag caution" id="updateBadge">Not checked</span>
        </div>
        <p class="hint small-note">
          GNH checks an HTTPS manifest. Click Download &amp; install to verify and run the setup program. Your settings are preserved; Windows may ask for administrator approval. The installer restarts GNH when finished.
        </p>
        <label class="check"><input type="checkbox" id="updateCheckOnStartup" checked /> Check for GNH updates automatically on startup</label>
        <label>Update manifest URL
          <input id="updateManifestUrl" autocomplete="off" spellcheck="false" placeholder="https://www.siljo-planet.net/gnh/update-installer.json" />
        </label>
        <div class="button-row">
          <button id="checkUpdateBtn" class="secondary" type="button">Check now</button>
          <button id="installUpdateBtn" type="button" disabled>Download &amp; install</button>
        </div>
        <p class="firewall-summary" id="updateStatusText">Current: GNH 0.7.172 · Latest: not checked</p>
        <p class="hint small-note" id="updateNotes" hidden></p>
      </div>

      <div class="card wide">
        <h2>Actions</h2>
        <p class="status-pill warn action-status" id="status" role="status" aria-live="polite">Starting...</p>
        <div class="button-row">
          <button id="saveBtn">Save config</button>
          <button id="startBridgeBtn">Start Rust bridge</button>
          <button id="stopBridgeBtn" class="secondary">Stop bridge</button>
          <button id="hostBtn">Host room</button>
          <button id="joinBtn">Join room</button>
          <button id="copyLogBtn" class="secondary">Copy log</button>
          <button id="discordSupportBtn" class="secondary" type="button">Discord</button>
        </div>
        <label class="check"><input type="checkbox" id="loggingEnabled" checked aria-controls="log" /> Enable logs</label>
        <p id="sessionLogPath" class="hint small-note" aria-live="polite"></p>
        <pre id="log"></pre>
      </div>
    </section>
  </main>

  <div id="busyOverlay" class="busy-overlay" hidden role="status" aria-live="polite" aria-busy="true">
    <div class="busy-overlay-card">
      <div class="busy-spinner" aria-hidden="true"></div>
      <strong id="busyOverlayTitle">Please wait</strong>
      <span id="busyOverlayMessage">Checking Windows Firewall…</span>
    </div>
  </div>

  <dialog id="hostRoomDialog" class="room-dialog">
    <form method="dialog">
      <p class="eyebrow">Host room</p>
      <h2>Share this room code</h2>
      <p class="muted" id="hostRoomVisibilityHint">Give this code to the joining player. The tunnel and game start only after you continue.</p>
      <div class="room-code-display" id="hostRoomCodeDisplay">------</div>
      <div class="button-row room-dialog-actions">
        <button type="button" class="secondary" id="copyHostRoomCodeBtn">Copy code</button>
        <button value="cancel" class="secondary">Cancel</button>
        <button value="continue">Continue and start</button>
      </div>
    </form>
  </dialog>

  <dialog id="joinRoomDialog" class="room-dialog">
    <form method="dialog">
      <p class="eyebrow">Join room</p>
      <h2>Enter the host room code</h2>
      <label>Room code
        <input id="joinRoomCodeInput" autocomplete="off" maxlength="8" placeholder="ABC234" />
      </label>
      <p class="dialog-error" id="joinRoomCodeError" hidden>Enter a six-character room code or terraria.</p>
      <div class="button-row room-dialog-actions">
        <button value="cancel" class="secondary">Cancel</button>
        <button type="button" id="confirmJoinRoomBtn">Join and start</button>
      </div>
    </form>
  </dialog>
`;

initAppearance();
void initRelayHostPanel();

const el = {
  status: document.querySelector<HTMLDivElement>("#status")!,
  bridgeStats: document.querySelector<HTMLElement>("#bridgeStats")!,
  internetGameTitle: document.querySelector<HTMLElement>("#internetGameTitle")!,
  bridgeState: document.querySelector<HTMLElement>("#bridgeState")!,
  peerCount: document.querySelector<HTMLElement>("#peerCount")!,
  linkMode: document.querySelector<HTMLElement>("#linkMode")!,
  capPackets: document.querySelector<HTMLElement>("#capPackets")!,
  relayTx: document.querySelector<HTMLElement>("#relayTx")!,
  relayRx: document.querySelector<HTMLElement>("#relayRx")!,
  relayRtt: document.querySelector<HTMLElement>("#relayRtt")!,
  injected: document.querySelector<HTMLElement>("#injected")!,
  dropped: document.querySelector<HTMLElement>("#dropped")!,
  txLabel: document.querySelector<HTMLElement>("#txLabel")!,
  rxLabel: document.querySelector<HTMLElement>("#rxLabel")!,
  appMode: document.querySelector<HTMLSelectElement>("#appMode")!,
  emulatorSettings: document.querySelector<HTMLDivElement>("#emulatorSettings")!,
  emulatorProfile: document.querySelector<HTMLSelectElement>("#emulatorProfile")!,
  emulatorSummary: document.querySelector<HTMLParagraphElement>("#emulatorSummary")!,
  screenMirrorUpnpBox: document.querySelector<HTMLDivElement>("#screenMirrorUpnpBox")!,
  screenMirrorUpnpEnabled: document.querySelector<HTMLInputElement>("#screenMirrorUpnpEnabled")!,
  globalGameSearch: document.querySelector<HTMLInputElement>("#globalGameSearch")!,
  globalGameSearchBtn: document.querySelector<HTMLButtonElement>("#globalGameSearchBtn")!,
  globalGameSearchResults: document.querySelector<HTMLSelectElement>("#globalGameSearchResults")!,
  dataTransportField: document.querySelector<HTMLLabelElement>("#dataTransportField")!,
  dataTransport: document.querySelector<HTMLSelectElement>("#dataTransport")!,
  pcemUdpPathField: document.querySelector<HTMLLabelElement>("#pcemUdpPathField")!,
  pcemUdpPath: document.querySelector<HTMLSelectElement>("#pcemUdpPath")!,
  pcemUdpPathHint: document.querySelector<HTMLElement>("#pcemUdpPathHint")!,
  relayNodeField: document.querySelector<HTMLLabelElement>("#relayNodeField")!,
  relayNode: document.querySelector<HTMLSelectElement>("#relayNode")!,
  relayNodeHint: document.querySelector<HTMLElement>("#relayNodeHint")!,
  roomCode: document.querySelector<HTMLInputElement>("#roomCode")!,
  gameNameField: document.querySelector<HTMLLabelElement>("#gameNameField")!,
  gameName: document.querySelector<HTMLInputElement>("#gameName")!,
  roomPublic: document.querySelector<HTMLInputElement>("#roomPublic")!,
  networkMode: document.querySelector<HTMLSelectElement>("#networkMode")!,
  pcemNetworkModeField: document.querySelector<HTMLLabelElement>("#pcemNetworkModeField")!,
  bridgeBackend: document.querySelector<HTMLSelectElement>("#bridgeBackend")!,
  backendBadge: document.querySelector<HTMLSpanElement>("#backendBadge")!,
  pcemConnectionCard: document.querySelector<HTMLDivElement>("#pcemConnectionCard")!,
  pcemBackendCard: document.querySelector<HTMLDivElement>("#pcemBackendCard")!,
  directGameCard: document.querySelector<HTMLDivElement>("#directGameCard")!,
  windowsGameEyebrow: document.querySelector<HTMLElement>("#windowsGameEyebrow")!,
  windowsGameTitle: document.querySelector<HTMLElement>("#windowsGameTitle")!,
  dosboxCard: document.querySelector<HTMLDivElement>("#dosboxCard")!,
  dosboxProfile: document.querySelector<HTMLSelectElement>("#dosboxProfile")!,
  dosboxRoot: document.querySelector<HTMLInputElement>("#dosboxRoot")!,
  browseDosboxRootBtn: document.querySelector<HTMLButtonElement>("#browseDosboxRootBtn")!,
  installDosboxProfilesBtn: document.querySelector<HTMLButtonElement>("#installDosboxProfilesBtn")!,
  launchDosboxGame: document.querySelector<HTMLInputElement>("#launchDosboxGame")!,
  dosboxProfilePathHint: document.querySelector<HTMLElement>("#dosboxProfilePathHint")!,
  gameInfoCard: document.querySelector<HTMLDivElement>("#gameInfoCard")!,
  gameInfoVisual: document.querySelector<HTMLElement>("#gameInfoVisual")!,
  gameInfoImage: document.querySelector<HTMLImageElement>("#gameInfoImage")!,
  gameInfoPlaceholder: document.querySelector<HTMLDivElement>("#gameInfoPlaceholder")!,
  gameInfoTitle: document.querySelector<HTMLElement>("#gameInfoTitle")!,
  gameInfoDescription: document.querySelector<HTMLElement>("#gameInfoDescription")!,
  gameInfoProtocol: document.querySelector<HTMLSpanElement>("#gameInfoProtocol")!,
  gameInfoPorts: document.querySelector<HTMLSpanElement>("#gameInfoPorts")!,
  gameInfoUpnp: document.querySelector<HTMLSpanElement>("#gameInfoUpnp")!,
  pcGamingWikiBtn: document.querySelector<HTMLButtonElement>("#pcGamingWikiBtn")!,
  gameHelpBtn: document.querySelector<HTMLButtonElement>("#gameHelpBtn")!,
  engineModBtn: document.querySelector<HTMLButtonElement>("#engineModBtn")!,
  serverListBtn: document.querySelector<HTMLButtonElement>("#serverListBtn")!,
  storeBtn: document.querySelector<HTMLButtonElement>("#storeBtn")!,
  patchHostsBtn: document.querySelector<HTMLButtonElement>("#patchHostsBtn")!,
  addGtaServerBtn: document.querySelector<HTMLButtonElement>("#addGtaServerBtn")!,
  ggc2PatchBtn: document.querySelector<HTMLButtonElement>("#ggc2PatchBtn")!,
  extraPatchBtn: document.querySelector<HTMLButtonElement>("#extraPatchBtn")!,
  longbow2PatchBtn: document.querySelector<HTMLButtonElement>("#longbow2PatchBtn")!,
  chairloaderBtn: document.querySelector<HTMLButtonElement>("#chairloaderBtn")!,
  melonloaderBtn: document.querySelector<HTMLButtonElement>("#melonloaderBtn")!,
  extraGameLinkBtn: document.querySelector<HTMLButtonElement>("#extraGameLinkBtn")!,
  directProfile: document.querySelector<HTMLSelectElement>("#directProfile")!,
  chatOverlaySettings: document.querySelector<HTMLDivElement>("#chatOverlaySettings")!,
  chatOverlayEnabled: document.querySelector<HTMLInputElement>("#chatOverlayEnabled")!,
  chatOverlayNick: document.querySelector<HTMLInputElement>("#chatOverlayNick")!,
  chatOverlayRoom: document.querySelector<HTMLElement>("#chatOverlayRoom")!,
  quakeModeField: document.querySelector<HTMLLabelElement>("#quakeModeField")!,
  quakeMode: document.querySelector<HTMLSelectElement>("#quakeMode")!,
  directRole: document.querySelector<HTMLSelectElement>("#directRole")!,
  directRoleBadge: document.querySelector<HTMLSpanElement>("#directRoleBadge")!,
  directPortsLabel: document.querySelector<HTMLElement>("#directPortsLabel")!,
  directUdpPorts: document.querySelector<HTMLInputElement>("#directUdpPorts")!,
  directConnectAddress: document.querySelector<HTMLElement>("#directConnectAddress")!,
  directProfileNotice: document.querySelector<HTMLElement>("#directProfileNotice")!,
  profileNoticeTitle: document.querySelector<HTMLElement>("#profileNoticeTitle")!,
  profileNoticeText: document.querySelector<HTMLElement>("#profileNoticeText")!,
  directProfileNote: document.querySelector<HTMLElement>("#directProfileNote")!,
  launchDirectGame: document.querySelector<HTMLInputElement>("#launchDirectGame")!,
  directLaunchLabel: document.querySelector<HTMLElement>("#directLaunchLabel")!,
  upnpAutoMappingBox: document.querySelector<HTMLDivElement>("#upnpAutoMappingBox")!,
  directUpnpEnabled: document.querySelector<HTMLInputElement>("#directUpnpEnabled")!,
  upnpAutoMappingHint: document.querySelector<HTMLSpanElement>("#upnpAutoMappingHint")!,
  upnpWarning: document.querySelector<HTMLDivElement>("#upnpWarning")!,
  directGameExe: document.querySelector<HTMLInputElement>("#directGameExe")!,
  directGameArguments: document.querySelector<HTMLInputElement>("#directGameArguments")!,
  directGameArgumentsLabel: document.querySelector<HTMLElement>("#directGameArgumentsLabel")!,
  gameArgumentsHint: document.querySelector<HTMLElement>("#gameArgumentsHint")!,
  browseGameExeBtn: document.querySelector<HTMLButtonElement>("#browseGameExeBtn")!,
  directIsoField: document.querySelector<HTMLDivElement>("#directIsoField")!,
  directIsoPath: document.querySelector<HTMLInputElement>("#directIsoPath")!,
  directIsoHint: document.querySelector<HTMLElement>("#directIsoHint")!,
  browseIsoBtn: document.querySelector<HTMLButtonElement>("#browseIsoBtn")!,
  minecraftOptionsRow: document.querySelector<HTMLElement>("#minecraftOptionsRow")!,
  dedicatedServerField: document.querySelector<HTMLDivElement>("#dedicatedServerField")!,
  useDedicatedServerField: document.querySelector<HTMLElement>("#useDedicatedServerField")!,
  useDedicatedServer: document.querySelector<HTMLInputElement>("#useDedicatedServer")!,
  dedicatedModeLabel: document.querySelector<HTMLElement>("#dedicatedModeLabel")!,
  dedicatedRoomModeHint: document.querySelector<HTMLElement>("#dedicatedRoomModeHint")!,
  dedicatedServerProgramRow: document.querySelector<HTMLDivElement>("#dedicatedServerProgramRow")!,
  directServerExe: document.querySelector<HTMLInputElement>("#directServerExe")!,
  browseServerExeBtn: document.querySelector<HTMLButtonElement>("#browseServerExeBtn")!,
  directServerArguments: document.querySelector<HTMLInputElement>("#directServerArguments")!,
  dedicatedServerHint: document.querySelector<HTMLElement>("#dedicatedServerHint")!,
  dedicatedServerArgumentsHint: document.querySelector<HTMLElement>("#dedicatedServerArgumentsHint")!,
  checkFirewallBtn: document.querySelector<HTMLButtonElement>("#checkFirewallBtn")!,
  repairFirewallBtn: document.querySelector<HTMLButtonElement>("#repairFirewallBtn")!,
  busyOverlay: document.querySelector<HTMLDivElement>("#busyOverlay")!,
  busyOverlayTitle: document.querySelector<HTMLElement>("#busyOverlayTitle")!,
  busyOverlayMessage: document.querySelector<HTMLElement>("#busyOverlayMessage")!,
  firewallBadge: document.querySelector<HTMLSpanElement>("#firewallBadge")!,
  firewallSummary: document.querySelector<HTMLElement>("#firewallSummary")!,
  pcemPath: document.querySelector<HTMLInputElement>("#pcemPath")!,
  helperUdpPort: document.querySelector<HTMLInputElement>("#helperUdpPort")!,
  pcemUdpPort: document.querySelector<HTMLInputElement>("#pcemUdpPort")!,
  localhostSettings: document.querySelector<HTMLDivElement>("#localhostSettings")!,
  legacyPcapCard: document.querySelector<HTMLDivElement>("#legacyPcapCard")!,
  browsePcemBtn: document.querySelector<HTMLButtonElement>("#browsePcemBtn")!,
  launchPcem: document.querySelector<HTMLInputElement>("#launchPcem")!,
  launchBtn: document.querySelector<HTMLButtonElement>("#launchBtn")!,
  adapterName: document.querySelector<HTMLSelectElement>("#adapterName")!,
  pcemIp: document.querySelector<HTMLInputElement>("#pcemIp")!,
  peerIp: document.querySelector<HTMLInputElement>("#peerIp")!,
  refreshAdaptersBtn: document.querySelector<HTMLButtonElement>("#refreshAdaptersBtn")!,
  updateCheckOnStartup: document.querySelector<HTMLInputElement>("#updateCheckOnStartup")!,
  updateManifestUrl: document.querySelector<HTMLInputElement>("#updateManifestUrl")!,
  updateBadge: document.querySelector<HTMLSpanElement>("#updateBadge")!,
  updateStatusText: document.querySelector<HTMLElement>("#updateStatusText")!,
  updateNotes: document.querySelector<HTMLElement>("#updateNotes")!,
  checkUpdateBtn: document.querySelector<HTMLButtonElement>("#checkUpdateBtn")!,
  installUpdateBtn: document.querySelector<HTMLButtonElement>("#installUpdateBtn")!,
  saveBtn: document.querySelector<HTMLButtonElement>("#saveBtn")!,
  startBridgeBtn: document.querySelector<HTMLButtonElement>("#startBridgeBtn")!,
  stopBridgeBtn: document.querySelector<HTMLButtonElement>("#stopBridgeBtn")!,
  hostBtn: document.querySelector<HTMLButtonElement>("#hostBtn")!,
  joinBtn: document.querySelector<HTMLButtonElement>("#joinBtn")!,
  copyLogBtn: document.querySelector<HTMLButtonElement>("#copyLogBtn")!,
  loggingEnabled: document.querySelector<HTMLInputElement>("#loggingEnabled")!,
  sessionLogPath: document.querySelector<HTMLElement>("#sessionLogPath")!,
  hostRoomDialog: document.querySelector<HTMLDialogElement>("#hostRoomDialog")!,
  hostRoomCodeDisplay: document.querySelector<HTMLElement>("#hostRoomCodeDisplay")!,
  hostRoomVisibilityHint: document.querySelector<HTMLElement>("#hostRoomVisibilityHint")!,
  copyHostRoomCodeBtn: document.querySelector<HTMLButtonElement>("#copyHostRoomCodeBtn")!,
  joinRoomDialog: document.querySelector<HTMLDialogElement>("#joinRoomDialog")!,
  joinRoomCodeInput: document.querySelector<HTMLInputElement>("#joinRoomCodeInput")!,
  joinRoomCodeError: document.querySelector<HTMLElement>("#joinRoomCodeError")!,
  confirmJoinRoomBtn: document.querySelector<HTMLButtonElement>("#confirmJoinRoomBtn")!,
  log: document.querySelector<HTMLPreElement>("#log")!,
};

let busyOverlayDepth = 0;

function showBusyOverlay(message: string, title = "Please wait") {
  busyOverlayDepth += 1;
  el.busyOverlayTitle.textContent = title;
  el.busyOverlayMessage.textContent = message;
  el.busyOverlay.hidden = false;
  document.body.classList.add("busy-active");
}

function hideBusyOverlay() {
  busyOverlayDepth = Math.max(0, busyOverlayDepth - 1);
  if (busyOverlayDepth === 0) {
    el.busyOverlay.hidden = true;
    document.body.classList.remove("busy-active");
  }
}

const gameVisualCache = new Map<string, GameVisual | null>();
let gameVisualRequestToken = 0;

function gameInitials(name: string): string {
  const words = name
    .replace(/[^A-Za-z0-9@]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return "GN";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

function gameProtocolLabel(profile: DirectProfile): string {
  if (profile.protocol === "ipxwrapper") return "IPXWrapper";
  if (profile.protocol === "native") return "Native online / LAN";
  if (profile.protocol === "native_room") return "Native online / LAN + GNH room";
  if (profile.protocol === "directplay") return "DirectPlay";
  if (profile.protocol === "mixed") return "TCP + UDP";
  return profile.protocol.toUpperCase();
}

function shortProfileDescription(profileId: string, profile: DirectProfile): string {
  const curated = gameDescriptions[profileId];
  if (curated) return curated;
  return `${profile.name} has a dedicated Game Network Helper profile for classic multiplayer. Network mode and ports are shown below.`;
}

const emulatorDescriptions: Record<string, string> = {
  pcem: "PCem recreates classic IBM-compatible PCs, from early home and office machines to later DOS and Windows gaming systems. Its hardware emulation includes period CPUs, graphics cards, sound cards and network adapters.",
  emulator_mesen: "Mesen is a Nintendo Entertainment System and Famicom emulator focused on accuracy. It includes save states, video filters, debugging tools and netplay for supported NES games.",
  emulator_mesen_s: "Mesen-S emulates the Super Nintendo and Super Famicom, including supported cartridge enhancement chips. It offers save states, graphical filters, debugging tools and network multiplayer.",
  emulator_project64: "Project64 is a Nintendo 64 emulator with configurable graphics, audio and controller plugins. Its plugin system lets players tailor compatibility and controls; the AQZ input plugin adds netplay.",
  emulator_dolphin: "Dolphin emulates Nintendo GameCube and Wii games with support for higher resolutions, custom controller layouts and graphical enhancements. Its NetPlay feature supports multiplayer in compatible games.",
  emulator_kega_fusion: "Kega Fusion EX continues the Fusion emulator family for classic Sega systems, including Mega Drive/Genesis and 32X. It brings these consoles together with configurable audio, video and controller options.",
};

const pcGamingWikiUrls: Record<string, string> = {
  cnc_generals_zero_hour_remastered: "https://www.pcgamingwiki.com/wiki/Command_%26_Conquer:_Generals",
  soldat: "https://www.pcgamingwiki.com/wiki/Soldat",
  red_alert3: "https://www.pcgamingwiki.com/wiki/Command_%26_Conquer:_Red_Alert_3",
  midnight_club_la: "https://en.wikipedia.org/wiki/Midnight_Club:_Los_Angeles",
  openkeeper: "https://www.pcgamingwiki.com/wiki/Dungeon_Keeper_2",
  borderlands_pre_sequel: "https://www.pcgamingwiki.com/wiki/Borderlands:_The_Pre-Sequel",
  borderlands: "https://www.pcgamingwiki.com/wiki/Borderlands",
  borderlands_2: "https://www.pcgamingwiki.com/wiki/Borderlands_2",
  borderlands_3: "https://www.pcgamingwiki.com/wiki/Borderlands_3",
  silent_hill: "https://en.wikipedia.org/wiki/Silent_Hill_(video_game)",
  jazzpunk: "https://www.pcgamingwiki.com/wiki/Jazzpunk",
  mega_man_x: "https://en.wikipedia.org/wiki/Mega_Man_X",
  house_of_the_dead_2: "https://en.wikipedia.org/wiki/The_House_of_the_Dead_2",
  cruisinusa: "https://en.wikipedia.org/wiki/Cruis%27n_USA",
  diablo_first_person: "https://www.pcgamingwiki.com/wiki/Diablo",
  thug2_coop: "https://www.pcgamingwiki.com/wiki/Tony_Hawk%27s_Underground_2",
  penumbra_black_plague: "https://www.pcgamingwiki.com/wiki/Penumbra:_Black_Plague",
  penumbra_requiem: "https://www.pcgamingwiki.com/wiki/Penumbra:_Black_Plague",
  gothic3_coop: "https://www.pcgamingwiki.com/wiki/Gothic_3",
  subnautica_nitrox: "https://www.pcgamingwiki.com/wiki/Subnautica",
  the_long_dark: "https://www.pcgamingwiki.com/wiki/The_Long_Dark",
  stardew_valley: "https://www.pcgamingwiki.com/wiki/Stardew_Valley",
  longbow2: "https://www.pcgamingwiki.com/wiki/Jane%27s_Longbow_2",
  penumbra_overture: "https://www.pcgamingwiki.com/wiki/Penumbra:_Overture",
  thief2_metal_age: "https://www.pcgamingwiki.com/wiki/Thief_II:_The_Metal_Age",
  gothic_coop: "https://www.pcgamingwiki.com/wiki/Gothic",
  gothic2_coop: "https://www.pcgamingwiki.com/wiki/Gothic_II",
  prey_2017_coop: "https://www.pcgamingwiki.com/wiki/Prey_(2017)",
  zed_online: "https://www.pcgamingwiki.com/wiki/Z",
  stunt_rally: "https://www.pcgamingwiki.com/wiki/Stunt_Rally",
  revolt_rvgl: "https://www.pcgamingwiki.com/wiki/Re-Volt",
  wargus: "https://www.pcgamingwiki.com/wiki/Warcraft_II:_Battle.net_Edition",
  openclonk: "https://www.pcgamingwiki.com/wiki/OpenClonk",

  minecraft_java: "https://www.pcgamingwiki.com/wiki/Minecraft",
  atomic_bomberman_andrei_ace: "https://www.pcgamingwiki.com/wiki/Atomic_Bomberman",
  atomic_bomberman_elraro: "https://www.pcgamingwiki.com/wiki/Atomic_Bomberman",
  open_atomic_bomberman_97: "https://www.pcgamingwiki.com/wiki/Atomic_Bomberman",

  skyrim_together_reborn: "https://www.pcgamingwiki.com/wiki/The_Elder_Scrolls_V:_Skyrim_Special_Edition",

  darkwood: "https://www.pcgamingwiki.com/wiki/Darkwood",

  timeshift: "https://www.pcgamingwiki.com/wiki/TimeShift",

  hidden_dangerous: "https://www.pcgamingwiki.com/wiki/Hidden_%26_Dangerous",
  cultures2: "https://www.pcgamingwiki.com/wiki/Cultures_2:_The_Gates_of_Asgard",
  alien_nations: "https://www.pcgamingwiki.com/wiki/Alien_Nations",
  gforce: "https://www.pcgamingwiki.com/wiki/G-Force",
  hidden_dangerous2: "https://www.pcgamingwiki.com/wiki/Hidden_%26_Dangerous_2",
  amnesia_dark_descent: "https://www.pcgamingwiki.com/wiki/Amnesia:_The_Dark_Descent",
  jericho: "https://www.pcgamingwiki.com/wiki/Clive_Barker%27s_Jericho",
  crysis: "https://www.pcgamingwiki.com/wiki/Crysis",

  bmw_m3_challenge: "https://www.pcgamingwiki.com/wiki/BMW_M3_Challenge",
  zero_ad: "https://www.pcgamingwiki.com/wiki/0_A.D.",
  juiced: "https://www.pcgamingwiki.com/wiki/Juiced",
  fear2: "https://www.pcgamingwiki.com/wiki/F.E.A.R._2:_Project_Origin",
  daikatana: "https://www.pcgamingwiki.com/wiki/Daikatana",
  delta_force_bhd_coop: "https://www.pcgamingwiki.com/wiki/Delta_Force:_Black_Hawk_Down",
  delta_force_bhd: "https://www.pcgamingwiki.com/wiki/Delta_Force:_Black_Hawk_Down",
  midnight_club2: "https://www.pcgamingwiki.com/wiki/Midnight_Club_II",
  toca_race_driver2: "https://www.pcgamingwiki.com/wiki/TOCA_Race_Driver_2",
  toca_race_driver3: "https://www.pcgamingwiki.com/wiki/TOCA_Race_Driver_3",
  vampire_redemption: "https://www.pcgamingwiki.com/wiki/Vampire:_The_Masquerade_-_Redemption",
  dark_angael: "https://www.pcgamingwiki.com/wiki/Dark_Ang%C3%A6l",
  kknd2_krossfire: "https://www.pcgamingwiki.com/wiki/Krush_Kill_%27N_Destroy_2:_Krossfire",

  terraria: "https://www.pcgamingwiki.com/wiki/Terraria",
  worms_world_party_remastered: "https://www.pcgamingwiki.com/wiki/Worms_World_Party_Remastered",
  road_rash_30th_anniversary: "https://www.pcgamingwiki.com/wiki/Road_Rash_(1995)",
  rise_of_the_triad_ludicrous: "https://www.pcgamingwiki.com/wiki/Rise_of_the_Triad:_Ludicrous_Edition",
  sin_gold: "https://www.pcgamingwiki.com/wiki/SiN",
  sin_reloaded: "https://www.pcgamingwiki.com/wiki/SiN_Reloaded",
  blood_refreshed_supply: "https://www.pcgamingwiki.com/wiki/Blood:_Refreshed_Supply",
  turok2_remastered: "https://www.pcgamingwiki.com/wiki/Turok_2:_Seeds_of_Evil",
  outlaws_remastered: "https://www.pcgamingwiki.com/wiki/Outlaws_%2B_Handful_of_Missions:_Remaster",
  emulator_mesen: "https://github.com/SourMesen/Mesen/blob/master/Docs/content/tools/_index.md",
  emulator_mesen_s: "https://github.com/SourMesen/Mesen-S/blob/master/Docs/content/tools/_index.md",
  emulator_project64: "https://www.play64.com/netplay-plugin/",
  emulator_dolphin: "https://dolphin-emu.org/docs/guides/netplay-guide/",
  emulator_kega_fusion: "https://github.com/hazem-abdelghani/Kega-Fusion-EX",

  jazz_jackrabbit_2: "https://www.pcgamingwiki.com/wiki/Jazz_Jackrabbit_2",
  black_and_white_ultimate: "https://www.pcgamingwiki.com/wiki/Black_%26_White",
  keeperfx: "https://www.pcgamingwiki.com/wiki/Dungeon_Keeper",
  devilutionx: "https://www.pcgamingwiki.com/wiki/Diablo",
  morrowind_tes3mp: "https://www.pcgamingwiki.com/wiki/The_Elder_Scrolls_III:_Morrowind",
  call_of_juarez_bound_in_blood: "https://www.pcgamingwiki.com/wiki/Call_of_Juarez:_Bound_in_Blood",
  call_of_juarez: "https://www.pcgamingwiki.com/wiki/Call_of_Juarez",
  brothers_in_arms_earned_in_blood: "https://www.pcgamingwiki.com/wiki/Brothers_in_Arms:_Earned_in_Blood",
  sm64coopdx: "https://www.pcgamingwiki.com/wiki/Super_Mario_64_(Coop_Deluxe)",
  srb2: "https://www.pcgamingwiki.com/wiki/Sonic_Robo_Blast_2",
  insane: "https://www.pcgamingwiki.com/wiki/Insane",
  settlers4: "https://www.pcgamingwiki.com/wiki/The_Settlers_IV",
  gta_3_gtac: "https://www.pcgamingwiki.com/wiki/Grand_Theft_Auto_III",
  gta_vice_city_gtac: "https://www.pcgamingwiki.com/wiki/Grand_Theft_Auto:_Vice_City",
  gta_san_andreas_gtac: "https://www.pcgamingwiki.com/wiki/Grand_Theft_Auto:_San_Andreas",
  gta_4_gtac: "https://www.pcgamingwiki.com/wiki/Grand_Theft_Auto_IV",
  empire_earth_aoc: "https://www.pcgamingwiki.com/wiki/Empire_Earth",
  aliens_vs_predator_1999: "https://www.pcgamingwiki.com/wiki/Aliens_versus_Predator",
  blood2: "https://www.pcgamingwiki.com/wiki/Blood_II:_The_Chosen",
  blood2_nightmare: "https://www.pcgamingwiki.com/wiki/Blood_II:_The_Chosen",
  carmageddon_tdr2000: "https://www.pcgamingwiki.com/wiki/Carmageddon_TDR_2000",
  claw: "https://www.pcgamingwiki.com/wiki/Claw",
  cnc_generals: "https://www.pcgamingwiki.com/wiki/Command_%26_Conquer:_Generals",
  cnc_generals_zero_hour: "https://www.pcgamingwiki.com/wiki/Command_%26_Conquer:_Generals",
  codename_eagle: "https://www.pcgamingwiki.com/wiki/Codename:_Eagle",
  flatout2: "https://www.pcgamingwiki.com/wiki/FlatOut_2",
  myth3: "https://www.pcgamingwiki.com/wiki/Myth_III:_The_Wolf_Age",
  wheel_of_time: "https://www.pcgamingwiki.com/wiki/The_Wheel_of_Time",
  red_alert2: "https://www.pcgamingwiki.com/wiki/Command_%26_Conquer:_Red_Alert_2",
  red_alert2_yuri: "https://www.pcgamingwiki.com/wiki/Command_%26_Conquer:_Red_Alert_2",
  dungeon_keeper: "https://www.pcgamingwiki.com/wiki/Dungeon_Keeper",
  dungeon_keeper_deeper_dungeons: "https://www.pcgamingwiki.com/wiki/Dungeon_Keeper",
  f1_97: "https://www.pcgamingwiki.com/wiki/Formula_One_97",
  fifa_98: "https://www.pcgamingwiki.com/wiki/FIFA:_Road_to_World_Cup_98",
  lords_of_magic_se: "https://www.pcgamingwiki.com/wiki/Lords_of_Magic",
  star_wars_episode_i_racer: "https://www.pcgamingwiki.com/wiki/Star_Wars_Episode_I:_Racer",
  worms_2_plus: "https://www.pcgamingwiki.com/wiki/Worms_2",
  sega_touring_car: "https://www.pcgamingwiki.com/wiki/Sega_Touring_Car_Championship",
  daytona_usa_deluxe: "https://www.pcgamingwiki.com/wiki/Daytona_USA:_Deluxe",
  hyperblade: "https://www.pcgamingwiki.com/wiki/HyperBlade",
  star_trek_away_team: "https://www.pcgamingwiki.com/wiki/Star_Trek:_Away_Team",
  forsaken: "https://www.pcgamingwiki.com/wiki/Forsaken",
  hexen2: "https://www.pcgamingwiki.com/wiki/Hexen_II",
  hexen2_portals: "https://www.pcgamingwiki.com/wiki/Hexen_II",
  interstate76: "https://www.pcgamingwiki.com/wiki/Interstate_%2776",
  interstate76_nitro: "https://www.pcgamingwiki.com/wiki/Interstate_%2776",
  mohaa: "https://www.pcgamingwiki.com/wiki/Medal_of_Honor:_Allied_Assault",
  medal_of_honor_spearhead: "https://www.pcgamingwiki.com/wiki/Medal_of_Honor:_Allied_Assault",
  medal_of_honor_breakthrough: "https://www.pcgamingwiki.com/wiki/Medal_of_Honor:_Allied_Assault",
  speed_demons: "https://www.pcgamingwiki.com/wiki/Speed_Demons_(1999)",
  postal: "https://www.pcgamingwiki.com/wiki/Postal",
  jedi_academy: "https://www.pcgamingwiki.com/wiki/Star_Wars:_Jedi_Knight_-_Jedi_Academy",
  jedi_knight_mots: "https://www.pcgamingwiki.com/wiki/Star_Wars:_Jedi_Knight_-_Mysteries_of_the_Sith",
  star_wars_gb: "https://www.pcgamingwiki.com/wiki/Star_Wars:_Galactic_Battlegrounds",
  star_wars_gb_clone_campaigns: "https://www.pcgamingwiki.com/wiki/Star_Wars:_Galactic_Battlegrounds",
  starcraft: "https://www.pcgamingwiki.com/wiki/StarCraft",
  tribes2: "https://www.pcgamingwiki.com/wiki/Tribes_2",
  guns_gore_cannoli_2: "https://www.pcgamingwiki.com/wiki/Guns%2C_Gore_%26_Cannoli_2",
  swat4_stetchkov_syndicate: "https://www.pcgamingwiki.com/wiki/SWAT_4",
  far_cry: "https://www.pcgamingwiki.com/wiki/Far_Cry",
  far_cry_2: "https://www.pcgamingwiki.com/wiki/Far_Cry_2",
  painkiller_black: "https://www.pcgamingwiki.com/wiki/Painkiller",
  sacred_gold: "https://www.pcgamingwiki.com/wiki/Sacred",
  sacred_2_gold: "https://www.pcgamingwiki.com/wiki/Sacred_2%3A_Fallen_Angel",
  swat3: "https://www.pcgamingwiki.com/wiki/SWAT_3:_Close_Quarters_Battle",
  settlers2_rttr: "https://www.pcgamingwiki.com/wiki/The_Settlers_II:_Veni,_Vidi,_Vici",
  openttd: "https://www.pcgamingwiki.com/wiki/OpenTTD",
  ut99: "https://www.pcgamingwiki.com/wiki/Unreal_Tournament",
  xiii: "https://www.pcgamingwiki.com/wiki/XIII",
  nfs_rivals: "https://www.pcgamingwiki.com/wiki/Need_for_Speed_Rivals",
  atomic_bomberman_fan_remake: "https://www.pcgamingwiki.com/wiki/Atomic_Bomberman",
  battle_city: "https://en.wikipedia.org/wiki/Battle_City",
  knights_and_merchants: "https://www.pcgamingwiki.com/wiki/Knights_and_Merchants",
  rollercoaster_tycoon_2: "https://www.pcgamingwiki.com/wiki/RollerCoaster_Tycoon_2",
  simcity_4: "https://www.pcgamingwiki.com/wiki/SimCity_4",
  simpsons_hit_and_run: "https://www.pcgamingwiki.com/wiki/The_Simpsons:_Hit_%26_Run",
  lego_racers_steponit: "https://www.pcgamingwiki.com/wiki/Lego_Racers",
};

const pcGamingWikiSearchNames: Record<string, string> = {
  half_life: "Half-Life",
  half_life_blue_shift: "Half-Life: Blue Shift",
  half_life_opposing_force: "Half-Life: Opposing Force",
  outlaws: "Outlaws",
  quake2: "Quake II",
  rtcw: "Wolfenstein - Return to Castle",
  tribes: "Starsiege: Tribes",
  wolf_et: "Wolfenstein: Enemy Territory",
};

function pcGamingWikiUrl(profileId: string, profile: DirectProfile): string {
  const directUrl = pcGamingWikiUrls[profileId];
  if (directUrl) return directUrl;
  const searchName = pcGamingWikiSearchNames[profileId] || profile.name;
  return `https://www.pcgamingwiki.com/w/index.php?search=${encodeURIComponent(searchName)}`;
}

const dosboxPcGamingWikiUrls: Record<string, string> = {
  abuse: "https://www.pcgamingwiki.com/wiki/Abuse",
  adcop: "https://bootleggames.fandom.com/wiki/A.D._Cop",
  alientrilogy: "https://www.pcgamingwiki.com/wiki/Alien_Trilogy",
  armoredfist2: "https://www.pcgamingwiki.com/wiki/Armored_Fist_3",
  assaultrigs: "https://www.pcgamingwiki.com/wiki/Assault_Rigs",
  baldies: "https://www.pcgamingwiki.com/wiki/Baldies",
  bedlam2: "https://www.mobygames.com/game/41201/bedlam-2-absolute-bedlam/",
  bigredracing: "https://www.pcgamingwiki.com/wiki/Big_Red_Racing",
  blood: "https://www.pcgamingwiki.com/wiki/Blood",
  blood_cp: "https://www.pcgamingwiki.com/wiki/Blood",
  mc1: "https://www.pcgamingwiki.com/wiki/Magic_Carpet",
  mc2: "https://www.pcgamingwiki.com/wiki/Magic_Carpet_2:_The_Netherworlds",
  carma: "https://www.pcgamingwiki.com/wiki/Carmageddon",
  chasm: "https://www.pcgamingwiki.com/wiki/Chasm:_The_Rift",
  comanche3: "https://www.pcgamingwiki.com/wiki/Comanche_3",
  conquestnewworld: "https://www.pcgamingwiki.com/wiki/Conquest_of_the_New_World",
  constructor: "https://www.pcgamingwiki.com/wiki/Constructor",
  deathrally: "https://www.pcgamingwiki.com/wiki/Death_Rally",
  descent1: "https://www.pcgamingwiki.com/wiki/Descent",
  descent2: "https://www.pcgamingwiki.com/wiki/Descent_II",
  doom1: "https://www.pcgamingwiki.com/wiki/Doom",
  doom2: "https://www.pcgamingwiki.com/wiki/Doom_II",
  duke3d: "https://www.pcgamingwiki.com/wiki/Duke_Nukem_3D",
  eradicator: "https://www.pcgamingwiki.com/wiki/Eradicator",
  extremeassault: "https://www.pcgamingwiki.com/wiki/Extreme_Assault",
  fatalracing: "https://www.pcgamingwiki.com/wiki/Fatal_Racing",
  fifa97: "https://www.pcgamingwiki.com/wiki/FIFA_97",
  gta: "https://www.pcgamingwiki.com/wiki/Grand_Theft_Auto",
  gtal61: "https://www.pcgamingwiki.com/wiki/Grand_Theft_Auto",
  gtal69: "https://www.pcgamingwiki.com/wiki/Grand_Theft_Auto",
  heretic: "https://www.pcgamingwiki.com/wiki/Heretic",
  hexen: "https://www.pcgamingwiki.com/wiki/Hexen:_Beyond_Heretic",
  hexen_deathkings: "https://www.pcgamingwiki.com/wiki/Hexen:_Deathkings_of_the_Dark_Citadel",
  jagged_deadly: "https://www.pcgamingwiki.com/wiki/Jagged_Alliance:_Deadly_Games",
  kknd: "https://www.pcgamingwiki.com/wiki/Krush_Kill_%27N_Destroy",
  lastrites: "https://www.pcgamingwiki.com/wiki/Last_Rites",
  manofwar: "https://www.pcgamingwiki.com/wiki/Man_of_War",
  massdestruction: "https://www.pcgamingwiki.com/wiki/Mass_Destruction",
  mk3: "https://www.pcgamingwiki.com/wiki/Mortal_Kombat_3",
  nam: "https://www.pcgamingwiki.com/wiki/NAM",
  nascar2: "https://www.pcgamingwiki.com/wiki/NASCAR_Racing_2",
  nbalive97: "https://en.wikipedia.org/wiki/NBA_Live_97",
  nhl97: "https://www.pcgamingwiki.com/wiki/NHL_97",
  omf2097: "https://www.pcgamingwiki.com/wiki/One_Must_Fall_2097",
  powerslave: "https://www.pcgamingwiki.com/wiki/PowerSlave",
  prostgp98: "https://www.mobygames.com/game/20599/prost-grand-prix-1998/",
  qracrally: "https://www.pcgamingwiki.com/wiki/Network_Q_RAC_Rally_Championship",
  racemania: "https://giantbomb.com/wiki/Games/Race_Mania",
  redneck: "https://www.pcgamingwiki.com/wiki/Redneck_Rampage",
  redneck_ridesagain: "https://www.pcgamingwiki.com/wiki/Redneck_Rampage_Rides_Again",
  redneck_route66: "https://www.pcgamingwiki.com/wiki/Redneck_Rampage:_Suckin%27_Grits_on_Route_66",
  riseotri: "https://www.pcgamingwiki.com/wiki/Rise_of_the_Triad",
  screamer1: "https://www.pcgamingwiki.com/wiki/Screamer",
  screamer2: "https://www.pcgamingwiki.com/wiki/Screamer_2",
  screamerrally: "https://www.pcgamingwiki.com/wiki/Screamer_Rally",
  spacejam: "https://www.pcgamingwiki.com/wiki/Space_Jam",
  striker96: "https://www.pcgamingwiki.com/wiki/Striker",
  strife: "https://www.pcgamingwiki.com/wiki/Strife",
  sw: "https://www.pcgamingwiki.com/wiki/Shadow_Warrior_(1997)",
  syndicatewars: "https://www.pcgamingwiki.com/wiki/Syndicate_Wars",
  tekwar: "https://www.pcgamingwiki.com/wiki/TekWar",
  terminatorskynet: "https://www.pcgamingwiki.com/wiki/The_Terminator:_SkyNET",
  themehospital: "https://www.pcgamingwiki.com/wiki/Theme_Hospital",
  ttd: "https://www.pcgamingwiki.com/wiki/Transport_Tycoon_Deluxe",
  tyrian2: "https://www.pcgamingwiki.com/wiki/Tyrian",
  warinc: "https://en.wikipedia.org/wiki/War_Inc.",
  witchaven1: "https://www.pcgamingwiki.com/wiki/Witchaven",
  witchaven2: "https://www.pcgamingwiki.com/wiki/Witchaven_II:_Blood_Vengeance",
  worldwiderally: "https://www.mobygames.com/game/2545/world-wide-rally/",
  worms: "https://www.pcgamingwiki.com/wiki/Worms",
  worms_reinforcements: "https://www.pcgamingwiki.com/wiki/Worms_Reinforcements",
  ww2gi: "https://www.pcgamingwiki.com/wiki/World_War_II_GI",
  xcar: "https://www.pcgamingwiki.com/wiki/XCar:_Experimental_Racing",
  xs_ipx: "https://www.pcgamingwiki.com/wiki/XS",
  z_ipx: "https://www.pcgamingwiki.com/wiki/Z",
  nfsse: "https://www.pcgamingwiki.com/wiki/The_Need_for_Speed",
  whacky: "https://www.pcgamingwiki.com/wiki/Wacky_Wheels",
  uw: "https://en.wikipedia.org/wiki/Unlimited_Warriors",
  fifa96: "https://www.pcgamingwiki.com/wiki/FIFA_Soccer_96",
  dd1: "https://www.pcgamingwiki.com/wiki/Destruction_Derby",
  dd2: "https://www.pcgamingwiki.com/wiki/Destruction_Derby_2",
  deluxe_ski_jump_2: "https://www.pcgamingwiki.com/wiki/Deluxe_Ski_Jump_2",
  fifa_international_soccer: "https://www.pcgamingwiki.com/wiki/FIFA_International_Soccer",
  international_tennis_open: "https://en.wikipedia.org/wiki/International_Tennis_Open",
  nba_jam_te: "https://www.pcgamingwiki.com/wiki/NBA_Jam_Tournament_Edition",
  rise_of_robots: "https://www.pcgamingwiki.com/wiki/Rise_of_the_Robots",
  super_off_road_ironman: "https://www.pcgamingwiki.com/wiki/Ivan_%27Ironman%27_Stewart%27s_Super_Off_Road",
};

function dosboxPcGamingWikiUrl(profile: DosboxProfileInfo): string {
  return dosboxPcGamingWikiUrls[profile.key]
    || `https://www.pcgamingwiki.com/w/index.php?search=${encodeURIComponent(profile.name)}`;
}

function dosboxReferenceLabel(url: string): string {
  try {
    const host = new URL(url).hostname.toLocaleLowerCase();
    if (host.includes("pcgamingwiki.com")) return "PCGamingWiki ↗";
    if (host.includes("mobygames.com")) return "MobyGames ↗";
    if (host.includes("wikipedia.org")) return "Wikipedia ↗";
    if (host.includes("giantbomb.com")) return "Giant Bomb ↗";
    if (host.includes("fandom.com")) return "BootlegGames Wiki ↗";
  } catch {
    // Keep a neutral label for malformed or future custom URLs.
  }
  return "Game page ↗";
}

type GameStoreLink = { label: string; url: string };

const retailStoreLink: GameStoreLink = { label: "Retail", url: "" };

const directEngineModLinks: Record<string, GameStoreLink> = {
  cnc_generals_zero_hour_remastered: { label: "Remastered", url: "https://commandcenter.uk/zero-hour-remastered" },
  red_alert3: { label: "RedAlert3World", url: "https://github.com/MahBoiDeveloper/RedAlert3World" },
  midnight_club_la: { label: "LARecomp", url: "https://github.com/mzzvxm/larecomp" },
  claw: { label: "Claw mods", url: "https://captainclaw.net/en/downloads.html" },
  guns_gore_cannoli_2: { label: "LAN Module", url: "https://github.com/ggc2-lan-dev/ggc2-lanmodule" },
  nfs2: { label: "NFSIISE", url: "https://github.com/zaps166/NFSIISE" },
  nfs3: { label: "Modern Patch", url: "https://veg.by/en/projects/nfs3/" },
  nfs_high_stakes: { label: "Modern Patch", url: "https://veg.by/en/projects/nfs4/" },
  nfs_porsche: { label: "Verok's Patch", url: "https://community.pcgamingwiki.com/files/file/2708-veroks-verokster-need-for-speed-v-porsche-unleashed-patch-v106/" },
  nfs_underground: { label: "NFSU Server", url: "https://github.com/HarpyWar/nfsuserver" },
  nolf: { label: "Modernizer", url: "https://haekb.itch.io/nolf-modernizer" },
  nolf2: { label: "Modernizer", url: "https://haekb.itch.io/nolf2-modernizer" },
  quake3: { label: "ioquake3", url: "https://ioquake3.org/" },
  silent_hill: {"label": "Silent Hill United", "url": "https://github.com/Depmify/Silent-Hill-United-Public"},
  jazzpunk: {"label": "Jazzpunk Co-op", "url": "https://github.com/KonnektorHUN1/jazzpunk-coop"},
  mega_man_x: {"label": "MegaManXSNESRecomp", "url": "https://github.com/mstan/MegaManXSNESRecomp"},
  house_of_the_dead_2: {"label": "hotd2-re", "url": "https://github.com/GitFist/hotd2-re"},
  cruisinusa: {"label": "Mod download", "url": "https://www.youtube.com/watch?v=b881Xk0a6Oc"},
  diablo_first_person: {"label":"Diablo First Person","url":"https://drelvak.pages.dev/diablo-first-person/"},
  thug2_coop: {"label":"THUG2 Co-op","url":"https://github.com/LeftGamer1/thug2-coop"},
  penumbra_black_plague: {"label":"Penumbra Co-op","url":"https://github.com/QuasiInteractive/penumbra-blackplague-coop"},
  penumbra_requiem: {"label":"Penumbra Co-op","url":"https://github.com/QuasiInteractive/penumbra-blackplague-coop"},
  gothic3_coop: {"label":"G3 Together","url":"https://github.com/GGM1k3y23/g3-together"},
  subnautica_nitrox: {"label": "Nitrox", "url": "https://github.com/SubnauticaNitrox/Nitrox"},
  the_long_dark: {"label": "Sky Co-op", "url": "https://github.com/RED1cat/SkyCoopInstaller"},
  openkeeper: {label:"OpenKeeper", url:"https://github.com/tonihele/OpenKeeper"},
  longbow2: {"label": "Longbow2x64", "url": "https://github.com/amalahama/Longbow2x64-Release"},
  penumbra_overture: {"label": "Co-op mod", "url": "https://github.com/QuasiInteractive/penumbra-overture-coop"},
  thief2_metal_age: {"label": "T2Fix / NewDark", "url": "https://github.com/Xanfre/T2Fix"},
  gothic_coop: {"label": "Co-op mod", "url": "https://github.com/Gothic-Workshop/GothicCoop"},
  gothic2_coop: {"label": "Co-op mod", "url": "https://github.com/Gothic-Workshop/GothicCoop"},
  prey_2017_coop: { label: "Co-op mod", url: "https://github.com/x0rp01s0n/prey-coop/releases/tag/v0.2.3-protocol247" },
  zed_online: {label:"Official project", url:"https://sourceforge.net/projects/zedonline/"},
  stunt_rally: {label:"Official project", url:"https://github.com/stuntrally/stuntrally3"},
  revolt_rvgl: {label:"Official project", url:"https://rvgl.org/"},
  wargus: {label:"Official project", url:"https://github.com/wargus/wargus"},
  openclonk: {label:"Official project", url:"https://www.openclonk.org/"},

  atomic_bomberman_andrei_ace: {"label": "Andrei-Ace", "url": "https://github.com/andrei-ace/atomic_bomberman"},
  atomic_bomberman_elraro: {"label": "Elraro", "url": "https://github.com/elraro/atomic-bomberman"},
  open_atomic_bomberman_97: {"label": "Open Bomberman", "url": "https://github.com/egerion/open-atomic-bomberman-97"},

  skyrim_together_reborn: { label: "Co-op mod", url: "https://www.nexusmods.com/skyrimspecialedition/mods/69993" },

  darkwood: { label: "Co-op mod", url: "https://www.nexusmods.com/darkwood/mods/36" },

  timeshift: { label: "Co-op mod", url: "https://github.com/dolbaras/timeshift-coop" },

  delta_force_bhd_coop: { label: "Co-op mod", url: "https://www.moddb.com/mods/delta-force-black-hawk-down-co-op-campaign-mod" },
  alien_nations: {"label": "R2P launcher", "url": "https://www.moddb.com/mods/alien-nations-r2p-launcher/downloads/alien-nations-r2p-launcher"},
  gforce: {"label": "Co-op mod", "url": "https://github.com/werasik2aa/G-FORCE-COOP-MOD"},
  amnesia_dark_descent: {"label": "Co-op mod", "url": "https://github.com/bogdanspbm/amnesia-the-dark-descent-coop"},
  jericho: {"label": "Co-op mod", "url": "https://github.com/dolbaras/jericho-coop"},
  crysis: {"label": "Co-op mod", "url": "https://github.com/SeniorStackOverflow/crysis-coop"},

  black_and_white_ultimate: { label: "Ultimate", url: "https://www.bwgame.net/downloads/black-white-ultimate.1460/" },
  keeperfx: { label: "KeeperFX", url: "https://keeperfx.net/" },
  devilutionx: { label: "DevilutionX", url: "https://github.com/diasurgical/devilutionx" },
  morrowind_tes3mp: { label: "TES3MP", url: "https://github.com/TES3MP/TES3MP/releases" },
  gta_3_gtac: { label: "GTA Connected", url: "https://gtaconnected.com/" },
  gta_vice_city_gtac: { label: "GTA Connected", url: "https://gtaconnected.com/" },
  gta_san_andreas_gtac: { label: "GTA Connected", url: "https://gtaconnected.com/" },
  gta_4_gtac: { label: "GTA Connected", url: "https://gtaconnected.com/" },
  cnc_generals: { label: "GenPatcher", url: "https://legi.cc/genpatcher/" },
  cnc_generals_zero_hour: { label: "GenPatcher", url: "https://legi.cc/genpatcher/" },
  forsaken: { label: "ForsakenX", url: "https://github.com/ForsakenX/forsaken/releases" },
  half_life: { label: "Xash3D FWGS", url: "https://github.com/fwgs/xash3d-fwgs" },
  half_life_blue_shift: { label: "Xash3D FWGS", url: "https://github.com/fwgs/xash3d-fwgs" },
  half_life_opposing_force: { label: "Xash3D FWGS", url: "https://github.com/fwgs/xash3d-fwgs" },
  mohaa: { label: "OpenMoHAA", url: "https://www.openmohaa.org/" },
  medal_of_honor_spearhead: { label: "OpenMoHAA", url: "https://www.openmohaa.org/" },
  medal_of_honor_breakthrough: { label: "OpenMoHAA", url: "https://www.openmohaa.org/" },
  quake: { label: "ezQuake", url: "https://ezquake.com/" },
  quake2: { label: "Yamagi Quake II", url: "https://www.yamagi.org/quake2/" },
  rtcw: { label: "ioRTCW", url: "https://github.com/iortcw/iortcw" },
  tribes: { label: "PlayT1", url: "https://playt1.com/" },
  tribes2: { label: "PlayT2", url: "https://playt2.com/" },
  swat3: { label: "SWAT 3 Last Resort", url: "https://www.swat3lastresort.org/" },
  openttd: { label: "OpenTTD", url: "https://www.openttd.org/" },
  wolf_et: { label: "ET: Legacy", url: "https://www.etlegacy.com/" },
  worms_2_plus: { label: "W2-Plus", url: "https://github.com/Carlmundo/W2-Plus" },
  nfs_rivals: { label: "TurboRivals", url: "https://github.com/Turbotoster7/TurboRivals" },
  atomic_bomberman_fan_remake: { label: "GoldenCode", url: "https://www.goldencode.de/" },
  battle_city: { label: "Battle City Multiplayer", url: "https://pdcl.itch.io/battle-city-multiplayer" },
  knights_and_merchants: { label: "KaM Remake", url: "https://www.kamremake.com/" },
  rollercoaster_tycoon_2: { label: "OpenRCT2", url: "https://openrct2.io/" },
  simcity_4: { label: "SC4MP", url: "https://www.sc4mp.org/" },
  simpsons_hit_and_run: { label: "SHAR MP Server", url: "https://modbakery.donutteam.com/projects/view/124" },
  lego_racers_steponit: { label: "Step On It", url: "https://navigatorsharp.itch.io/steponit" },
};

const extraGameLinks: Record<string, GameStoreLink> = {
  nfs_porsche: { label: "SilentPatch", url: "https://silentsblog.com/mods/need-for-speed-porsche-unleashed/" },
  guns_gore_cannoli_2: { label: "BepInEx", url: "https://github.com/BepInEx/BepInEx" },
  nolf2: { label: "Multiplayer 1.3", url: "https://community.pcgamingwiki.com/files/file/701-no-one-lives-forever-2-multiplayer-for-nolf-2-package_online_1_3/" },
  "gothic3_coop": {
    "label": "Parallel Universe Patch",
    "url": "https://www.moddb.com/downloads/gothic-3-parallel-universe-patch-v101"
  }
};

function setExtraGameLinkButton(profileId: string) {
  const link = extraGameLinks[profileId];
  const visible = isWindowsGameMode() && Boolean(link);
  el.extraGameLinkBtn.hidden = !visible;
  el.extraGameLinkBtn.disabled = !visible;
  el.extraGameLinkBtn.textContent = visible ? `${link.label} ↗` : "More ↗";
}

function setMelonLoaderButton(profileId: string) {
  el.melonloaderBtn.hidden = !isWindowsGameMode() || profileId !== "the_long_dark";
}

function setEngineModButton(link: GameStoreLink | null) {
  setMelonLoaderButton("");
  setExtraGameLinkButton("");
  el.patchHostsBtn.hidden = true;
  el.addGtaServerBtn.hidden = true;
  el.ggc2PatchBtn.hidden = true;
  el.extraPatchBtn.hidden = true;
  el.longbow2PatchBtn.hidden = true;
  el.chairloaderBtn.hidden = true;
  const visible = Boolean(link?.url);
  el.engineModBtn.hidden = !visible;
  el.engineModBtn.dataset.url = link?.url || "";
  el.engineModBtn.textContent = visible ? `${link!.label} ↗` : "Engine / Mod ↗";
  el.engineModBtn.title = visible ? `Open ${link!.label} engine/mod page` : "";
}

function setServerListButton(profileId: string) {
  const visible = profileId === "interstate76" || profileId === "interstate76_nitro";
  el.serverListBtn.hidden = !visible;
  el.serverListBtn.disabled = !visible;
  el.serverListBtn.title = visible
    ? "Install the helper's embedded Interstate server list into the selected game folder. Existing files are backed up first."
    : "";
}

// Only link the classic release, or a current package that explicitly includes the
// classic/original game. If that cannot be verified, keep the neutral Retail button.
const directStoreLinks: Record<string, GameStoreLink> = {
  cnc_generals_zero_hour_remastered: { label: "Steam", url: "https://store.steampowered.com/app/2229870/Command_Conquer_Generals/" },
  red_alert3: { label: "Steam", url: "https://store.steampowered.com/app/17480/Command_Conquer_Red_Alert_3/" },
  midnight_club_la: { label: "Rockstar", url: "https://www.rockstargames.com/games/midnightclubla" },
  soldat: { label: "Website", url: "https://www.soldat.pl/en/" },
  opensoldat: { label: "GitHub", url: "https://github.com/opensoldat/opensoldat" },
  borderlands_pre_sequel: { label: "Steam", url: "https://store.steampowered.com/app/261640/Borderlands_The_PreSequel/" },
  borderlands: { label: "Steam", url: "https://store.steampowered.com/app/729040/Borderlands_Game_of_the_Year_Enhanced/" },
  borderlands_2: { label: "Steam", url: "https://store.steampowered.com/app/49520/Borderlands_2/" },
  borderlands_3: { label: "Steam", url: "https://store.steampowered.com/app/397540/Borderlands_3/" },
  silent_hill: retailStoreLink,
  jazzpunk: {"label":"GOG","url":"https://www.gog.com/en/game/jazzpunk"},
  mega_man_x: retailStoreLink,
  house_of_the_dead_2: retailStoreLink,
  cruisinusa: retailStoreLink,
  diablo_first_person: {"label":"GOG","url":"https://www.gog.com/en/game/diablo"},
  thug2_coop: retailStoreLink,
  penumbra_black_plague: {"label":"GOG","url":"https://www.gog.com/en/game/the_penumbra_collection"},
  penumbra_requiem: {"label":"GOG","url":"https://www.gog.com/en/game/the_penumbra_collection"},
  gothic3_coop: {"label":"GOG","url":"https://www.gog.com/en/game/gothic_3"},
  subnautica_nitrox: {"label": "Steam", "url": "https://store.steampowered.com/app/264710/Subnautica/"},
  the_long_dark: {"label": "Steam", "url": "https://store.steampowered.com/app/305620/The_Long_Dark/"},
  stardew_valley: { label: "GOG", url: "https://www.gog.com/en/game/stardew_valley" },
  longbow2: retailStoreLink,
  penumbra_overture: {"label": "GOG", "url": "https://www.gog.com/en/game/the_penumbra_collection"},
  thief2_metal_age: {"label": "GOG", "url": "https://www.gog.com/en/game/thief_2_the_metal_age"},
  gothic_coop: {"label": "GOG", "url": "https://www.gog.com/en/game/gothic"},
  gothic2_coop: {"label": "GOG", "url": "https://www.gog.com/en/game/gothic_2_gold_edition"},
  prey_2017_coop: { label: "GOG", url: "https://www.gog.com/en/game/prey" },
  revolt_rvgl: {label:"GOG",url:"https://www.gog.com/en/game/revolt"},
  openttd: {label:"GOG",url:"https://www.gog.com/en/game/transport_tycoon_deluxe"},
  wargus: {label:"Battle.net",url:"https://us.shop.battle.net/en-us/product/warcraft-2-battle-net-edition"},
  warcraft2_bne: {label:"Battle.net",url:"https://us.shop.battle.net/en-us/product/warcraft-2-battle-net-edition"},
  minecraft_java: {"label": "Minecraft", "url": "https://www.minecraft.net/en-us/store/minecraft-java-bedrock-edition-pc"},
  atomic_bomberman_andrei_ace: retailStoreLink,
  atomic_bomberman_elraro: retailStoreLink,
  open_atomic_bomberman_97: retailStoreLink,

  skyrim_together_reborn: { label: "GOG", url: "https://www.gog.com/en/game/the_elder_scrolls_v_skyrim_special_edition" },

  darkwood: { label: "GOG", url: "https://www.gog.com/en/game/darkwood" },

  timeshift: { label: "GOG", url: "https://www.gog.com/en/game/timeshift" },

  hidden_dangerous: {"label": "GOG", "url": "https://www.gog.com/en/game/hidden_dangerous_action_pack"},
  cultures2: {"label": "GOG", "url": "https://www.gog.com/en/game/cultures_12"},
  alien_nations: {"label": "GOG", "url": "https://www.gog.com/en/game/alien_nations"},
  hidden_dangerous2: {"label": "GOG", "url": "https://www.gog.com/en/game/hidden_dangerous_2_courage_under_fire"},
  amnesia_dark_descent: {"label": "GOG", "url": "https://www.gog.com/en/game/amnesia_the_dark_descent"},
  crysis: {"label": "GOG", "url": "https://www.gog.com/en/game/crysis"},

  bmw_m3_challenge: { label: "Website", url: "https://web.archive.org/web/20080819194421/http://bmw.com/com/en/newvehicles/mseries/m3coupe/2007/experience/game/content.html" },
  zero_ad: { label: "Project", url: "https://play0ad.com/download/" },
  fear2: { label: "GOG", url: "https://www.gog.com/en/game/fear_2_project_origin_reborn" },
  daikatana: { label: "GOG", url: "https://www.gog.com/en/game/daikatana" },
  delta_force_bhd_coop: { label: "Steam", url: "https://store.steampowered.com/app/32680/Delta_Force_Black_Hawk_Down_Team_Sabre/" },
  delta_force_bhd: { label: "Steam", url: "https://store.steampowered.com/app/32680/Delta_Force_Black_Hawk_Down_Team_Sabre/" },
  vampire_redemption: { label: "GOG", url: "https://www.gog.com/en/game/vampire_the_masquerade_redemption" },
  kknd2_krossfire: { label: "GOG", url: "https://www.gog.com/en/game/krush_kill_n_destroy_2_krossfire" },

  terraria: { label: "GOG", url: "https://www.gog.com/en/game/terraria" },
  worms_world_party_remastered: { label: "GOG", url: "https://www.gog.com/en/game/worms_world_party_remastered" },
  road_rash_30th_anniversary: { label: "GOG", url: "https://www.gog.com/en/game/road_rash_30th_anniversary_edition" },
  rise_of_the_triad_ludicrous: { label: "GOG", url: "https://www.gog.com/en/game/rise_of_the_triad_ludicrous_edition" },
  sin_gold: { label: "GOG", url: "https://www.gog.com/en/game/sin_gold" },
  sin_reloaded: { label: "GOG", url: "https://www.gog.com/en/game/sin_reloaded" },
  blood_refreshed_supply: { label: "GOG", url: "https://www.gog.com/en/game/blood_refreshed_supply" },
  turok2_remastered: { label: "GOG", url: "https://www.gog.com/en/game/turok_2_seeds_of_evil" },
  outlaws_remastered: { label: "GOG", url: "https://www.gog.com/en/game/outlaws_handful_of_missions_remaster" },
  jazz_jackrabbit_2: { label: "GOG", url: "https://www.gog.com/en/game/jazz_jackrabbit_2_collection" },
  black_and_white_ultimate: retailStoreLink,
  keeperfx: { label: "GOG", url: "https://www.gog.com/en/game/dungeon_keeper" },
  devilutionx: { label: "GOG", url: "https://www.gog.com/en/game/diablo" },
  morrowind_tes3mp: { label: "GOG", url: "https://www.gog.com/en/game/the_elder_scrolls_iii_morrowind_goty_edition" },
  call_of_juarez_bound_in_blood: { label: "GOG", url: "https://www.gog.com/en/game/call_of_juarez_bound_in_blood" },
  call_of_juarez: { label: "GOG", url: "https://www.gog.com/en/game/call_of_juarez" },
  brothers_in_arms_earned_in_blood: { label: "GOG", url: "https://www.gog.com/en/game/brothers_in_arms_earned_in_blood" },
  sm64coopdx: { label: "Official site", url: "https://sm64coopdx.com/" },
  srb2: { label: "Official site", url: "https://www.srb2.org/" },
  insane: { label: "GOG", url: "https://www.gog.com/en/game/1nsane" },
  settlers4: { label: "GOG", url: "https://www.gog.com/en/game/the_settlers_4_gold_edition" },
  quake: { label: "GOG", url: "https://www.gog.com/en/game/quake_the_offering" },
  quake2: { label: "GOG", url: "https://www.gog.com/en/game/quake_ii_quad_damage" },
  quake3: { label: "GOG", url: "https://www.gog.com/en/game/quake_iii_arena" },
  call_of_duty: { label: "Steam", url: "https://store.steampowered.com/app/2620/" },
  call_of_duty2: { label: "Steam", url: "https://store.steampowered.com/app/2630/Call_of_Duty_2/" },
  descent3: { label: "GOG", url: "https://www.gog.com/en/game/descent_3_expansion" },
  empire_earth_aoc: { label: "GOG", url: "https://www.gog.com/en/game/empire_earth_gold_edition" },
  hexen2: { label: "GOG", url: "https://www.gog.com/en/game/hexen_ii" },
  hexen2_portals: { label: "GOG", url: "https://www.gog.com/en/game/hexen_ii" },
  jedi_academy: { label: "GOG", url: "https://www.gog.com/en/game/star_wars_jedi_knight_jedi_academy" },
  kingpin: { label: "GOG", url: "https://www.gog.com/en/game/kingpin_life_of_crime" },
  mohaa: { label: "GOG", url: "https://www.gog.com/en/game/medal_of_honor_allied_assault_war_chest" },
  medal_of_honor_spearhead: { label: "GOG", url: "https://www.gog.com/en/game/medal_of_honor_allied_assault_war_chest" },
  medal_of_honor_breakthrough: { label: "GOG", url: "https://www.gog.com/en/game/medal_of_honor_allied_assault_war_chest" },
  revolt: retailStoreLink,
  rtcw: { label: "GOG", url: "https://www.gog.com/en/game/return_to_castle_wolfenstein" },
  rune: { label: "GOG", url: "https://www.gog.com/en/game/rune_classic" },
  serious_sam_fe: { label: "GOG", url: "https://www.gog.com/en/game/serious_sam_the_first_encounter" },
  serious_sam_se: { label: "GOG", url: "https://www.gog.com/en/game/serious_sam_the_second_encounter" },
  soldier_of_fortune: { label: "GOG", url: "https://www.gog.com/en/game/soldier_of_fortune_platinum_edition" },
  soldier_of_fortune2: { label: "GOG", url: "https://www.gog.com/en/game/soldier_of_fortune_ii_double_helix_gold_edition" },
  deus_ex: { label: "GOG", url: "https://www.gog.com/en/game/deus_ex" },
  half_life: { label: "Steam", url: "https://store.steampowered.com/app/70/HalfLife/" },
  half_life_blue_shift: { label: "Steam", url: "https://store.steampowered.com/app/130/HalfLife_Blue_Shift/" },
  half_life_opposing_force: { label: "Steam", url: "https://store.steampowered.com/app/50/HalfLife_Opposing_Force/" },
  star_wars_gb: { label: "GOG", url: "https://www.gog.com/en/game/star_wars_galactic_battlegrounds_saga" },
  star_wars_gb_clone_campaigns: { label: "GOG", url: "https://www.gog.com/en/game/star_wars_galactic_battlegrounds_saga" },
  jedi_knight: { label: "GOG", url: "https://www.gog.com/en/game/star_wars_jedi_knight_dark_forces_ii" },
  jedi_knight_mots: { label: "GOG", url: "https://www.gog.com/en/game/star_wars_jedi_knight_dark_forces_ii" },
  stronghold_crusader: { label: "GOG", url: "https://www.gog.com/en/game/stronghold_crusader" },
  heroes3_ipx: { label: "GOG", url: "https://www.gog.com/en/game/heroes_of_might_and_magic_3_complete_edition" },
  stronghold_crusader_ipx: { label: "GOG", url: "https://www.gog.com/en/game/stronghold_crusader" },
  settlers3_ipx: { label: "GOG", url: "https://www.gog.com/en/game/the_settlers_3_ultimate_collection" },
  stronghold_crusader_extreme_ipx: { label: "GOG", url: "https://www.gog.com/en/game/stronghold_crusader" },
  total_annihilation: { label: "GOG", url: "https://www.gog.com/en/game/total_annihilation_commander_pack" },
  cnc_generals: { label: "Steam", url: "https://store.steampowered.com/app/2229870/Command__Conquer_Generals/" },
  cnc_generals_zero_hour: { label: "Steam", url: "https://store.steampowered.com/app/2732960/Command__Conquer_Generals_Zero_Hour/" },
  flatout2: { label: "GOG", url: "https://www.gog.com/en/game/flatout_2" },
  wheel_of_time: { label: "GOG", url: "https://www.gog.com/en/game/the_wheel_of_time" },
  commandos: { label: "GOG", url: "https://www.gog.com/en/game/commandos_ammo_pack" },
  commandos_bcd: { label: "GOG", url: "https://www.gog.com/en/game/commandos_ammo_pack" },
  blood2: { label: "GOG", url: "https://www.gog.com/en/game/blood_2_the_chosen_expansion" },
  blood2_nightmare: { label: "GOG", url: "https://www.gog.com/en/game/blood_2_the_chosen_expansion" },
  carmageddon_tdr2000: { label: "GOG", url: "https://www.gog.com/en/game/carmageddon_tdr_2000" },
  interstate76: { label: "GOG", url: "https://www.gog.com/en/game/interstate76" },
  interstate76_nitro: { label: "GOG", url: "https://www.gog.com/en/game/interstate76" },
  interstate82: { label: "GOG", url: "https://www.gog.com/en/game/interstate_82" },
  heroes3: { label: "GOG", url: "https://www.gog.com/en/game/heroes_of_might_and_magic_3_complete_edition" },
  dungeon_keeper2: { label: "GOG", url: "https://www.gog.com/en/game/dungeon_keeper_2" },
  guns_gore_cannoli_2: { label: "GOG", url: "https://www.gog.com/en/game/guns_gore_cannoli_2" },
  swat4_stetchkov_syndicate: { label: "GOG", url: "https://www.gog.com/en/game/swat_4_gold_edition" },
  far_cry: { label: "GOG", url: "https://www.gog.com/en/game/far_cry" },
  far_cry_2: { label: "GOG", url: "https://www.gog.com/en/game/far_cry_2_fortunes_edition" },
  painkiller_black: { label: "GOG", url: "https://www.gog.com/en/game/painkiller_black_edition" },
  sacred_gold: { label: "GOG", url: "https://www.gog.com/en/game/sacred_gold" },
  sacred_2_gold: { label: "GOG", url: "https://www.gog.com/en/game/sacred_2_remaster" },
  swat3: { label: "GOG", url: "https://www.gog.com/en/game/swat_3_tactical_game_of_the_year_edition" },
  xiii: { label: "GOG", url: "https://www.gog.com/en/game/xiii" },
  settlers2_rttr: { label: "GOG", url: "https://www.gog.com/en/game/the_settlers_2_gold_edition" },
  settlers3: { label: "GOG", url: "https://www.gog.com/en/game/the_settlers_3_ultimate_collection" },
  wolf_et: { label: "Steam", url: "https://store.steampowered.com/app/1873030/Wolfenstein_Enemy_Territory/" },
  nfs_rivals: { label: "Steam", url: "https://store.steampowered.com/app/1262600/Need_for_Speed_Rivals/" },
  atomic_bomberman_fan_remake: { label: "Remake", url: "https://ko-fi.com/s/c7bf20a8ba" },
  rollercoaster_tycoon_2: { label: "GOG", url: "https://www.gog.com/en/game/rollercoaster_tycoon_2" },
  simcity_4: { label: "GOG", url: "https://www.gog.com/en/game/simcity_4_deluxe_edition" },
  simpsons_hit_and_run: { label: "Lucas Mod Launcher", url: "https://modbakery.donutteam.com/projects/view/6" },

  // Windows IPXWrapper classics with a verified current classic release.
  ignition: { label: "GOG", url: "https://www.gog.com/en/game/ignition" },
  postal: { label: "GOG", url: "https://www.gog.com/en/game/postal_classic_and_uncut" },
  carmageddon2: { label: "GOG", url: "https://www.gog.com/en/game/carmageddon_2_carpocalypse_now" },
  moto_racer: { label: "GOG", url: "https://www.gog.com/en/game/moto_racer" },
  moto_racer2: { label: "GOG", url: "https://www.gog.com/en/game/moto_racer_2" },
  lords_of_magic_se: { label: "GOG", url: "https://www.gog.com/en/game/lords_of_magic_special_eddition" },
  star_wars_episode_i_racer: { label: "GOG", url: "https://www.gog.com/en/game/star_wars_episode_i_racer" },
  star_trek_away_team: { label: "GOG", url: "https://www.gog.com/en/game/star_trek_away_team" },
  aliens_vs_predator_1999: { label: "GOG", url: "https://www.gog.com/en/game/aliens_versus_predator_classic_2000" },
  diablo1: { label: "GOG", url: "https://www.gog.com/en/game/diablo" },
  worms_2_plus: { label: "GOG", url: "https://www.gog.com/en/game/worms_2" },
  take_no_prisoners: { label: "GOG", url: "https://www.gog.com/en/game/take_no_prisoners" },
  delta_force: { label: "Steam", url: "https://store.steampowered.com/app/32620/Delta_Force/" },
  delta_force2: { label: "Steam", url: "https://store.steampowered.com/app/32630/Delta_Force_2/" },
  dungeon_keeper: { label: "GOG", url: "https://www.gog.com/en/game/dungeon_keeper" },
  dungeon_keeper_deeper_dungeons: { label: "GOG", url: "https://www.gog.com/en/game/dungeon_keeper" },
  red_alert2: { label: "Steam", url: "https://store.steampowered.com/app/2229850/Command__Conquer_Red_Alert_2_and_Yuris_Revenge/" },
  red_alert2_yuri: { label: "Steam", url: "https://store.steampowered.com/app/2229850/Command__Conquer_Red_Alert_2_and_Yuris_Revenge/" },
};

const dosboxStoreLinks: Record<string, GameStoreLink> = {
  chasm: { label: "GOG", url: "https://www.gog.com/en/game/chasmtherift" },
  conquestnewworld: { label: "GOG", url: "https://www.gog.com/en/game/conquest_of_the_new_world" },
  constructor: { label: "GOG", url: "https://www.gog.com/en/game/constructor" },
  deathrally: { label: "Steam", url: "https://store.steampowered.com/app/358270/Death_Rally_Classic/" },
  doom1: { label: "GOG", url: "https://www.gog.com/en/game/doom_doom_ii" },
  doom2: { label: "GOG", url: "https://www.gog.com/en/game/doom_doom_ii" },
  duke3d: { label: "Steam", url: "https://store.steampowered.com/app/434050/Duke_Nukem_3D_20th_Anniversary_World_Tour/" },
  heretic: { label: "GOG", url: "https://www.gog.com/en/game/heretic_hexen" },
  hexen: { label: "GOG", url: "https://www.gog.com/en/game/heretic_hexen" },
  kknd: { label: "GOG", url: "https://www.gog.com/en/game/krush_kill_n_destroy_xtreme" },
  lastrites: { label: "GOG", url: "https://www.gog.com/en/game/last_rites" },
  massdestruction: { label: "Steam", url: "https://store.steampowered.com/app/396820/Mass_Destruction/" },
  mk3: { label: "GOG", url: "https://www.gog.com/en/game/mortal_kombat_123" },
  nam: { label: "GOG", url: "https://www.gog.com/en/game/nam" },
  powerslave: { label: "GOG", url: "https://www.gog.com/en/game/powerslave" },
  sw: { label: "GOG", url: "https://www.gog.com/en/game/shadow_warrior_complete" },
  strife: { label: "GOG", url: "https://www.gog.com/en/game/strife_veteran_edition" },
  worms: { label: "GOG", url: "https://www.gog.com/en/game/worms_united" },
  worms_reinforcements: { label: "GOG", url: "https://www.gog.com/en/game/worms_united" },
  z_ipx: { label: "GOG", url: "https://www.gog.com/en/game/z" },
  carma: { label: "GOG", url: "https://www.gog.com/en/game/carmageddon_max_pack" },
  descent1: { label: "GOG", url: "https://www.gog.com/en/game/descent" },
  descent2: { label: "GOG", url: "https://www.gog.com/en/game/descent_2" },
  eradicator: { label: "GOG", url: "https://www.gog.com/en/game/eradicator" },
  jagged_deadly: { label: "GOG", url: "https://www.gog.com/en/game/jagged_alliance_deadly_games" },
  mc1: { label: "GOG", url: "https://www.gog.com/en/game/magic_carpet" },
  mc2: { label: "GOG", url: "https://www.gog.com/en/game/magic_carpet_2_the_netherworlds" },
  redneck: { label: "GOG", url: "https://www.gog.com/en/game/redneck_rampage_collection" },
  redneck_ridesagain: { label: "GOG", url: "https://www.gog.com/en/game/redneck_rampage_collection" },
  redneck_route66: { label: "GOG", url: "https://www.gog.com/en/game/redneck_rampage_collection" },
  riseotri: { label: "GOG", url: "https://www.gog.com/en/game/rise_of_the_triad_dark_war" },
  screamer1: { label: "GOG", url: "https://www.gog.com/en/game/screamer" },
  screamer2: { label: "GOG", url: "https://www.gog.com/en/game/screamer_2" },
  syndicatewars: { label: "GOG", url: "https://www.gog.com/en/game/syndicate_wars" },
  themehospital: { label: "GOG", url: "https://www.gog.com/en/game/theme_hospital" },
  tyrian2: { label: "GOG", url: "https://www.gog.com/en/game/tyrian_2000" },
  ww2gi: { label: "GOG", url: "https://www.gog.com/en/game/world_war_ii_gi" },
  whacky: { label: "GOG", url: "https://www.gog.com/en/game/wacky_wheels" },
  international_tennis_open: { label: "Steam", url: "https://store.steampowered.com/app/1454720/International_Tennis_Open/" },
};

const directStoreAliases: Record<string, string> = {
  openkeeper: "dungeon_keeper2",
  heroes3_ipx: "heroes3",
  stronghold_crusader_ipx: "stronghold_crusader",
  settlers3_ipx: "settlers3",
  total_annihilation_ipx: "total_annihilation",
  dungeon_keeper2_ipx: "dungeon_keeper2",
  hexen2_ipx: "hexen2",
  hexen2_portals_ipx: "hexen2_portals",
  interstate76_ipx: "interstate76",
  motocross_madness_ipx: "motocross_madness",
  motocross_madness2_ipx: "motocross_madness2",
  midtown_madness_ipx: "midtown_madness",
  midtown_madness2_ipx: "midtown_madness2",
  nfs2_ipx: "nfs2",
  nfs3_ipx: "nfs3",
  nfs_high_stakes_ipx: "nfs_high_stakes",
  starcraft_ipx: "starcraft",
  toca2_ipx: "toca2",
  sega_rally2_ipx: "sega_rally2",
  starcraft_brood_war_ipx: "starcraft",
};

function gameStoreLinkForDirect(profileId: string): GameStoreLink {
  const emulatorDownloads: Record<string, string> = {
    emulator_mesen: "https://github.com/SourMesen/Mesen",
    emulator_mesen_s: "https://github.com/SourMesen/Mesen-S",
    emulator_project64: "https://github.com/project64/project64",
    emulator_dolphin: "https://dolphin-emu.org/",
    emulator_kega_fusion: "https://github.com/hazem-abdelghani/Kega-Fusion-EX",
  };
  if (emulatorDownloads[profileId]) return { label: "Get emulator", url: emulatorDownloads[profileId] };
  const storeProfileId = directStoreAliases[profileId] || profileId;
  return directStoreLinks[storeProfileId] || retailStoreLink;
}

function gameStoreLinkForDosbox(profile: DosboxProfileInfo): GameStoreLink {
  return dosboxStoreLinks[profile.key] || retailStoreLink;
}

const dosboxGameDescriptions: Record<string, string> = {
  abuse: "A fast side-scrolling action game that mixes platforming with mouse-aimed gunplay in a dark science-fiction setting.",
  adcop: "A.D. Cop is a DOS action title built around armed combat and mission-based play.",
  alientrilogy: "A first-person shooter based on the Alien films, sending the player through colonies, prisons and alien-infested installations.",
  armoredfist2: "A tank combat simulation focused on modern armored warfare, battlefield navigation and vehicle-to-vehicle engagements.",
  assaultrigs: "A futuristic vehicular combat game in which weaponized hover tanks battle through enclosed arenas and maze-like stages.",
  baldies: "A real-time strategy game about managing a tribe, building settlements and defeating rival factions with workers, inventions and combat units.",
  bedlam2: "A science-fiction combat game centered on heavily armed vehicles and destructive missions across hostile battlefields.",
  bigredracing: "An arcade racing game with exaggerated vehicles, unusual tracks and deliberately over-the-top competition.",
  blood: "Monolith's Build-engine horror shooter, known for dark humor, cultists, supernatural enemies and an unusually inventive arsenal.",
  blood_cp: "Cryptic Passage is the official Blood expansion, adding new horror-themed levels, enemies and environments to the original game.",
  carma: "A vehicular combat racer where winning can mean finishing laps, wrecking opponents or causing as much destructive chaos as possible.",
  chasm: "A dark first-person shooter set across military bases, ancient ruins and other hostile environments, with a strong late-1990s 3D style.",
  comanche3: "A helicopter combat simulation that puts the player in the RAH-66 Comanche for strike, escort and battlefield missions.",
  conquestnewworld: "A turn-based strategy game about exploration, colonization, diplomacy, trade and warfare in the age of overseas expansion.",
  constructor: "A management and strategy game about building a property empire while sabotaging rival landlords with increasingly dirty tactics.",
  deathrally: "A top-down combat racing game combining high-speed events with weapons, vehicle upgrades and prize money.",
  descent1: "A six-degrees-of-freedom shooter where a small spacecraft fights through twisting mines in fully 3D movement.",
  descent2: "The sequel to Descent expands its six-degrees-of-freedom combat with new weapons, robots, environments and navigation tools.",
  doom1: "id Software's landmark first-person shooter, built around fast movement, demons, key hunting and compact maze-like levels.",
  doom2: "Doom II expands the original formula with larger maps, new enemies and the Super Shotgun while keeping its fast demon-slaying combat.",
  duke3d: "A Build-engine first-person shooter starring Duke Nukem, mixing fast gunplay, interactive environments and irreverent humor.",
  eradicator: "A science-fiction first-person shooter featuring multiple characters, futuristic weapons and industrial alien environments.",
  extremeassault: "A futuristic action game that combines armored ground vehicles and helicopters in large 3D combat zones.",
  fatalracing: "Also known as Whiplash, this is a fast arcade racer with extreme tracks, jumps, loops and aggressive collisions.",
  fifa97: "EA's 1996 football game, featuring club and international teams with indoor and outdoor match options.",
  gta: "The original Grand Theft Auto is a top-down open-world crime game built around driving, missions, police chases and city mayhem.",
  gtal61: "Grand Theft Auto: London 1961 adds period London missions, vehicles and atmosphere to the original top-down GTA formula.",
  gtal69: "Grand Theft Auto: London 1969 moves the original GTA formula to a stylized late-1960s London setting with new missions and vehicles.",
  heretic: "A dark-fantasy first-person shooter built on the Doom engine, replacing guns with magical weapons and medieval monsters.",
  hexen: "A fantasy first-person action game with three character classes, hub-based levels, puzzles and melee or magical combat.",
  hexen_deathkings: "Deathkings of the Dark Citadel is Hexen's expansion, adding challenging new hubs and levels for the three original classes.",
  jagged_deadly: "A turn-based tactical strategy game built around mercenary squads, line-of-sight combat and mission planning.",
  kknd: "A post-apocalyptic real-time strategy game in which surviving factions fight over resources with infantry, vehicles and base building.",
  lastrites: "A horror-themed first-person shooter set in a devastated world overrun by zombies and other undead enemies.",
  manofwar: "A naval warfare game focused on commanding warships, maneuvering fleets and fighting sea battles.",
  massdestruction: "An action game centered on heavily armed tanks, destructible battlefields and explosive mission objectives.",
  mc1: "Bullfrog's Magic Carpet blends first-person flying, spell combat and strategy as rival wizards compete for mana and territory.",
  mc2: "Magic Carpet 2 expands Bullfrog's spell-flying action with larger worlds, new spells, underground areas and more varied objectives.",
  mk3: "Midway's third Mortal Kombat fighting game, featuring digitized fighters, combo-heavy combat, fatalities and competitive matches.",
  nam: "A Vietnam War-themed Build-engine first-person shooter based on Duke Nukem 3D technology.",
  nascar2: "Papyrus' NASCAR Racing 2 is a stock-car racing simulation focused on oval racing, setups and full-field competition.",
  nbalive97: "EA's 1996 basketball game with NBA teams, players and five-on-five court action.",
  nhl97: "EA's 1996 ice hockey game featuring NHL teams, players and fast rink-based competition.",
  omf2097: "A futuristic one-on-one fighting game in which human pilots control upgradeable giant robots called HARs.",
  powerslave: "An Egyptian-themed first-person shooter mixing firearms, ancient ruins, supernatural enemies and exploration.",
  prostgp98: "A Formula One-style racing simulation themed around Alain Prost and late-1990s Grand Prix competition.",
  qracrally: "A rally racing game featuring timed stages, off-road surfaces and championship-style competition.",
  racemania: "A DOS racing game built around competitive circuit driving and head-to-head racing.",
  redneck: "A comedy Build-engine first-person shooter set in the American South, filled with rural locations, aliens and crude humor.",
  redneck_ridesagain: "The sequel to Redneck Rampage continues its comedy first-person shooting with new rural locations, enemies and weapons.",
  redneck_route66: "Suckin' Grits on Route 66 is a Redneck Rampage expansion with new roadside locations, enemies and levels.",
  riseotri: "A fast first-person shooter known for explosive weapons, vertical level design, traps and frantic multiplayer combat.",
  screamer1: "An arcade racing game with fast sports cars, colorful 3D tracks and a strong mid-1990s coin-op feel.",
  screamer2: "Screamer 2 expands the arcade racing series with new cars, tracks and a stronger emphasis on varied road surfaces.",
  screamerrally: "Screamer Rally takes the series off-road with rally-style stages, loose surfaces and arcade handling.",
  spacejam: "A basketball game based on the 1996 Space Jam film, combining Looney Tunes characters with arcade-style hoops.",
  strife: "A first-person shooter with role-playing elements, hub areas, dialogue and story choices layered onto Doom-engine combat.",
  striker96: "A mid-1990s football game focused on fast arcade-style soccer matches with club and national teams.",
  sw: "3D Realms' Build-engine shooter starring Lo Wang, mixing firearms, martial-arts humor and destructible, highly interactive levels.",
  syndicatewars: "Bullfrog's cyberpunk tactical action game about controlling teams of augmented agents across destructible futuristic cities.",
  tekwar: "A Build-engine first-person shooter based on William Shatner's TekWar setting, featuring futuristic policing and cyberpunk environments.",
  terminatorskynet: "A first-person action game set in the Terminator universe, combining infantry combat, vehicles and missions against Skynet's machines.",
  themehospital: "Bullfrog's management simulation about designing and running a hospital for absurd fictional illnesses while balancing staff and finances.",
  ttd: "A transport management simulation about building profitable road, rail, sea and air networks across a growing world.",
  tyrian2: "A vertical scrolling shooter with customizable ships, large weapon loadouts, story-driven episodes and cooperative play.",
  warinc: "A real-time strategy game about corporate warfare, resource management, base construction and customizable military forces.",
  witchaven1: "A dark-fantasy first-person action game focused on melee weapons, magic and dungeon exploration.",
  witchaven2: "Witchaven II continues the dark-fantasy first-person melee combat with new weapons, spells and larger hostile environments.",
  worldwiderally: "An arcade-style rally racing game featuring international stages and head-to-head competition.",
  worms: "Team17's turn-based artillery strategy game where teams of worms use bizarre weapons to destroy each other across destructible terrain.",
  worms_reinforcements: "Worms Reinforcements expands the original artillery strategy game with additional levels, options and content.",
  ww2gi: "A World War II-themed Build-engine first-person shooter featuring infantry combat, period weapons and battlefield missions.",
  xcar: "A racing simulation focused on experimental high-performance cars, circuit driving and vehicle setup.",
  xs_ipx: "A futuristic first-person shooter built around fast arena combat, science-fiction weapons and maze-like levels.",
  z_ipx: "The Bitmap Brothers' real-time strategy game, known for characterful robot soldiers, territory control and tactical firefights.",
  nfsse: "The Need for Speed Special Edition is an exotic-car racing game combining road courses, traffic and police pursuits.",
  whacky: "Apogee's kart racer featuring animal drivers, colorful tracks, weapons and split-screen or network competition.",
  uw: "Unlimited Warrior is a 2D one-on-one martial-arts fighting game built around tournament-style combat.",
  fifa96: "EA's mid-1990s football game featuring club and international teams, full-pitch matches and the series' early 3D presentation.",
  dd1: "Destruction Derby is a vehicular combat racer where position matters, but wrecking rival cars is just as important as finishing the race.",
  dd2: "Destruction Derby 2 expands the vehicular-combat racing formula with faster stock-car racing, larger tracks and even more destructive crashes.",
  deluxe_ski_jump_2: "Host-authoritative screen-mirror netplay. HOST is Player 1 and runs the only DOSBox instance; JOIN players choose slots 2-8, receive mirrored video and send controls to the host. F1-F8 selects the active jumper/control turn.",
  fifa_international_soccer: "Host-authoritative screen-mirror netplay. HOST is Player 1 and runs the only DOSBox instance; JOIN uses arrows + 1 + 2 and the helper maps those controls to Player 2.",
  international_tennis_open: "Direct screen-mirror netplay. HOST is Player 1 and runs the only DOSBox instance; JOIN uses the same physical arrows + - + . controls and the helper maps them to Player 2.",
  nba_jam_te: "Host-authoritative screen-mirror netplay. HOST is Player 1 and JOIN is mapped to Player 2. Keep mapper-0.74.map next to nba.conf (or the working FIFA mapper in the sibling fifa folder), as required by this helper.",
  rise_of_robots: "Direct screen-mirror netplay. HOST is Player 1 and runs the only DOSBox instance; both players use arrows + - (Fire) + . (Block), with JOIN mapped to Player 2.",
  super_off_road_ironman: "Direct screen-mirror netplay for up to three players. HOST is Player 1 and runs the only DOSBox instance; JOIN players choose Player 2 or Player 3 and each remote player must use a different slot."
};

function dosboxProfileDescription(profile: DosboxProfileInfo): string {
  return dosboxGameDescriptions[profile.key]
    || `${profile.name} is a classic DOS game with multiplayer support.`;
}

const dosboxThumbBaseUrl = "https://www.siljo-planet.net/ab/public/assets/game_thumbs";

function setDosboxGameVisualSizing(enabled: boolean) {
  // DOSBox covers use the same full-width visual card as Direct IP. Only the
  // image itself is capped at 250 px on its longest side, preserving aspect ratio.
  el.gameInfoVisual.classList.toggle("dosbox-cover-visual", enabled);

  // Clear the old h246 inline square sizing so switching modes cannot leave a
  // stretched 250 x 250 image behind.
  for (const node of [el.gameInfoVisual, el.gameInfoImage]) {
    node.style.width = "";
    node.style.height = "";
    node.style.minWidth = "";
    node.style.maxWidth = "";
    node.style.minHeight = "";
    node.style.maxHeight = "";
    node.style.flex = "";
    node.style.objectFit = "";
  }
}

function selectedDosboxProfile(): DosboxProfileInfo | null {
  const key = el.dosboxProfile.value || config.dosbox_profile || defaultConfig.dosbox_profile;
  return dosboxProfiles.find((profile) => profile.key === key) || dosboxProfiles[0] || null;
}

function dosboxDisplayMode(profile: DosboxProfileInfo): string {
  return profile.network_mode;
}

function populateDosboxProfileOptions() {
  const selected = el.dosboxProfile.value || config.dosbox_profile || defaultConfig.dosbox_profile;
  const rows = dosboxProfiles
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name));

  el.dosboxProfile.innerHTML = "";
  const groups: Array<{ mode: string; label: string }> = [
    { mode: "screenmirror", label: "Screen Mirror" },
    { mode: "ipx", label: "IPX" },
    { mode: "nullmodem", label: "NullModem" },
    { mode: "none", label: "Local boot profiles" },
  ];
  for (const group of groups) {
    const matching = rows.filter((profile) => dosboxDisplayMode(profile) === group.mode);
    if (!matching.length) continue;
    const optgroup = document.createElement("optgroup");
    optgroup.label = group.label;
    for (const profile of matching) {
      const option = document.createElement("option");
      option.value = profile.key;
      option.textContent = profile.name;
      optgroup.appendChild(option);
    }
    el.dosboxProfile.appendChild(optgroup);
  }

  if (rows.some((profile) => profile.key === selected)) el.dosboxProfile.value = selected;
  else if (rows.length) el.dosboxProfile.value = rows[0].key;
}

function showDosboxVisualFallback(profile: DosboxProfileInfo | null) {
  el.gameInfoImage.hidden = true;
  el.gameInfoImage.removeAttribute("src");
  el.gameInfoPlaceholder.hidden = false;
  el.gameInfoPlaceholder.textContent = profile ? gameInitials(profile.name) : "DOS";
}

async function refreshDosboxVisual() {
  const profile = selectedDosboxProfile();
  const token = ++dosboxThumbRequestToken;
  showDosboxVisualFallback(profile);
  if (!profile) return;

  const remote = `${dosboxThumbBaseUrl}/${encodeURIComponent(profile.key)}.webp`;
  const loaded = await tryLoadGameThumb(remote);
  if (token !== dosboxThumbRequestToken || activeAppMode() !== "dosbox") return;
  if (loaded) {
    el.gameInfoPlaceholder.hidden = true;
    el.gameInfoImage.src = remote;
    el.gameInfoImage.alt = `${profile.name} game cover`;
    el.gameInfoImage.hidden = false;
  }
}

function setStoreButton(link: GameStoreLink) {
  el.storeBtn.dataset.url = link.url;
  el.storeBtn.textContent = link.url ? `${link.label} ↗` : "Retail";
  el.storeBtn.disabled = !link.url;
  el.storeBtn.title = link.url
    ? `Open ${link.label} page for the classic release`
    : "No verified current digital storefront for this classic release.";
}

function refreshDosboxProfileUi() {
  refreshGameHelp();
  el.pcGamingWikiBtn.hidden = false;
  const profile = selectedDosboxProfile();
  const root = el.dosboxRoot.value.trim() || defaultConfig.dosbox_root;
  if (profile) {
    const helperHint = profile.network_mode === "screenmirror"
      ? ` Screen-mirror helper is installed on first launch under <code>${root}\\start\\netplay\\${profile.key}</code>.`
      : "";
    el.dosboxProfilePathHint.innerHTML = `Profile: <code>${root}\\start\\cfg\\${profile.key}.ini</code>. The selected missing profile is copied only when Host/Join starts; existing .ini files are never overwritten.${helperHint}`;
  }

  // The Game info card is shared with Direct IP. Do not let background DOSBox
  // profile loading overwrite a visible Direct IP card.
  if (activeAppMode() !== "dosbox") return;

  updateButtons();
  setDosboxGameVisualSizing(true);
  el.gameInfoUpnp.hidden = true;
  if (!profile) {
    el.gameInfoTitle.textContent = "No DOSBox profiles available";
    el.gameInfoDescription.textContent = "No embedded DOSBox multiplayer profiles were loaded.";
    el.gameInfoProtocol.textContent = "DOSBox";
    el.gameInfoPorts.textContent = "Dynamic relay";
    el.pcGamingWikiBtn.dataset.url = "";
    el.pcGamingWikiBtn.textContent = "Game page ↗";
    el.pcGamingWikiBtn.disabled = true;
    setStoreButton(retailStoreLink);
    setEngineModButton(null);
    setServerListButton("");
    showDosboxVisualFallback(null);
    return;
  }

  const nullmodem = profile.network_mode === "nullmodem";
  const screenMirror = profile.network_mode === "screenmirror";
  const localBoot = profile.network_mode === "none";
  el.gameInfoTitle.textContent = profile.name;
  el.gameInfoDescription.textContent = localBoot ? `${profile.name} uses a local boot image. Multiplayer through GNH is not configured for this profile.` : dosboxProfileDescription(profile);
  el.gameInfoProtocol.textContent = localBoot ? "DOSBox local boot" : screenMirror ? "DOSBox Screen Mirror" : nullmodem ? "DOSBox NullModem" : "DOSBox IPX";
  el.gameInfoPorts.textContent = screenMirror
    ? `UDP ${profile.input_port} input + TCP ${profile.video_port} video`
    : localBoot ? "GNH multiplayer not configured" : nullmodem ? "P2P / serial relay (both PCs need 0.7.146+)" : "P2P / DOSBox IPX relay";
  if (!bridgeRunning) setStatus(localBoot ? "Local boot profile — multiplayer not configured" : `Ready — ${el.gameInfoProtocol.textContent}`, localBoot ? "warn" : "ok");
  const referenceUrl = dosboxPcGamingWikiUrl(profile);
  el.pcGamingWikiBtn.dataset.url = referenceUrl;
  el.pcGamingWikiBtn.textContent = dosboxReferenceLabel(referenceUrl);
  el.pcGamingWikiBtn.disabled = false;
  setStoreButton(gameStoreLinkForDosbox(profile));
  setEngineModButton(null);
  setServerListButton("");
  void refreshDosboxVisual();
}

async function loadDosboxProfiles() {
  dosboxProfiles = await invoke<DosboxProfileInfo[]>("list_dosbox_ipx_profiles");
  populateDosboxProfileOptions();
  if (el.globalGameSearch.value.trim()) populateGlobalGameSearchResults();
  refreshDosboxProfileUi();
}

async function installMissingDosboxProfiles(showResult = true) {
  const dosboxRoot = el.dosboxRoot.value.trim();
  if (!dosboxRoot) throw new Error("Select the DOSBox folder first.");
  const result = await invoke<DosboxProfileInstallResult>("install_dosbox_ipx_profiles", { dosboxRoot });
  if (showResult || result.installed > 0) {
    log(`DOSBox profiles: ${result.installed} installed, ${result.existing} already present. Folder=${result.cfg_dir}`);
  }
  return result;
}


const gameThumbBaseUrl = "https://www.siljo-planet.net/ab/public/assets/game_thumbs/gnh";

const gameThumbAliases: Record<string, string> = {
  cnc_generals_zero_hour_remastered: "ZHRemastered",
  red_alert3: "ra3",
  midnight_club_la: "mcla",
  soldat: "soldat",
  opensoldat: "opensoldat",
  openkeeper: "dk2openkeeper",
  borderlands_pre_sequel: "Borderlands0",
  borderlands: "Borderlands1",
  borderlands_2: "Borderlands2",
  borderlands_3: "Borderlands3",
  silent_hill: "silenthill",
  jazzpunk: "jazzpunk",
  mega_man_x: "megamanx",
  house_of_the_dead_2: "houseofthedead",
  cruisinusa: "CruisinUSA",
  diablo_first_person: "DiabloFP",
  thug2_coop: "Thu2",
  penumbra_black_plague: "PenubraBP",
  penumbra_requiem: "PenubraR",
  gothic3_coop: "Gothic3",
  subnautica_nitrox: "Subnautica",
  the_long_dark: "TheLongDark",
  stardew_valley: "Stardew_Valley",
  longbow2: "longbow2",
  penumbra_overture: "overture",
  thief2_metal_age: "thief2",
  gothic_coop: "gothic1",
  gothic2_coop: "gothic2",
  prey_2017_coop: "prey",
  zed_online: "ZedOnline",
  stunt_rally: "StuntRally",
  revolt_rvgl: "RVGL",
  wargus: "Wargus",
  openclonk: "OpenClonk",

  minecraft_java: "minecraft",
  atomic_bomberman_andrei_ace: "atomic_bomberman",
  atomic_bomberman_elraro: "atomic_bomberman",
  open_atomic_bomberman_97: "atomic_bomberman",

  skyrim_together_reborn: "Skyrim",

  darkwood: "Darkwood",

  timeshift: "TimeShift",

  hidden_dangerous: "had",
  cultures2: "Cultures2",
  alien_nations: "AlienNations",
  gforce: "Gforce",
  hidden_dangerous2: "Had2",
  amnesia_dark_descent: "Amnesia",
  jericho: "Jericho",
  crysis: "Crysis",

  bmw_m3_challenge: "BMWM3",
  zero_ad: "0AD",
  juiced: "Juiced",
  fear2: "Fear2",
  daikatana: "Daikatana",
  delta_force_bhd_coop: "DeltaForceBHD",
  delta_force_bhd: "DeltaForceBHD",
  midnight_club2: "MidnightClub2",
  toca_race_driver2: "TocaRD2",
  toca_race_driver3: "TocaRD3",
  vampire_redemption: "Vampire",
  dark_angael: "Dark_Angael",
  kknd2_krossfire: "kknd2",

  terraria: "Terraria",
  worms_world_party_remastered: "WormsWPR",
  road_rash_30th_anniversary: "roadrush30",
  rise_of_the_triad_ludicrous: "rottle",
  sin_gold: "sing",
  sin_reloaded: "sinr",
  blood_refreshed_supply: "bloodrs",
  turok2_remastered: "turok2",
  outlaws_remastered: "outlawsr",
  pcem: "pcem",
  emulator_mesen: "nes",
  emulator_mesen_s: "snes",
  emulator_project64: "64",
  emulator_dolphin: "gamecube_wii",
  emulator_kega_fusion: "sega",
  heroes3_ipx: "heroes3",
  stronghold_crusader_ipx: "stronghold_crusader",
  stronghold_crusader_extreme_ipx: "stronghold_crusader_extreme",
  settlers3_ipx: "settlers3",
  total_annihilation_ipx: "total_annihilation",
  dungeon_keeper2_ipx: "dungeon_keeper2",
  hexen2_ipx: "hexen2",
  hexen2_portals_ipx: "hexen2_portals",
  interstate76_ipx: "interstate76",
  motocross_madness_ipx: "motocross_madness",
  motocross_madness2_ipx: "motocross_madness2",
  midtown_madness_ipx: "midtown_madness",
  midtown_madness2_ipx: "midtown_madness2",
  nfs2_ipx: "nfs2",
  nfs3_ipx: "nfs3",
  nfs_high_stakes_ipx: "nfs_high_stakes",
  starcraft_ipx: "starcraft",
  toca2_ipx: "toca2",
  sega_rally2_ipx: "sega_rally2",
  starcraft_brood_war_ipx: "starcraft",
  atomic_bomberman_fan_remake: "atomic_bomberman",
  simpsons_hit_and_run: "the_simpsons_hit_and_run",
  lego_racers_steponit: "lego_racers",
};

function gameThumbUrl(profileId: string): string | null {
  if (profileId === "custom" || profileId === "directplay_generic") return null;
  const thumbId = gameThumbAliases[profileId] || profileId;
  if (["dark_angael", "kknd2_krossfire", "hidden_dangerous", "revolt"].includes(profileId)) return `https://www.siljo-planet.net/ab/public/assets/game_thumbs/${thumbId}.webp`;
  return `${gameThumbBaseUrl}/${encodeURIComponent(thumbId)}.webp`;
}


function showGameVisualFallback(profile: Pick<DirectProfile, "name">) {
  el.gameInfoImage.hidden = true;
  el.gameInfoImage.removeAttribute("src");
  el.gameInfoPlaceholder.hidden = false;
  el.gameInfoPlaceholder.textContent = gameInitials(profile.name);
}

function tryLoadGameThumb(url: string, timeoutMs = 3500): Promise<boolean> {
  return new Promise((resolve) => {
    const probe = new Image();
    let settled = false;
    const finish = (loaded: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      probe.onload = null;
      probe.onerror = null;
      resolve(loaded);
    };
    const timeout = window.setTimeout(() => finish(false), timeoutMs);
    probe.onload = () => finish(true);
    probe.onerror = () => finish(false);
    probe.src = url;
  });
}

function isCurrentGameVisual(profileId: string): boolean {
  return activeAppMode() === "pcem" ? profileId === "pcem"
    : isWindowsGameMode() && el.directProfile.value === profileId;
}

async function refreshGameVisual(profileId: string, profile: Pick<DirectProfile, "name">) {
  const requestToken = ++gameVisualRequestToken;
  const remoteThumb = gameThumbUrl(profileId);

  if (remoteThumb) {
    showGameVisualFallback(profile);
    const remoteLoaded = await tryLoadGameThumb(remoteThumb);
    if (requestToken !== gameVisualRequestToken || !isCurrentGameVisual(profileId)) return;
    if (remoteLoaded) {
      el.gameInfoPlaceholder.hidden = true;
      el.gameInfoImage.src = remoteThumb;
      el.gameInfoImage.alt = `${profile.name} game cover`;
      el.gameInfoImage.hidden = false;
      return;
    }
  }

  const executable = profileId === "pcem" ? el.pcemPath.value.trim() : el.directGameExe.value.trim();
  if (!executable) {
    showGameVisualFallback(profile);
    return;
  }

  const cacheKey = executable.toLocaleLowerCase();
  let visual = gameVisualCache.get(cacheKey);
  if (visual === undefined) {
    try {
      visual = await invoke<GameVisual | null>("get_game_visual", { exePath: executable });
    } catch {
      visual = null;
    }
    gameVisualCache.set(cacheKey, visual);
  }
  if (requestToken !== gameVisualRequestToken || !isCurrentGameVisual(profileId)) return;

  if (!visual?.data_url) {
    showGameVisualFallback(profile);
    return;
  }

  el.gameInfoPlaceholder.hidden = true;
  el.gameInfoImage.src = visual.data_url;
  el.gameInfoImage.alt = `${profile.name} local game visual`;
  el.gameInfoImage.hidden = false;
}

function refreshGameHelp() {
  const mode = activeAppMode();
  const profile = getDirectProfile();
  const id = mode === "pcem" ? "pcem" : mode === "dosbox" ? selectedDosboxProfile()?.key || "" : el.directProfile.value;
  el.gameHelpBtn.dataset.url = forumHelpUrl(mode, id, mode === "ipxwrapper" ? profile.ipxLobbyKey : undefined);
}

function refreshGameInfo() {
  refreshGameHelp();
  setDosboxGameVisualSizing(false);
  el.patchHostsBtn.hidden = true;
  el.addGtaServerBtn.hidden = true;
  el.ggc2PatchBtn.hidden = true;
  el.extraPatchBtn.hidden = true;
  el.longbow2PatchBtn.hidden = true;
  if (activeAppMode() === "pcem") {
    el.gameInfoTitle.textContent = "PCem";
    el.gameInfoDescription.textContent = emulatorDescriptions.pcem;
    el.gameInfoProtocol.textContent = "PCem";
    el.gameInfoPorts.textContent = "TCP/IP / IPX";
    el.gameInfoUpnp.hidden = true;
    el.pcGamingWikiBtn.hidden = true;
    setEngineModButton(null);
    setStoreButton({ label: "Get emulator", url: "https://pcem-emulator.co.uk/" });
    void refreshGameVisual("pcem", { name: "PCem" });
    return;
  }
  const profileId = el.directProfile.value || defaultConfig.direct_profile;
  const profile = getDirectProfile(profileId);

  el.gameInfoTitle.textContent = profile.name;
  el.gameInfoDescription.textContent = emulatorDescriptions[profileId] || shortProfileDescription(profileId, profile);
  el.gameInfoProtocol.textContent = gameProtocolLabel(profile);
  el.gameInfoPorts.textContent = profile.protocol === "ipxwrapper"
    ? "IPXWrapper · P2P first, relay fallback"
    : profile.protocol === "native"
      ? "Built-in online / LAN networking"
      : profile.protocol === "native_room"
        ? "Game traffic uses the game's built-in networking"
      : profile.ports
        ? `Ports ${profile.ports}`
        : "Custom ports";
  el.gameInfoUpnp.hidden = !upnpOffProfiles.has(profileId);
  const referenceUrl = pcGamingWikiUrl(profileId, profile);
  el.pcGamingWikiBtn.dataset.url = referenceUrl;
  el.pcGamingWikiBtn.textContent = isEmulatorProfile(profileId) ? "Netplay guide ↗" : dosboxReferenceLabel(referenceUrl);
  el.pcGamingWikiBtn.hidden = profileId === "emulator_kega_fusion" || profileId === "opensoldat";
  el.pcGamingWikiBtn.disabled = profileId === "custom" || profileId === "directplay_generic";
  setStoreButton(gameStoreLinkForDirect(profileId));
  setEngineModButton(directEngineModLinks[profileId] || null);
  setServerListButton(profileId);
  el.patchHostsBtn.hidden = !["nfs_underground","nfs_rivals"].includes(profileId);
  el.addGtaServerBtn.hidden = !profileId.endsWith("_gtac");
  el.ggc2PatchBtn.hidden = profileId !== "guns_gore_cannoli_2";
  el.extraPatchBtn.hidden = !["openkeeper","gforce","midtown_madness2","cnc_generals_zero_hour_remastered"].includes(profileId);
  el.extraPatchBtn.textContent = profileId === "openkeeper"
    ? (/(?:^|[\\/])OpenKeeper-GNH\.exe$/i.test(el.directGameExe.value.trim()) ? "Use BAT" : "Patch → EXE")
    : profileId === "midtown_madness2" ? "MM2Hook" : "Patch";
  el.longbow2PatchBtn.hidden = profileId !== "longbow2";
  el.chairloaderBtn.hidden = profileId !== "prey_2017_coop";
  setMelonLoaderButton(profileId);
  setExtraGameLinkButton(profileId);
  void refreshGameVisual(profileId, profile);
}

async function withBusyOverlay<T>(message: string, action: () => Promise<T>, title = "Please wait"): Promise<T> {
  showBusyOverlay(message, title);
  // Give WebView one frame to paint the overlay before PowerShell/UAC work starts.
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  try {
    return await action();
  } finally {
    hideBusyOverlay();
  }
}

type QuakeMode = "netquake" | "quakeworld";

function quakeModeFromExecutable(path: string): QuakeMode | null {
  const fileName = path.trim().replace(/\\/g, "/").split("/").pop()?.toLowerCase() || "";
  if (!fileName) return null;
  if (/^(?:ezquake|qwcl|qwsv|mvdsv|fteqw|zquake|mqwcl)(?:[-_.].*)?\.exe$/.test(fileName)) return "quakeworld";
  if (/^(?:quake|winquake|glquake|quakespasm|quakespasm-spiked|darkplaces)(?:[-_.].*)?\.exe$/.test(fileName)) return "netquake";
  return null;
}

function quakeMode(): QuakeMode {
  if (el.directProfile.value === "quake") {
    const detected = quakeModeFromExecutable(el.directGameExe.value)
      || quakeModeFromExecutable(el.directServerExe.value);
    if (detected) return detected;
  }
  return el.quakeMode.value === "quakeworld" ? "quakeworld" : "netquake";
}

function quakeModeForConfig(cfg: Partial<AppConfig>): QuakeMode {
  const quakeExe = (cfg.direct_game_executables || {}).quake || "";
  const quakeServerExe = (cfg.direct_server_executables || {}).quake || "";
  const detected = quakeModeFromExecutable(quakeExe) || quakeModeFromExecutable(quakeServerExe);
  if (detected) return detected;
  if ((cfg.direct_profile || "").toLowerCase() === "quakeworld") return "quakeworld";
  const firstPort = (cfg.direct_udp_ports || "").trim().split(/[;,\s]+/).find(Boolean)?.split("-")[0];
  return firstPort === "27500" ? "quakeworld" : "netquake";
}

function refreshAutomaticQuakeMode(logSelection = false) {
  if (el.directProfile.value !== "quake") return;
  const detected = quakeModeFromExecutable(el.directGameExe.value)
    || quakeModeFromExecutable(el.directServerExe.value);
  if (!detected) return;
  const changed = el.quakeMode.value !== detected;
  el.quakeMode.value = detected;
  el.directUdpPorts.value = effectiveDirectPorts("quake");
  if (isWindowsGameMode()) el.gameName.value = quakeDisplayName();
  if (changed && logSelection) {
    log(`Quake protocol auto-detected from executable: ${detected === "quakeworld" ? "QuakeWorld / ezQuake (UDP 27500)" : "NetQuake (UDP 26000)"}.`);
  }
}

function quakeDisplayName(): string {
  return quakeMode() === "quakeworld" ? "Quake — QuakeWorld / ezQuake" : "Quake — NetQuake";
}

function getDirectProfile(id?: string): DirectProfile {
  const profileId = id || el.directProfile.value || defaultConfig.direct_profile;
  return directProfiles[profileId] || directProfiles.custom;
}

function updateLoggingUi() {
  const enabled = el.loggingEnabled.checked;
  el.log.hidden = !enabled;
  el.copyLogBtn.hidden = !enabled;
}

async function updateSessionLogPreference() {
  sessionLogEnabled = false;
  try {
    const path = await invoke<string>("set_session_log_enabled", { enabled: el.loggingEnabled.checked });
    sessionLogEnabled = el.loggingEnabled.checked;
    el.sessionLogPath.textContent = sessionLogEnabled ? `Session log · ${path}` : "";
  } catch (error) {
    el.sessionLogPath.textContent = el.loggingEnabled.checked ? `Could not write gnh.log · ${error}` : "";
  }
}

async function persistLoggingSettings() {
  const previous = config.logging_enabled !== false;
  el.loggingEnabled.disabled = true;
  updateLoggingUi();
  try {
    config = formToConfig();
    await invoke("save_config", { cfg: config });
  } catch (error) {
    config.logging_enabled = previous;
    el.loggingEnabled.checked = previous;
    updateLoggingUi();
    throw error;
  } finally {
    await updateSessionLogPreference();
    el.loggingEnabled.disabled = false;
  }
}

function log(message: string) {
  if (!el.loggingEnabled.checked) return;
  const time = new Date().toLocaleTimeString();
  const entry = `[${time}] ${message}`;
  el.log.textContent = `${entry}\n` + el.log.textContent;
  if (sessionLogEnabled) {
    void invoke("append_session_log", { entry }).catch(error => {
      sessionLogEnabled = false;
      el.sessionLogPath.textContent = `Could not write gnh.log · ${error}`;
    });
  }
}

async function copyLog() {
  if (!el.loggingEnabled.checked) return;
  const text = el.log.textContent || "";
  if (!text.trim()) {
    log("Log is empty; nothing to copy.");
    return;
  }
  await navigator.clipboard.writeText(text);
  const previousLabel = el.copyLogBtn.textContent || "Copy log";
  el.copyLogBtn.textContent = "Copied!";
  window.setTimeout(() => {
    el.copyLogBtn.textContent = previousLabel;
  }, 1200);
}

function setStatus(message: string, kind: "ok" | "warn" | "bad" = "ok") {
  el.status.textContent = message;
  el.status.className = `status-pill action-status ${kind}`;
}

function isEmulatorProfile(id: string): boolean {
  return ["emulator_mesen", "emulator_mesen_s", "emulator_project64", "emulator_dolphin", "emulator_kega_fusion"].includes(id);
}

function activeAppMode(): string {
  if (el.appMode.value !== "emulator") return el.appMode.value;
  return el.emulatorProfile.value === "pcem" ? "pcem" : "direct_game";
}

function selectedProfileCanTunnel(): boolean {
  if (activeAppMode() === "dosbox") {
    const profile = selectedDosboxProfile();
    return Boolean(profile && profile.network_mode !== "none");
  }
  return getDirectProfile().tunnelReady !== false;
}

function updateButtons() {
  const runnable = selectedProfileCanTunnel();
  el.bridgeState.textContent = sessionTransitioning
    ? "Resetting"
    : bridgeRunning
      ? "Running"
      : "Stopped";
  el.startBridgeBtn.disabled = bridgeRunning || sessionTransitioning || !runnable || activeAppMode() === "dosbox";
  el.stopBridgeBtn.disabled = !bridgeRunning || sessionTransitioning;
  el.hostBtn.disabled = sessionTransitioning || !runnable;
  el.joinBtn.disabled = sessionTransitioning || joinRoomBusy || !runnable;
  el.checkFirewallBtn.disabled = sessionTransitioning;
  el.repairFirewallBtn.disabled = sessionTransitioning;
  el.browseServerExeBtn.disabled = sessionTransitioning || (profileUsesDedicatedToggle() && !useDedicatedServer());
  el.directGameArguments.disabled = sessionTransitioning;
  el.directServerExe.disabled = sessionTransitioning || (profileUsesDedicatedToggle() && !useDedicatedServer());
  el.directServerArguments.disabled = sessionTransitioning || (profileUsesDedicatedToggle() && !useDedicatedServer());
  el.useDedicatedServer.disabled = sessionTransitioning || joinRoomBusy
    || (lastDirectRole === "join" && matchedJoinRoom()?.dedicated != null)
    || detectedLocalDedicatedServer();
  el.patchHostsBtn.disabled = sessionTransitioning;
  el.addGtaServerBtn.disabled = sessionTransitioning || bridgeRunning;
  el.emulatorProfile.disabled = sessionTransitioning || joinRoomBusy;
  el.screenMirrorUpnpEnabled.disabled = sessionTransitioning;
  el.chatOverlayEnabled.disabled = sessionTransitioning;
  el.chatOverlayNick.disabled = sessionTransitioning;
  el.chatOverlayRoom.textContent = bridgeRunning ? el.roomCode.value.trim().toUpperCase() : "assigned on Host/Join";
}

function resetBridgeCounters() {
  el.linkMode.textContent = "—";
  el.peerCount.textContent = "0";
  el.capPackets.textContent = "0";
  el.relayTx.textContent = "0";
  el.relayRx.textContent = "0";
  el.relayRtt.textContent = "0";
  el.injected.textContent = "0";
  el.dropped.textContent = "0";
}

function wait(milliseconds: number) {
  return new Promise<void>((resolve) => window.setTimeout(resolve, milliseconds));
}

function profileUsesDedicatedToggle(_profileId = el.directProfile.value): boolean {
  const profile = getDirectProfile(_profileId);
  return profile.protocol !== "native_room" && !profile.inGameHostOnly;
}

function matchedJoinRoom(profileId = el.directProfile.value, role: DirectRole = lastDirectRole) {
  return role === "join" && matchedDirectRoom?.profileId === profileId
    && matchedDirectRoom.roomCode === el.roomCode.value.trim().toUpperCase() ? matchedDirectRoom : null;
}

function detectedLocalDedicatedServer(profileId = el.directProfile.value, role: DirectRole = lastDirectRole): boolean {
  return role === "host" && detectedDedicatedHost?.profileId === profileId
    && detectedDedicatedHost.roomCode === el.roomCode.value.trim().toUpperCase();
}

function clearDetectedDedicatedHost() {
  const restoreHostSettings = detectedLocalDedicatedServer();
  detectedDedicatedHost = null;
  if (restoreHostSettings) {
    el.directGameArguments.value = configuredGameArgumentsFor();
    el.directUdpPorts.value = configuredDirectPorts();
    updateDirectProfileUi(false);
  }
}

function useDedicatedServer(profileId = el.directProfile.value, role: DirectRole = lastDirectRole): boolean {
  const profile = getDirectProfile(profileId);
  if (profile.protocol === "native_room" || profile.inGameHostOnly) return false;
  if (!profileUsesDedicatedToggle(profileId) || detectedLocalDedicatedServer(profileId, role)) return true;
  const values = config.direct_use_dedicated_server || {};
  return matchedJoinRoom(profileId, role)?.dedicated ?? values[`${profileId}:${role}`] ?? values[profileId]
    ?? Boolean(getDirectProfile(profileId).defaultDedicatedServerEnabled);
}

function directAutoLaunch(profileId: string, role: DirectRole): boolean {
  return config.direct_game_auto_launch?.[`${profileId}:${role}`] ?? (config.launch_direct_game !== false);
}

function activeDirectSupport(
  profileId = el.directProfile.value,
  dedicated = useDedicatedServer(profileId),
): DirectSupport {
  const profile = getDirectProfile(profileId);
  if (!profile.dedicatedServerToggle) return profile.support;
  return dedicated
    ? (profile.dedicatedSupport || profile.support)
    : (profile.inGameSupport || profile.support);
}

function gameArgumentsConfigKey(
  profileId = el.directProfile.value,
  dedicated = useDedicatedServer(profileId),
  role: DirectRole = lastDirectRole,
): string {
  const profile = getDirectProfile(profileId);
  let modeKey = profile.dedicatedServerToggle
    ? `${profileId}:${dedicated ? "dedicated" : "ingame"}`
    : profileId;
  if (profileId === "quake") modeKey = `${modeKey}:${quakeMode()}`;
  return `${modeKey}:${role}`;
}

function defaultGameArgumentsForProfile(
  profileId = el.directProfile.value,
  dedicated = useDedicatedServer(profileId),
  role: DirectRole = lastDirectRole,
): string {
  const profile = getDirectProfile(profileId);
  if (profileId === "quake") {
    if (quakeMode() === "quakeworld" && role === "join") return "+connect {connect}";
    return "";
  }
  if (profile.dedicatedServerToggle && !dedicated && !profile.roleSpecificGameArguments) return profile.inGameGameArguments || "";
  if (!dedicated && role === "host" && profile.defaultInGameHostGameArguments !== undefined) {
    return profile.defaultInGameHostGameArguments;
  }
  if (profile.roleSpecificGameArguments) {
    return role === "host"
      ? (profile.defaultHostGameArguments || "")
      : (profile.defaultJoinGameArguments || "");
  }
  return profile.defaultGameArguments || "";
}

function configuredGameArgumentsFor(
  profileId = el.directProfile.value,
  dedicated = useDedicatedServer(profileId),
  role: DirectRole = lastDirectRole,
): string {
  const values = config.direct_game_arguments || {};
  const exactKey = gameArgumentsConfigKey(profileId, dedicated, role);
  if (profileId === "quake" && Object.prototype.hasOwnProperty.call(values, `quakeworld:${role}`)
      && quakeMode() === "quakeworld" && !Object.prototype.hasOwnProperty.call(values, exactKey)) {
    return values[`quakeworld:${role}`];
  }
  if (Object.prototype.hasOwnProperty.call(values, exactKey)) {
    const value = values[exactKey] || "";
    if (profileId === "brothers_in_arms_earned_in_blood" && role === "join" && value.trim() === "{connect}") return "";
    return value;
  }
  const profile = getDirectProfile(profileId);
  const preset = defaultGameArgumentsForProfile(profileId, dedicated, role);
  const previousModeKey = exactKey.slice(0, -(role.length + 1));
  // Shared arguments from an older install may describe its last-used mode.
  // A known room mode selects its own JOIN preset when there are only old
  // profile-wide arguments. Those may have been saved for the other mode.
  const useRoomPreset = profile.dedicatedServerToggle && matchedJoinRoom(profileId, role)?.dedicated != null;
  const legacy = values[previousModeKey] ?? (useRoomPreset ? undefined : values[profileId]);
  if (legacy === undefined) return preset;
  if (profileId === "sin_gold" && role === "join" && /^connect\s+127\.0\.0\.1:27015$/i.test(legacy.trim())) return preset;
  if (profileId === "brothers_in_arms_earned_in_blood" && role === "join" && legacy.trim() === "{connect}") return "";
  // Older builds saved a shared blank for these games. A new, explicit blank
  // in the role-specific field is still respected by the exact-key check above.
  if (role === "join" && !legacy.trim()
      && ((useRoomPreset && dedicated) || ["terraria", "sin_gold", "rollercoaster_tycoon_2", "sm64coopdx"].includes(profileId))) return preset;
  // A dedicated HOST may have a built-in local player connection of its own.
  // Keep unrelated launch switches when removing a shared JOIN command.
  if (role === "host" && legacy !== profile.defaultGameArguments) {
    const localConnect = /(^|\s)(?:[+-](?:connect|join|joinServer)|--connect|connect)\s+(?:\{connect\}|127\.0\.0\.\d+(?::\d+)?)(?=\s|$)/gi;
    const hostArgs = legacy.replace(localConnect, "$1");
    if (hostArgs !== legacy) return hostArgs.trim() || preset;
  }
  return legacy;
}

function saveDirectRoleFields(profileId = el.directProfile.value || defaultConfig.direct_profile) {
  config.direct_game_arguments ??= {};
  config.direct_game_arguments[gameArgumentsConfigKey(profileId)] = el.directGameArguments.value.trim();
  config.direct_game_auto_launch ??= {};
  const roleKey = `${profileId}:${lastDirectRole}`;
  config.direct_game_auto_launch[roleKey] = el.launchDirectGame.checked;
  if (getDirectProfile(profileId).editablePorts && !matchedJoinRoom(profileId)?.ports) {
    config.direct_game_ports ??= {};
    config.direct_game_ports[roleKey] = el.directUdpPorts.value.trim();
  }
}

function setDirectRoleValue(role: DirectRole) {
  const profileId = el.directProfile.value;
  el.directRole.value = role;
  if (lastDirectRole === role) return;
  saveDirectRoleFields();
  if (role === "join") detectedDedicatedHost = null;
  lastDirectRole = role;
  const dedicated = useDedicatedServer(profileId, role);
  el.useDedicatedServer.checked = dedicated;
  el.directGameArguments.value = configuredGameArgumentsFor(profileId, dedicated, role);
  el.launchDirectGame.checked = directAutoLaunch(profileId, role);
  el.directUdpPorts.value = configuredDirectPorts(profileId);
}

function effectiveDirectPorts(profileId = el.directProfile.value): string {
  const profile = getDirectProfile(profileId);
  if (profileId === "quake") return quakeMode() === "quakeworld" ? "27500" : "26000";
  if (profile.dedicatedServerToggle && !useDedicatedServer(profileId)) {
    return profile.inGamePorts || profile.ports;
  }
  return profile.ports;
}

function configuredDirectPorts(profileId = el.directProfile.value): string {
  if (getDirectProfile(profileId).editablePorts) {
    const roleKey = `${profileId}:${lastDirectRole}`;
    return matchedJoinRoom(profileId)?.ports || config.direct_game_ports?.[roleKey] || effectiveDirectPorts(profileId);
  }
  return effectiveDirectPorts(profileId);
}

function directLocalBasePort(profileId = el.directProfile.value): number {
  const profile = getDirectProfile(profileId);
  // The default config can contain the last selected game's base, such as
  // DirectPlay 2300. Other profiles retain their own generic UDP mapping.
  if (profile.dedicatedServerToggle && !useDedicatedServer(profileId)) {
    return profile.inGameLocalBasePort || profile.localBasePort || 40000;
  }
  if (profile.localBasePort) return profile.localBasePort;
  return 40000;
}

function migrateLegacyAomHostPortArgument(cfg: AppConfig): boolean {
  const gameArguments = { ...(cfg.direct_game_arguments || {}) };
  const keys = [
    "age_of_mythology",
    "age_of_mythology:host",
    "age_of_mythology_titans",
    "age_of_mythology_titans:host",
  ];
  let changed = false;

  for (const key of keys) {
    const current = gameArguments[key];
    if (typeof current !== "string" || !current.trim()) continue;
    const migrated = current
      .replace(/(^|\s)hostPort\s*=\s*2301(?=\s|$)/gi, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (migrated === current.trim()) continue;
    changed = true;
    if (migrated) gameArguments[key] = migrated;
    else delete gameArguments[key];
  }

  if (changed) cfg.direct_game_arguments = gameArguments;
  return changed;
}

function migrateLegacyBattlefield2DirectJoinArgument(cfg: AppConfig): boolean {
  const gameArguments = { ...(cfg.direct_game_arguments || {}) };
  let changed = false;
  for (const key of ["battlefield_2", "battlefield_2:join"]) {
    const current = gameArguments[key];
    if (typeof current !== "string") continue;
    const normalized = current.trim();
    if (!/^\+joinServer\s+127\.0\.0\.1\s+\+port\s+(?:\{connect_port\}|\d+)$/i.test(normalized)) continue;
    delete gameArguments[key];
    changed = true;
  }
  if (changed) cfg.direct_game_arguments = gameArguments;
  return changed;
}

function migrateLegacyMenuJoinArguments(cfg: AppConfig): boolean {
  const localConnect = /^[+-]?connect\s+(?:\{connect\}|127\.0\.0\.1(?::\d{1,5})?)$/i;
  const retiredPresets = {
    rise_of_the_triad_ludicrous: localConnect,
    outlaws_remastered: localConnect,
    sin_reloaded: localConnect,
  };
  const gameArguments = { ...(cfg.direct_game_arguments || {}) };
  let changed = false;
  for (const key of ["openclonk", "openclonk:join", "openclonk:host"]) {
    const value = gameArguments[key]?.trim();
    if (value && /^--nosignup --udpport=-1 --tcpport[ =]111(?:12|22)(?: --join[ =](?:\{connect\}|127\.0\.0\.1:11111))?$/.test(value)) { gameArguments[key] = ""; changed = true; }
  }
  for (const [profileId, preset] of Object.entries(retiredPresets)) {
    for (const key of [profileId, `${profileId}:join`]) {
      const args = gameArguments[key];
      if (typeof args !== "string" || !preset.test(args.trim())) continue;
      delete gameArguments[key];
      changed = true;
    }
  }
  if (changed) cfg.direct_game_arguments = gameArguments;
  return changed;
}

function formToConfig(): AppConfig {
  const executables = { ...(config.direct_game_executables || {}) };
  const currentProfileId = el.directProfile.value || defaultConfig.direct_profile;
  const gameExe = el.directGameExe.value.trim();
  executables[currentProfileId] = gameExe;

  const gameArguments = { ...(config.direct_game_arguments || {}) };
  gameArguments[gameArgumentsConfigKey(currentProfileId)] = el.directGameArguments.value.trim();
  const autoLaunch = { ...(config.direct_game_auto_launch || {}) };
  const directPorts = { ...(config.direct_game_ports || {}) };
  const roleKey = `${currentProfileId}:${lastDirectRole}`;
  const profile = getDirectProfile(currentProfileId);
  const sessionPorts = matchedJoinRoom(currentProfileId)?.ports || detectedLocalDedicatedServer(currentProfileId);
  if (isWindowsGameMode()) autoLaunch[roleKey] = el.launchDirectGame.checked;
  if (profile.editablePorts && !sessionPorts) directPorts[roleKey] = el.directUdpPorts.value.trim();

  const isoImages = { ...(config.direct_iso_images || {}) };
  const isoPath = el.directIsoPath.value.trim();
  if (isoPath) isoImages[currentProfileId] = isoPath;
  else delete isoImages[currentProfileId];

  const servers = { ...(config.direct_server_executables || {}) };
  const serverExe = el.directServerExe.value.trim();
  if (serverExe) servers[currentProfileId] = serverExe;
  else delete servers[currentProfileId];

  const serverArguments = { ...(config.direct_server_arguments || {}) };
  serverArguments[currentProfileId] = el.directServerArguments.value.trim();

  const selectedRelayKey = el.relayNode.value || config.relay_key || defaultConfig.relay_key;
  const selectedRelay = relayCatalogLoaded ? relayCatalog.nodes[selectedRelayKey] : undefined;

  return {
    relay_key: selectedRelayKey,
    relay_url: selectedRelay?.ws_url || config.relay_url || defaultConfig.relay_url,
    update_manifest_url: el.updateManifestUrl.value.trim() || defaultConfig.update_manifest_url,
    update_check_on_startup: el.updateCheckOnStartup.checked,
    logging_enabled: el.loggingEnabled.checked,
    custom_path_cleanup_done: config.custom_path_cleanup_done !== false,
    captured_lan_defaults_v1: config.captured_lan_defaults_v1 !== false,
    chat_overlay_enabled: {
      ...(config.chat_overlay_enabled || {}),
      ...(chatOverlayProfiles.has(currentProfileId) ? { [currentProfileId]: el.chatOverlayEnabled.checked } : {}),
    },
    chat_overlay_nick: el.chatOverlayNick.value.trim(),
    data_transport: el.dataTransport.value,
    pcem_udp_path: el.pcemUdpPath.value,
    udp_relay_host: selectedRelay?.host || config.udp_relay_host || defaultConfig.udp_relay_host,
    udp_relay_port: selectedRelay?.udp_port || config.udp_relay_port || defaultConfig.udp_relay_port,
    pcem_path: el.pcemPath.value.trim(),
    emulator_profile: el.emulatorProfile.value || "pcem",
    screen_mirror_upnp_enabled: el.screenMirrorUpnpEnabled.checked,
    dosbox_root: el.dosboxRoot.value.trim() || defaultConfig.dosbox_root,
    dosbox_profile: el.dosboxProfile.value || defaultConfig.dosbox_profile,
    launch_dosbox_game: el.launchDosboxGame.checked,
    bridge_backend: el.bridgeBackend.value,
    helper_udp_port: Number(el.helperUdpPort.value) || 49000,
    pcem_udp_port: Number(el.pcemUdpPort.value) || 49001,
    adapter_name: el.adapterName.value,
    network_mode: el.networkMode.value,
    room_code: normalizeJoinCode(el.roomCode.value),
    game_name: activeAppMode() === "dosbox"
      ? (selectedDosboxProfile()?.name || "DOSBox")
      : activeAppMode() === "ipxwrapper"
        ? profile.name
        : activeAppMode() === "pcem"
          ? el.gameName.value.trim()
        : currentProfileId === "nfs_rivals"
          ? profile.name
          : currentProfileId === "quake" ? quakeDisplayName() : el.gameName.value.trim(),
    room_public: el.roomPublic.checked,
    app_mode: activeAppMode(),
    direct_role: el.directRole.value,
    direct_profile: currentProfileId,
    direct_protocol: profile.protocol,
    direct_udp_ports: profile.editablePorts
      ? directPorts[roleKey] || effectiveDirectPorts(currentProfileId)
      : effectiveDirectPorts(currentProfileId),
    direct_game_executables: executables,
    direct_game_arguments: gameArguments,
    direct_game_auto_launch: autoLaunch,
    direct_game_ports: directPorts,
    direct_iso_images: isoImages,
    direct_server_executables: servers,
    direct_server_arguments: serverArguments,
    direct_server_argument_presets: config.direct_server_argument_presets || {},
    direct_server_argument_preset: config.direct_server_argument_preset || {},
    direct_use_dedicated_server: { ...(config.direct_use_dedicated_server || {}) },
    direct_add_hosts_entries: {
      ...(config.direct_add_hosts_entries || {}),
    },
    direct_upnp_enabled: {
      ...(config.direct_upnp_enabled || {}),
      [currentProfileId]: !upnpOffProfiles.has(currentProfileId) && el.directUpnpEnabled.checked,
    },
    direct_local_base_port: directLocalBasePort(currentProfileId),
    direct_bind_ip: config.direct_bind_ip || "127.0.0.1",
    direct_target_ip: config.direct_target_ip || "127.0.0.1",
    launch_pcem: el.launchPcem.checked,
    launch_direct_game: config.launch_direct_game !== false,
    pcem_ip: el.pcemIp.value.trim(),
    peer_ip: el.peerIp.value.trim(),
    capture_ip: config.capture_ip !== false,
    capture_arp: config.capture_arp !== false,
    capture_ipx: config.capture_ipx !== false,
    forward_to_relay: config.forward_to_relay !== false,
    inject_received: config.inject_received !== false,
  };
}

function callOfDutySetValue(argumentsText: string, name: string): string | null {
  const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = argumentsText.match(new RegExp(`\\+set\\s+${escapedName}\\s+(?:\"([^\"]+)\"|'([^']+)'|([^\\s]+))`, "i"));
  return (match?.[1] || match?.[2] || match?.[3] || "").trim() || null;
}

function ensureCallOfDutyDedicatedClientArguments(value: string, serverArguments = ""): string {
  let result = value.trim();
  // Recognized former helper default; preserve unrelated custom arguments.
  const oldServerPreset = "+set fs_game CoD1MeatBots_RC2 +set dedicated 1 +exec server_ded.cfg +set net_ip 127.0.0.1 +set net_port 28960 +map_rotate";
  if (result === oldServerPreset || result === `${oldServerPreset} +connect {connect}`) {
    result = "+set fs_game CoD1MeatBots_RC2 +set net_port 28961";
  }
  const serverFsGame = callOfDutySetValue(serverArguments, "fs_game");
  if (serverFsGame && !/\+set\s+fs_game(?:\s|$)/i.test(result)) {
    result = `+set fs_game ${serverFsGame}${result ? ` ${result}` : ""}`;
  }
  if (!/\+set\s+net_port(?:\s|$)/i.test(result)) {
    result = `+set net_port 28961${result ? ` ${result}` : ""}`;
  }
  if (!/(?:^|\s)\+connect(?:\s|$)/i.test(result)) {
    result = `${result}${result ? " " : ""}+connect {connect}`;
  }
  return result.trim();
}

function ensureCallOfDutyDedicatedServerArguments(value: string): string {
  let result = value.trim() || "+set dedicated 1 +exec server.cfg";
  if (!/\+set\s+net_ip(?:\s|$)/i.test(result)) {
    result += " +set net_ip 127.0.0.1";
  }
  if (!/\+set\s+net_port(?:\s|$)/i.test(result)) {
    result += " +set net_port 28960";
  }
  if (!/(?:^|\s)\+(?:map|devmap|map_rotate)(?:\s|$)/i.test(result)) {
    result += " +map_rotate";
  }
  return result.trim();
}

function configuredServerArgumentsAreExplicitlyBlank(profileId = el.directProfile.value): boolean {
  const values = config.direct_server_arguments || {};
  return Object.prototype.hasOwnProperty.call(values, profileId)
    && !(values[profileId] || "").trim();
}

function normalizeSpecialProfileArguments(profileId = el.directProfile.value) {
  if (profileId === "quake3") {
    el.directServerArguments.value = el.directServerArguments.value.replace(/^ioq3ded\.x86_64\.exe\s+(?=\+)/i, "");
  }
  if (profileId === "brothers_in_arms_earned_in_blood" && el.directRole.value === "join"
    && el.directGameArguments.value.trim() === "{connect}") {
    el.directGameArguments.value = "";
  }
  if (profileId === "tribes2" && el.directRole.value === "join") {
    const current = el.directGameArguments.value.trim();
    // Tribes 2 uses a real command-line switch: -connect ip:port. Migrate
    // earlier test values that omitted the dash, used the wrong 2800 port, or
    // only supplied -nologin. {connect} expands to 127.0.0.1:28000 here.
    if (
      current === "-nologin"
      || current === "-nologin connect 127.0.0.1:2800"
      || current === "-nologin connect 127.0.0.1:28000"
      || current === "-nologin -connect 127.0.0.1:2800"
      || current === "-nologin -connect 127.0.0.1:28000"
    ) {
      el.directGameArguments.value = "-nologin -connect {connect}";
    }
  }

  if (profileId === "codename_eagle" && el.directRole.value === "join") {
    const current = el.directGameArguments.value.trim();
    // H272 replaces the old guessed direct-connect profile with the captured
    // native LAN browser flow. Clear only the stale CE helper-connect presets;
    // leave any unrelated user-supplied custom arguments alone.
    if (
      current === "+connect {connect}"
      || current === "+connect 127.0.0.1:40000"
      || current === "+connect 127.0.0.1:24711"
    ) {
      el.directGameArguments.value = "";
    }
  }

  if (profileId === "flatout2") {
    const current = el.directGameArguments.value.trim();
    const role = el.directRole.value;
    // H276 replaces the old unverified v1.2 -host/-join preset with the native
    // LAN browser flow captured between the two PCs. Clear only our previous
    // FlatOut helper presets; preserve unrelated user custom arguments.
    if (
      (role === "host" && current === "-host -lan -private_addr=127.0.0.1")
      || (role === "join" && (
        current === "-join={connect} -lan"
        || current === "-join=127.0.0.1:23756 -lan"
        || current === "-join=127.0.0.1:40000 -lan"
      ))
    ) {
      el.directGameArguments.value = "";
    }
  }

  if (profileId === "wheel_of_time") {
    const gameExe = el.directGameExe.value.trim();
    const currentServer = el.directServerExe.value.trim();
    if (!currentServer || /(?:^|[\\/])(?:WoTServCon|ucc)\.exe$/i.test(currentServer)) {
      el.directServerExe.value = /[\\/]WoT\.exe$/i.test(gameExe) ? gameExe : defaultConfig.direct_server_executables?.wheel_of_time || "";
    }
    const serverArgs = el.directServerArguments.value.trim();
    if (/^ucc(?:\.exe)?\s+server\s+|^server\s+Arena_01\.wot\?game=WOT\.giMPArena$|^Arena_01\.wot\?Listen(?:\s+-lanplay)?$/i.test(serverArgs)) {
      el.directServerArguments.value = "Arena_01.wot -server";
    }
  }

  if ((profileId === "serious_sam_fe" || profileId === "serious_sam_se") && el.directRole.value === "join") {
    const current = el.directGameArguments.value.trim();
    if (
      current === "+connect {connect} +quickjoin"
      || current === "+connect 127.0.0.1:40000 +quickjoin"
      || current === "+connect 127.0.0.1:40000"
      || current === "+connect 127.0.0.1 +port {connect_port} +quickjoin"
      || current === "+connect 127.0.0.1 +port 25600 +quickjoin"
    ) {
      el.directGameArguments.value = "+connect 127.0.0.1 +port {connect_port}";
    }
  }

  if (profileId === "igi2") {
    // h172: migrate the bad manual-connect experiments from h169/h170.
    // IGI2's tested path is its own LAN browser; stale command-line values
    // such as "connect 127.0.0.1" keep changing how the game starts and make
    // discovery tests incomparable.
    const current = el.directGameArguments.value.trim();
    const normalized = current.toLowerCase();
    if (
      normalized === "connect 127.0.0.1"
      || normalized === "+connect 127.0.0.1"
      || normalized === "-connect 127.0.0.1"
      || /^127\.0\.0\.1\s+26001(?:\s+\S+)?$/i.test(current)
    ) {
      el.directGameArguments.value = "";
    }
  }

  if (profileId !== "call_of_duty" || !useDedicatedServer(profileId)) return;

  const serverBlankByUser = configuredServerArgumentsAreExplicitlyBlank(profileId);
  const normalizedServerArguments = serverBlankByUser
    ? ""
    : ensureCallOfDutyDedicatedServerArguments(el.directServerArguments.value);
  el.directServerArguments.value = normalizedServerArguments;
  // 0.6.343: do not rewrite the visible/saved Game launch arguments field.
  // Required CoD dedicated-client transport switches are injected into a local
  // launch-command copy in launchDirectPrograms(), so custom user arguments
  // remain exactly editable while the helper still guarantees net_port/connect.
}

function configToForm(cfg: Partial<AppConfig>) {
  const paths = cfg.direct_game_executables;
  if (paths?.toca2 && (!paths.toca2_ipx || paths.toca2_ipx === defaultConfig.direct_game_executables?.toca2_ipx)) {
    paths.toca2_ipx = paths.toca2;
  }
  // Old mode-specific presets also apply when the room launches the opposite role.
  const args = cfg.direct_game_arguments || {};
  for (const key of Object.keys(args)) {
    if (/^wheel_of_time(?::|$)/.test(key) && /^(?:Arena_01\.wot\?Listen(?:\s+-lanplay)?|open\s+127\.0\.0\.[12](?::7777)?)$/i.test(args[key].trim())) args[key] = "";
  }
  const server = cfg.direct_server_arguments;
  if (server && /^(?:Arena_01\.wot\?Listen(?:\s+-lanplay)?)?$/i.test((server.wheel_of_time || "").trim())) {
    server.wheel_of_time = "Arena_01.wot -server";
  }
  const savedRelayKey = cfg.relay_key || defaultConfig.relay_key;
  if (Array.from(el.relayNode.options).some((option) => option.value === savedRelayKey)) {
    el.relayNode.value = savedRelayKey;
  }
  el.updateManifestUrl.value = cfg.update_manifest_url || defaultConfig.update_manifest_url;
  el.updateCheckOnStartup.checked = cfg.update_check_on_startup !== false;
  el.loggingEnabled.checked = cfg.logging_enabled !== false;
  el.chatOverlayNick.value = cfg.chat_overlay_nick || "";
  updateLoggingUi();
  const savedAppMode = cfg.app_mode || "pcem";
  el.appMode.value = savedAppMode === "pcem" ? "emulator" : savedAppMode;
  el.emulatorProfile.value = isEmulatorProfile(cfg.emulator_profile || "") ? cfg.emulator_profile! : "pcem";
  el.screenMirrorUpnpEnabled.checked = cfg.screen_mirror_upnp_enabled === true;
  el.dosboxRoot.value = cfg.dosbox_root || defaultConfig.dosbox_root;
  el.launchDosboxGame.checked = cfg.launch_dosbox_game !== false;
  const requestedDosboxProfile = cfg.dosbox_profile || defaultConfig.dosbox_profile;
  if (dosboxProfiles.some((profile) => profile.key === requestedDosboxProfile)) {
    el.dosboxProfile.value = requestedDosboxProfile;
  } else if (dosboxProfiles.length) {
    el.dosboxProfile.value = dosboxProfiles[0].key;
  }
  el.dataTransport.value = cfg.data_transport || "udp";
  el.pcemUdpPath.value = cfg.pcem_udp_path === "relay" ? "relay" : "p2p";
  el.directRole.value = cfg.direct_role || "join";
  lastDirectRole = el.directRole.value === "host" ? "host" : "join";
  el.roomCode.value = cfg.room_code || "";
  const legacyRequestedProfile = cfg.direct_profile === "custom_tcp" ? "custom" : (cfg.direct_profile || "quake3");
  el.quakeMode.value = quakeModeForConfig(cfg);
  const requestedProfile = legacyRequestedProfile === "toca2" ? "toca2_ipx" : legacyRequestedProfile === "hexen2_ingame"
    ? "hexen2"
    : legacyRequestedProfile === "hexen2_portals_ingame"
      ? "hexen2_portals"
      : legacyRequestedProfile === "quakeworld"
        ? "quake"
        : legacyRequestedProfile === "starcraft_brood_war"
          ? "starcraft"
          : legacyRequestedProfile === "blood2_nightmare"
            ? "blood2"
            : legacyRequestedProfile === "empire_earth"
              ? "empire_earth_aoc"
              : legacyRequestedProfile === "stronghold_crusader_extreme"
                ? "stronghold_crusader_extreme_ipx"
                : legacyRequestedProfile;
  const normalizedRequestedProfile = directProfiles[requestedProfile] ? requestedProfile : "custom";
  const requestedProfileInfo = getDirectProfile(normalizedRequestedProfile);
  const migratedAppMode = savedAppMode === "direct_game" && requestedProfileInfo.protocol === "ipxwrapper"
    ? "ipxwrapper"
    : savedAppMode === "ipxwrapper" && requestedProfileInfo.protocol !== "ipxwrapper"
      ? "direct_game"
      : savedAppMode;
  const emulatorMode = migratedAppMode === "pcem" || (migratedAppMode === "direct_game" && isEmulatorProfile(normalizedRequestedProfile));
  el.appMode.value = emulatorMode ? "emulator" : migratedAppMode;
  if (migratedAppMode === "pcem") el.emulatorProfile.value = "pcem";
  else if (emulatorMode) el.emulatorProfile.value = normalizedRequestedProfile;
  if (requestedProfileInfo.protocol === "ipxwrapper") lastIpxWrapperProfile = normalizedRequestedProfile;
  else if (!isEmulatorProfile(normalizedRequestedProfile)) lastDirectIpProfile = normalizedRequestedProfile;
  populateDirectProfileOptions(normalizedRequestedProfile, windowsModeForProfile(requestedProfileInfo));
  el.directProfile.value = normalizedRequestedProfile;
  lastDirectProfile = el.directProfile.value;
  const profile = getDirectProfile(el.directProfile.value);
  config.direct_server_argument_presets = cfg.direct_server_argument_presets || {};
  config.direct_server_argument_preset = cfg.direct_server_argument_preset || {};
  config.direct_use_dedicated_server = { ...(cfg.direct_use_dedicated_server || {}) };
  // BF1942 0.6.373: dedicated HOST is the safe default. Preserve any explicit
  // user choice after the first save; only migrate configs that predate the profile.
  if (!Object.prototype.hasOwnProperty.call(config.direct_use_dedicated_server, "battlefield_1942")) {
    config.direct_use_dedicated_server.battlefield_1942 = true;
  }
  // Battlefield Vietnam 0.6.378: mirror the confirmed BF1942 startup order.
  // Existing configs keep an explicit user choice; older configs default to dedicated HOST mode.
  if (!Object.prototype.hasOwnProperty.call(config.direct_use_dedicated_server, "battlefield_vietnam")) {
    config.direct_use_dedicated_server.battlefield_vietnam = true;
  }
  if (el.directProfile.value === "wheel_of_time") {
    const savedWheelServer = (cfg.direct_server_executables || {}).wheel_of_time || "";
    // H282 migration for older controller/UCC presets. Keep dedicated mode on
    // so normalizeSpecialProfileArguments can replace them with WoT.exe dedicated mode.
    if (/(?:^|[\\/])(?:WoTServCon|ucc)\.exe$/i.test(savedWheelServer)) {
      config.direct_use_dedicated_server.wheel_of_time = true;
    }
  }
  if (legacyRequestedProfile === "hexen2_ingame") config.direct_use_dedicated_server.hexen2 = false;
  if (legacyRequestedProfile === "hexen2_portals_ingame") config.direct_use_dedicated_server.hexen2_portals = false;
  config.direct_add_hosts_entries = { ...(cfg.direct_add_hosts_entries || {}) };
  config.direct_upnp_enabled = { ...(cfg.direct_upnp_enabled || {}) };
  el.useDedicatedServer.checked = useDedicatedServer(el.directProfile.value);
  el.directUpnpEnabled.checked = !upnpOffProfiles.has(el.directProfile.value)
    && Boolean(config.direct_upnp_enabled[el.directProfile.value]);
  config.direct_game_ports = { ...(cfg.direct_game_ports || {}) };
  const portKey = `${el.directProfile.value}:${lastDirectRole}`;
  if (profile.editablePorts && !matchedJoinRoom()?.ports
      && legacyRequestedProfile === el.directProfile.value && config.direct_game_ports[portKey] === undefined
      && cfg.direct_udp_ports?.trim()) config.direct_game_ports[portKey] = cfg.direct_udp_ports.trim();
  el.directUdpPorts.value = configuredDirectPorts();
  const executables = cfg.direct_game_executables || {};
  el.directGameExe.value = executables[el.directProfile.value] ?? defaultConfig.direct_game_executables?.[el.directProfile.value] ?? "";
  const isoImages = cfg.direct_iso_images || {};
  el.directIsoPath.value = isoImages[el.directProfile.value] || isoImages[cfg.direct_profile || ""] || "";
  config.direct_game_arguments = { ...(cfg.direct_game_arguments || {}) };
  config.direct_game_auto_launch = { ...(cfg.direct_game_auto_launch || {}) };
  config.launch_direct_game = cfg.launch_direct_game !== false;
  if (legacyRequestedProfile !== el.directProfile.value && Object.prototype.hasOwnProperty.call(config.direct_game_arguments, legacyRequestedProfile)
      && !Object.prototype.hasOwnProperty.call(config.direct_game_arguments, el.directProfile.value)) {
    config.direct_game_arguments[el.directProfile.value] = config.direct_game_arguments[legacyRequestedProfile];
  }
  const servers = cfg.direct_server_executables || {};
  el.directServerExe.value = servers[el.directProfile.value]
    || (["battlefield_vietnam", "opensoldat", "soldat", "midnight_club_la"].includes(el.directProfile.value) ? defaultConfig.direct_server_executables?.[el.directProfile.value] : "")
    || "";
  el.directGameArguments.value = configuredGameArgumentsFor();
  const serverArguments = cfg.direct_server_arguments || {};
  el.directServerArguments.value = Object.prototype.hasOwnProperty.call(serverArguments, el.directProfile.value)
    ? serverArguments[el.directProfile.value]
    : (profile.defaultServerArguments || "");
  normalizeSpecialProfileArguments(el.directProfile.value);
  el.pcemPath.value = cfg.pcem_path || "";
  el.bridgeBackend.value = cfg.bridge_backend || "pcap";
  el.helperUdpPort.value = String(cfg.helper_udp_port || 49000);
  el.pcemUdpPort.value = String(cfg.pcem_udp_port || 49001);
  // Only rename the old default. A custom room name belongs to the player.
  el.gameName.value = cfg.app_mode === "direct_game" && profile.legacyName && cfg.game_name === profile.legacyName
    ? profile.name
    : cfg.game_name || "";
  el.roomPublic.checked = cfg.room_public !== false;
  el.networkMode.value = cfg.network_mode || "tcp";
  el.launchPcem.checked = cfg.launch_pcem !== false;
  el.launchDirectGame.checked = directAutoLaunch(el.directProfile.value, lastDirectRole);
  el.pcemIp.value = cfg.pcem_ip || defaultConfig.pcem_ip;
  el.peerIp.value = cfg.peer_ip || defaultConfig.peer_ip;
  window.dispatchEvent(new Event("gnh-config-loaded"));
}



const nfsSeriesOrder: Record<string, number> = {
  nfs2: 2,
  nfs3: 3,
  nfs_high_stakes: 4,
  nfs_porsche: 5,
  nfs_hp2: 6,
  nfs_underground: 7,
  nfs_underground2: 8,
  nfs_most_wanted: 9,
  nfs_prostreet: 10,
  nfs_shift: 11,
  nfs_rivals: 12,
};

const dungeonKeeperSeriesOrder: Record<string, string> = {
  dungeon_keeper: "Dungeon Keeper 01",
  dungeon_keeper_deeper_dungeons: "Dungeon Keeper 02",
  dungeon_keeper2: "Dungeon Keeper 03",
  openkeeper: "Dungeon Keeper 04",
};

const jediSeriesOrder: Record<string, string> = {
  jedi_knight: "Star Wars Jedi Knight 01",
  jedi_knight_mots: "Star Wars Jedi Knight 02",
  jedi_academy: "Star Wars Jedi Knight 03",
};

const gtaConnectedSeriesOrder: Record<string, string> = {
  gta_3_gtac: "Grand Theft Auto 01",
  gta_vice_city_gtac: "Grand Theft Auto 02",
  gta_san_andreas_gtac: "Grand Theft Auto 03",
  gta_4_gtac: "Grand Theft Auto 04",
};

function directProfileSortName(id: string, profile: DirectProfile): string {
  const dungeonKeeperSortName = dungeonKeeperSeriesOrder[id];
  if (dungeonKeeperSortName) return dungeonKeeperSortName;
  const jediSortName = jediSeriesOrder[id];
  if (jediSortName) return jediSortName;
  const gtaSortName = gtaConnectedSeriesOrder[id];
  if (gtaSortName) return gtaSortName;

  const nfsNumber = nfsSeriesOrder[id];
  return nfsNumber
    ? `Need for Speed ${String(nfsNumber).padStart(2, "0")}`
    : profile.name;
}

function directGameEntries() {
  return Object.entries(directProfiles)
    .filter(([id]) => id !== "custom" && id !== "directplay_generic")
    .sort((a, b) => directProfileSortName(a[0], a[1]).localeCompare(directProfileSortName(b[0], b[1]), undefined, { sensitivity: "base" }));
}

type WindowsGameMode = "direct_game" | "ipxwrapper";
type GlobalGameSearchResult = {
  value: string;
  mode: "direct_game" | "ipxwrapper" | "dosbox";
  profileId: string;
  name: string;
  category: string;
  searchText: string;
};

function isWindowsGameMode(value = activeAppMode()): value is WindowsGameMode {
  return value === "direct_game" || value === "ipxwrapper";
}

function windowsModeForProfile(profile: DirectProfile): WindowsGameMode {
  return profile.protocol === "ipxwrapper" ? "ipxwrapper" : "direct_game";
}

function directProfileAllowedInMode(id: string, mode: WindowsGameMode): boolean {
  const profile = directProfiles[id];
  if (!profile) return false;
  if (mode === "ipxwrapper") return profile.protocol === "ipxwrapper" && id !== "custom" && id !== "directplay_generic";
  return profile.protocol !== "ipxwrapper";
}

function preferredDirectProfileForMode(mode: WindowsGameMode): string {
  const preferred = mode === "ipxwrapper" ? lastIpxWrapperProfile : lastDirectIpProfile;
  if (directProfileAllowedInMode(preferred, mode)) return preferred;
  const first = directGameEntries().find(([, profile]) => windowsModeForProfile(profile) === mode)?.[0];
  if (first) return first;
  return mode === "direct_game" ? "custom" : defaultConfig.direct_profile;
}

function populateDirectProfileOptions(preferredProfile?: string, modeOverride?: WindowsGameMode) {
  const mode: WindowsGameMode = modeOverride || (activeAppMode() === "ipxwrapper" ? "ipxwrapper" : "direct_game");
  const requested = preferredProfile && directProfileAllowedInMode(preferredProfile, mode)
    ? preferredProfile
    : (el.appMode.value === "emulator" && el.emulatorProfile.value !== "pcem" ? el.emulatorProfile.value : preferredDirectProfileForMode(mode));
  el.directProfile.innerHTML = "";

  const emulator = el.appMode.value === "emulator" && el.emulatorProfile.value !== "pcem";
  const entries = directGameEntries().filter(([id, profile]) => windowsModeForProfile(profile) === mode
    && (emulator ? id === el.emulatorProfile.value : !isEmulatorProfile(id)));
  const group = document.createElement("optgroup");
  group.label = mode === "ipxwrapper" ? "Windows IPXWrapper games" : "Direct IP / DirectPlay / Native games";
  for (const [id, profile] of entries) {
    const option = document.createElement("option");
    option.value = id;
    const protocolLabel = profile.protocol === "directplay"
      ? "DirectPlay"
      : profile.protocol === "mixed"
        ? "TCP+UDP"
        : profile.protocol === "ipxwrapper"
          ? "IPXWrapper"
          : profile.protocol === "native"
            ? "Native"
            : profile.protocol === "native_room"
              ? "Native + GNH room"
            : profile.protocol.toUpperCase();
    option.textContent = id === "quake"
      ? "Quake — NetQuake UDP 26000 / QuakeWorld UDP 27500"
      : mode === "ipxwrapper"
        ? profile.name
        : `${profile.name} — ${protocolLabel}${profile.ports ? ` ${profile.ports}` : ""}`;
    group.appendChild(option);
  }
  if (group.children.length) el.directProfile.appendChild(group);

  if (mode === "direct_game") {
    const customGroup = document.createElement("optgroup");
    customGroup.label = "Custom";
    const customOption = document.createElement("option");
    customOption.value = "custom";
    customOption.textContent = directProfiles.custom.name;
    customGroup.appendChild(customOption);

    const directPlayOption = document.createElement("option");
    directPlayOption.value = "directplay_generic";
    directPlayOption.textContent = `${directProfiles.directplay_generic.name} — DirectPlay 2300-2400 + UDP 47624`;
    customGroup.appendChild(directPlayOption);
    el.directProfile.appendChild(customGroup);
  }

  const selectedOption = Array.from(el.directProfile.options).find((option) => option.value === requested);
  if (selectedOption) el.directProfile.value = requested;
  else if (el.directProfile.options.length) el.directProfile.selectedIndex = 0;
}

function allGlobalGameSearchResults(): GlobalGameSearchResult[] {
  const windowsResults: GlobalGameSearchResult[] = directGameEntries().map(([id, profile]) => {
    const mode = windowsModeForProfile(profile);
    const category = isEmulatorProfile(id) ? "Emulator Multiplayer" : mode === "ipxwrapper" ? "Windows IPXWrapper" : "Direct IP / DirectPlay / Native";
    const protocol = profile.protocol === "directplay"
      ? "DirectPlay"
      : profile.protocol === "mixed"
        ? "TCP UDP"
        : profile.protocol;
    return {
      value: `${mode}:${id}`,
      mode,
      profileId: id,
      name: profile.name,
      category,
      searchText: [profile.name, id, category, protocol, profile.legacyName,
        directEngineModLinks[id]?.label, extraGameLinks[id]?.label].filter(Boolean).join(" ").toLocaleLowerCase(),
    };
  });

  const dosboxResults: GlobalGameSearchResult[] = dosboxProfiles.map((profile) => {
    const category = dosboxDisplayMode(profile) === "none" ? "DOSBox local boot" : profile.network_mode === "screenmirror" ? "DOSBox Screen Mirror" : profile.network_mode === "nullmodem" ? "DOSBox NullModem" : "DOSBox IPX";
    return {
      value: `dosbox:${profile.key}`,
      mode: "dosbox",
      profileId: profile.key,
      name: profile.name,
      category,
      searchText: `${profile.name} ${profile.key} ${category} ${profile.network_mode}`.toLocaleLowerCase(),
    };
  });

  return [...windowsResults, ...dosboxResults].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
  );
}

function populateGlobalGameSearchResults(queryValue = el.globalGameSearch.value): GlobalGameSearchResult[] {
  const query = queryValue.trim().toLocaleLowerCase();
  el.globalGameSearchResults.innerHTML = "";
  if (!query) {
    el.globalGameSearchResults.hidden = true;
    return [];
  }

  const matches = allGlobalGameSearchResults().filter((result) => result.searchText.includes(query));
  const categoryOrder = ["Emulator Multiplayer", "Direct IP / DirectPlay / Native", "Windows IPXWrapper", "DOSBox Screen Mirror", "DOSBox IPX", "DOSBox NullModem"];
  for (const category of categoryOrder) {
    const rows = matches.filter((result) => result.category === category);
    if (!rows.length) continue;
    const optgroup = document.createElement("optgroup");
    optgroup.label = category;
    for (const result of rows) {
      const option = document.createElement("option");
      option.value = result.value;
      option.textContent = result.name;
      optgroup.appendChild(option);
    }
    el.globalGameSearchResults.appendChild(optgroup);
  }
  el.globalGameSearchResults.hidden = matches.length === 0;
  return matches;
}

async function activateGlobalGameSearchResult(value: string) {
  const result = allGlobalGameSearchResults().find((item) => item.value === value);
  if (!result) return;

  if (result.mode === "dosbox") {
    el.appMode.value = "dosbox";
    el.dosboxProfile.value = result.profileId;
    config.dosbox_profile = result.profileId;
    updateAppModeUi();
    refreshDosboxProfileUi();
  } else {
    el.appMode.value = isEmulatorProfile(result.profileId) ? "emulator" : result.mode;
    if (isEmulatorProfile(result.profileId)) el.emulatorProfile.value = result.profileId;
    if (result.mode === "ipxwrapper") lastIpxWrapperProfile = result.profileId;
    else if (!isEmulatorProfile(result.profileId)) lastDirectIpProfile = result.profileId;
    populateDirectProfileOptions(result.profileId);
    el.directProfile.value = result.profileId;
    el.directProfile.dispatchEvent(new Event("change"));
    updateAppModeUi();
  }

  el.globalGameSearchResults.value = result.value;
  log(`Global game search selected: ${result.name} (${result.category}).`);
  await saveConfig();
}

function applyGlobalGameSearch() {
  const rawQuery = el.globalGameSearch.value.trim();
  const matches = populateGlobalGameSearchResults(rawQuery);
  if (!rawQuery) return;
  if (!matches.length) {
    log(`No game profile found across all categories for: ${rawQuery}`);
    return;
  }
  const selectedValue = el.globalGameSearchResults.value || matches[0].value;
  activateGlobalGameSearchResult(selectedValue).catch((error) => log(`Game search selection failed: ${error}`));
}

function firstDirectPort(): number | null {
  const firstToken = el.directUdpPorts.value.trim().split(/[;,\s]+/).find(Boolean);
  if (!firstToken) return null;
  const firstPart = firstToken.split("-")[0];
  const value = Number(firstPart);
  return Number.isInteger(value) && value >= 1 && value <= 65535 ? value : null;
}

function resetFirewallUi(message = "Not checked for this profile.") {
  el.firewallBadge.textContent = "Not checked";
  el.firewallBadge.className = "mode-tag caution";
  el.firewallSummary.textContent = message;
}

function simpleDirectPlayerInstructions(profileId: string, profile: DirectProfile, dedicatedEnabled: boolean): string {
  if (profileId === "thug2_coop") return "HOST — Launch THEMOD and press F10 to start co-op. JOIN — Enter the GNH room code, launch THEMOD and press F11 to join. Use matching THUG2 Co-op versions and set host_address=127.0.0.1 and port=5153 in coop.ini on JOIN.";
  if (profileId === "wheel_of_time") return dedicatedEnabled
    ? "HOST — Start WoT.exe with Arena_01.wot -server. JOIN — Select the session in the LAN browser."
    : "HOST — Create a multiplayer game in WoT. JOIN — Select it in the LAN browser. Leave game arguments empty.";
  if (profile.lanDiscovery || ["opensoldat", "soldat", "midnight_club_la", "openkeeper", "red_alert3", "cnc_generals_zero_hour_remastered"].includes(profileId)) return profile.note;
  if (["silent_hill", "jazzpunk", "mega_man_x", "house_of_the_dead_2", "cruisinusa", "subnautica_nitrox", "the_long_dark", "stardew_valley", "longbow2", "prey_2017_coop", "penumbra_overture", "thief2_metal_age", "gothic_coop", "gothic2_coop"].includes(profileId)) return profile.note;
  if (["timeshift", "darkwood", "skyrim_together_reborn", "cultures2", "hidden_dangerous2"].includes(profileId)) return profile.note;
  if (profileId === "crysis") return "HOST: create a co-op campaign and share its co-op code. JOIN: enter the GNH room code, then Co-op game → Join a friend and enter the HOST co-op code. Keep GNH running on both PCs.";
  if (profileId === "terraria") {
    const host = dedicatedEnabled
      ? "On HOST, enable automatic launch and select TerrariaServer.exe. Choose a world in its console if prompted. To play on the HOST PC, use Join via IP with 127.0.0.1 and port 7777."
      : "On HOST, click Host in GNH, then choose Multiplayer > Host & Play in Terraria and use port 7777.";
    return host + " On JOIN, enter the room code in GNH and choose your character. For a manual connection, use Multiplayer > Join via IP with 127.0.0.1 and port 7777.";
  }
  if (profileId === "worms_world_party_remastered") return profile.note;
  if (isRoadRashProfile(profileId)) {
    return "HOST: click Host in GNH, then create a Mano-to-Mano > Host > TCP/IP game. JOIN: enter the GNH room code and click Join, then open Mano-to-Mano > Join > TCP/IP and select the HOST in the game browser. Keep both helpers running during the race.";
  }
  if (["rise_of_the_triad_ludicrous", "turok2_remastered", "blood_refreshed_supply", "outlaws_remastered", "sin_gold", "sin_reloaded"].includes(profileId)) {
    const hostPort = firstDirectPort() || Number(profile.ports);
    const address = `127.0.0.1:${profile.localBasePort}`;
    const lan = "You can also select the HOST in the LAN lobby/server browser.";
    const join = profileId === "sin_gold"
      ? `GNH starts the game with the JOIN argument. In the game console, use connect ${address}. ${lan}`
      : ["rise_of_the_triad_ludicrous", "outlaws_remastered"].includes(profileId)
        ? `Open the LAN lobby and select the HOST, or enter ${address} under Join Address.`
        : "Open the LAN lobby/server browser and select the HOST.";
    return `HOST: click Host in GNH and create a LAN multiplayer server on UDP ${hostPort}. JOIN: enter the room code in GNH first. ${join} Keep GNH running while playing.`;
  }
  if (isEmulatorProfile(profileId)) return profile.note;
  if (profileId === "black_and_white_ultimate") {
    return "HOST: click Host in GNH and launch Ultimate. JOIN: enter the GNH room code and launch Ultimate. Both open Join Online Game > On your Local Network; JOIN selects the HOST computer, then HOST sets up and starts the match. GNH carries discovery and game traffic. Use matching Ultimate versions and maps. Confirmed for two players in a short in-game test.";
  }
  if (profileId === "keeperfx") {
    return "HOST: click Host in GNH, launch keeperfx.exe, then Multiplayer > ENET/UDP > Create Game on port 5556. JOIN: enter the GNH room code and click Join; -connect {connect} joins through 127.0.0.1:40000. Use matching KeeperFX versions and maps. Requires original Dungeon Keeper data. Confirmed in the two-PC GNH test.";
  }
  if (profileId === "jazz_jackrabbit_2") {
    return "HOST: click Host in GNH, launch Jazz2.exe, then New Game > Party Mode > Local Network TCP > Start a new game. Create it before JOIN connects. JOIN: enter the room code and click Join; -connect 127.0.0.1 connects through GNH. Both native TCP and UDP use the adapter. Use matching versions and levels. Confirmed in the two-PC GNH test.";
  }
  if (profileId === "devilutionx") {
    return "HOST: click Host in GNH, then use Multi Player > Client-Server (TCP) > Create Game in DevilutionX. JOIN: enter the GNH room code, click Join, then use Client-Server (TCP) > Join Game and enter 127.0.0.1. Keep TCP port 6112 and the same Diablo/Hellfire mode on both PCs.";
  }
  if (profileId === "morrowind_tes3mp") {
    return dedicatedEnabled
      ? "HOST: select tes3mp.exe and tes3mp-server.exe, then click Host. GNH waits for the local UDP 25565 server and launches your client against it. JOIN: select tes3mp.exe, enter the room code and click Join; --connect uses 127.0.0.1:40000 automatically. Install/configure the Morrowind data and matching TES3MP content first."
      : "HOST: start tes3mp-server.exe manually on UDP 25565, then click Host in GNH. Your local tes3mp.exe connects to 127.0.0.1:25565. JOIN: click Join in GNH; tes3mp.exe connects through 127.0.0.1:40000. Use matching TES3MP versions and plugin lists.";
  }
  if (profileId === "call_of_juarez_bound_in_blood") {
    return "HOST: click Host in GNH and create a LAN match in Bound in Blood on game port 27632. JOIN: select CoJBiBGame_x86.exe, enter the room code and click Join. Launch through GNH; if -join leaves the menu open, select the HOST in the LAN browser. Match the game version and maps.";
  }
  if (profileId === "call_of_juarez") {
    return "HOST: click Host in GNH, then Multiplayer > Create LAN Game; set Server Settings > Game port to 26100. JOIN: select CoJ.exe or CoJ_DX10.exe, enter the room code and click Join. Use -join 127.0.0.1:40001 or select the HOST in the LAN browser after launching through GNH. The helper maps 40001 to captured game port 26100. Match the game version and maps.";
  }
  if (profileId === "brothers_in_arms_earned_in_blood") {
    return "HOST: click Host in GNH and create an Earned in Blood LAN or cooperative Skirmish game. JOIN: select System\\EiB.exe, enter the room code and click Join; leave launch arguments empty, then select the HOST in the multiplayer LAN browser. GNH routes LAN discovery UDP 8777 and gameplay UDP 7777/7778. Use the same GNH version on both PCs; UDP FLOW 8777 shows discovery query/reply traffic. Match game patches, maps and mods.";
  }
  if (profileId === "sm64coopdx") {
    return "HOST: click Host in GNH, launch sm64coopdx, then choose Host > Direct Connection with port 7777. JOIN: enter the GNH room code and click Join; GNH starts Direct Connection to 127.0.0.1:40000 automatically, with a console window. Keep that window open while playing.";
  }
  if (profileId === "srb2") {
    return dedicatedEnabled
      ? "HOST: click Host in GNH and start the selected SRB2 dedicated server on UDP 5029; join it locally at 127.0.0.1:5029. JOIN: enter the GNH room code and click Join; the default -connect argument uses 127.0.0.1:40000."
      : "HOST: click Host in GNH, then create an SRB2 game in Multiplayer > Host Game on UDP 5029. JOIN: enter the GNH room code and click Join; the default -connect argument uses 127.0.0.1:40000. You can also enter that address manually in Specify server address.";
  }
  if (profileId === "insane") {
    return "HOST: click Host in GNH, then create a 1NSANE multiplayer game using TCP/IP. JOIN: enter the GNH room code, click Join, then select Join Game and TCP/IP; use 127.0.0.2 when asked for the host address. Select the same network topology on both PCs; start with Client-Server.";
  }
  if (profileId === "settlers4") {
    return "HOST: click Host in GNH, then create a Gold Edition game in Multiplayer > LAN. JOIN: enter the room code and let GNH launch the game, enter 127.0.0.1 as the host address and click Search Host. Launch both PCs through the same GNH version and keep the helpers running while playing.";
  }
  if (profile.protocol === "native") {
    return `HOST/JOIN: GNH only launches ${profile.name}; it does not create a GNH room or tunnel. Use the game's own Online or LAN menu normally.`;
  }
  if (profileId === "lego_racers_steponit") {
    return "HOST: click Host, launch Step On It and create a LAN/network race normally. JOIN: enter the GNH room code, click Join, launch Step On It and open its LAN room list. On same-LAN tests GNH shadows the physical room beacon so the selected room resolves to the local shim. For a fully verified tunnel, the log must show STEP ON IT FULL GNH PATH CONFIRMED after TCP signaling and bidirectional WebRTC UDP 47219 traffic.";
  }
  if (profile.protocol === "native_room") {
    if (profile.note) return profile.note;
    return "HOST: click Host and share the six-character GNH room code. JOIN: enter the same code and click Join. This profile uses a GNH rendezvous room while its game networking remains native.";
  }
  if (profileId === "atomic_bomberman_fan_remake") {
    return "HOST: Click Host, launch the fan remake and create the TCP/IP game on port 4711. JOIN: enter the GNH room code, click Join, launch the remake and use 127.0.0.1 as the master/server address on port 4711.";
  }
  if (profileId === "battle_city") {
    return "HOST: Click Host, launch Battle City Multiplayer and create the server normally. JOIN: enter the GNH room code, click Join, then connect the remake to 127.0.0.1; GNH carries TCP 2596 and UDP 2597.";
  }
  if (profileId === "knights_and_merchants") {
    return dedicatedEnabled
      ? "HOST: Click Host and let GNH launch KaM_DedicatedServer.exe on TCP 56789, then start KaM Remake. JOIN: enter the GNH room code, click Join and Direct Connect to 127.0.0.1:56789."
      : "HOST: Click Host and start a KaM Remake multiplayer server manually on TCP 56789. JOIN: enter the GNH room code, click Join and Direct Connect to 127.0.0.1:56789.";
  }
  if (profileId === "rollercoaster_tycoon_2") {
    return "HOST: Click Host and let GNH launch the real OpenRCT2 binary, then start a multiplayer server on TCP 11753. JOIN: enter the GNH room code and click Join; GNH resolves OpenLauncher to openrct2.exe and automatically launches `join 127.0.0.1 --port 11753`.";
  }
  if (profileId === "simcity_4") {
    return dedicatedEnabled
      ? "HOST: Click Host and let GNH launch sc4mpserver.exe, then launch sc4mpclient.exe against 127.0.0.1:7240. JOIN: enter the GNH room code, click Join and use sc4mpclient.exe against 127.0.0.1:7240."
      : "HOST: Click Host, run your SC4MP server manually on TCP 7240, then launch sc4mpclient.exe against 127.0.0.1:7240. JOIN: enter the room code, click Join and use 127.0.0.1:7240.";
  }
  if (profileId === "simpsons_hit_and_run") {
    return "HOST: select SHARMPServer.exe and click Host; GNH waits until the RakNet server has bound UDP 7777 before launching Lucas Mod Launcher. JOIN: enter the room code and click Join. On both PCs enable Multiplayer (Beta) once with Host 127.0.0.1 and Port 7777; JOIN's UDP 7777 is tunneled through GNH to the HOST server.";
  }
  if (profileId === "nfs_rivals") {
    const host = dedicatedEnabled
      ? "HOST: Click Host, select TurboRivals.exe as the server program, and let GNH start it with --run-server --entitlements online. Keep EA App running and signed in; launch/join the game through TurboRivals."
      : "HOST: Click Host, then run TurboRivals normally and start its host/server flow. Keep EA App running and signed in.";
    const join = "JOIN: Enter the GNH room code and click Join. In TurboRivals use 127.0.0.1 as the host/server address so its redirector/backend TCP 42127/14219/17502 and UDP 17502-17503 enter GNH. Launch NFS Rivals through TurboRivals/EA App; do not point NFS14.exe UDP 3659 at the helper.";
    return `${host} ${join}`;
  }

  const host = dedicatedEnabled
    ? `HOST: Click Host. GNH starts the selected server for ${profile.name}; then start the game and host normally.`
    : `HOST: Click Host, start ${profile.name} (or let GNH launch it), then create a multiplayer game normally.`;

  let joinAction = "connect to the JOIN target shown above.";
  const joinTarget = profile.connectAddress.toLowerCase();

  if (profile.protocol === "ipxwrapper") {
    joinAction = "open the game's LAN/IPX multiplayer screen and join the hosted game normally.";
  } else if (profileId === "age_of_mythology" || profileId === "age_of_mythology_titans") {
    joinAction = "open Multiplayer > Direct IP and enter the JOIN target shown above.";
  } else if (profile.protocol === "directplay") {
    joinAction = "open the game's LAN/Internet multiplayer screen and join the host; if it asks for an address, use the JOIN target shown above.";
  } else if (
    joinTarget.includes("lan browser")
    || joinTarget.includes("search lan")
    || joinTarget.includes("lan (udp)")
    || joinTarget.includes("normal most wanted lan")
    || joinTarget.includes("normal prostreet lan")
    || joinTarget.includes("normal shift lan")
  ) {
    joinAction = "open the game's normal LAN/multiplayer browser and select the host.";
  }

  const join = `JOIN: Enter the room code, click Join, start ${profile.name} (or let GNH launch it), then ${joinAction}`;
  return `${host} ${join}`;
}

function updateDirectProfileUi(applyPreset = false) {
  const profile = getDirectProfile();
  el.chatOverlaySettings.hidden = !chatOverlayProfiles.has(el.directProfile.value);
  el.chatOverlayEnabled.checked = Boolean(config.chat_overlay_enabled?.[el.directProfile.value]);
  const isQuake = el.directProfile.value === "quake";
  // Quake protocol is detected from the selected client/server executable.
  // Keep the legacy selector hidden as a fallback for old saved configs.
  el.quakeModeField.hidden = true;
  if (isQuake) refreshAutomaticQuakeMode(false);

  if (applyPreset || el.directProfile.value === "nfs_rivals") {
    el.directUdpPorts.value = configuredDirectPorts();
    if (isWindowsGameMode()) el.gameName.value = isQuake ? quakeDisplayName() : profile.name;
  } else if (!el.gameName.value.trim() && isWindowsGameMode()) {
    el.gameName.value = profile.name;
  }

  const dedicatedEnabled = useDedicatedServer();
  const editingHost = lastDirectRole === "host";
  const showServerMode = profile.protocol !== "native_room" && profileUsesDedicatedToggle();
  const roomDedicated = matchedJoinRoom()?.dedicated;
  const detectedServer = detectedLocalDedicatedServer();
  el.dedicatedServerField.hidden = !showServerMode;
  el.useDedicatedServerField.hidden = !showServerMode;
  el.useDedicatedServer.checked = dedicatedEnabled;
  el.dedicatedModeLabel.textContent = editingHost ? "Start a dedicated server" : "Join a dedicated server";
  el.dedicatedRoomModeHint.textContent = detectedServer ? "Using the dedicated server already running on this PC."
    : roomDedicated === true ? "This room uses a dedicated server."
    : roomDedicated === false ? "This room uses in-game hosting." : "";
  el.dedicatedRoomModeHint.hidden = !el.dedicatedRoomModeHint.textContent;
  const showServerSettings = editingHost && dedicatedEnabled && !detectedServer;
  el.minecraftOptionsRow.hidden = !(el.directProfile.value === "minecraft_java" && showServerSettings);
  el.dedicatedServerProgramRow.hidden = !showServerSettings;
  el.dedicatedServerHint.hidden = !showServerSettings;
  el.dedicatedServerArgumentsHint.hidden = !showServerSettings;
  el.directLaunchLabel.textContent = editingHost ? "Launch the game automatically on HOST" : "Launch the game automatically on JOIN";
  el.directGameArgumentsLabel.textContent = editingHost ? "HOST game launch arguments (optional)" : "JOIN game launch arguments (optional)";
  el.directGameArguments.placeholder = editingHost ? "Leave blank for the default game launch" : (profile.defaultJoinGameArguments || "Example: +connect {connect}");
  const quakeHint = isQuake
    ? quakeMode() === "quakeworld"
      ? (el.directRole.value === "host"
          ? "Auto-detected QuakeWorld / ezQuake from the selected executable. HOST forwards UDP 27500."
          : "Auto-detected QuakeWorld / ezQuake. JOIN launches the client with +connect {connect}; {connect} resolves to 127.0.0.1:40000.")
      : (el.directRole.value === "host"
          ? "Auto-detected NetQuake (or fallback when the executable is unknown). HOST uses UDP 26000 plus the dynamic callback bridge."
          : "Auto-detected NetQuake (or fallback when the executable is unknown). JOIN connects to 127.0.0.1:40000.")
    : "";
  const roleSpecificHint = quakeHint || (profile.roleSpecificGameArguments
    ? (el.directRole.value === "host" ? profile.hostGameArgumentsHint : profile.joinGameArgumentsHint)
    : "");
  el.gameArgumentsHint.textContent = !roleSpecificHint && profile.dedicatedServerToggle && !dedicatedEnabled
    ? (profile.inGameGameArgumentsHint || "In-game host mode: start and join from the game menus.")
    : (roleSpecificHint || profile.gameArgumentsHint || "HOST and JOIN arguments are saved separately. Tokens: {connect}, {connect_port}, {room}, {role}.");
  el.dedicatedServerHint.textContent = profile.dedicatedServerHint
    ? `Known server executable: ${profile.dedicatedServerHint}`
    : "Optional: select a separate dedicated/server executable when this game provides one.";
  el.dedicatedServerArgumentsHint.textContent = profile.dedicatedServerArgumentsHint
    || "Save named argument presets for this game with +. Select one before starting the server. Enter arguments only, not the executable path.";

  const firstPort = firstDirectPort();
  const localBasePort = directLocalBasePort();
  const upnpForcedOff = upnpOffProfiles.has(el.directProfile.value);
  const upnpSupportedHere = !isEmulatorProfile(el.directProfile.value) && profile.protocol !== "ipxwrapper" && profile.protocol !== "native" && profile.protocol !== "native_room";
  el.upnpWarning.hidden = !upnpForcedOff;
  // Profiles that require router UPnP OFF already have the clear warning above.
  // Hide the optional auto-mapping control entirely instead of showing a disabled box.
  el.upnpAutoMappingBox.hidden = !upnpSupportedHere || upnpForcedOff || el.directProfile.value === "cnc_generals_zero_hour_remastered";
  el.directUpnpEnabled.disabled = upnpForcedOff || !upnpSupportedHere;
  el.directUpnpEnabled.checked = upnpSupportedHere && !upnpForcedOff
    && Boolean((config.direct_upnp_enabled || {})[el.directProfile.value]);
  el.upnpAutoMappingHint.textContent = upnpForcedOff
    ? "Locked OFF for this profile. The helper will not probe the router or start PowerShell/UPnP discovery."
    : el.directUpnpEnabled.checked
      ? "Enabled for this game only. Host/Join may take a few seconds while Windows asks the router for mappings; the relay still works if UPnP fails."
      : "Disabled for this game. Host/Join skips UPnP completely, so there is no UPnP startup delay or router change.";
  const protocolLabel = profile.protocol === "directplay"
    ? "DirectPlay data ports (TCP + UDP; enumeration uses UDP 47624)"
    : profile.protocol === "mixed"
      ? "TCP + UDP game port(s)"
      : profile.protocol === "ipxwrapper"
        ? "Native IPXWrapper · P2P / relay"
        : profile.protocol === "native" || profile.protocol === "native_room"
          ? "Built-in online / LAN"
          : `${profile.protocol.toUpperCase()} game port(s)`;
  el.directPortsLabel.textContent = protocolLabel;
  const internetCnc = ["red_alert3","cnc_generals_zero_hour_remastered"].includes(el.directProfile.value);
  const isCncGenerals = el.directProfile.value === "cnc_generals" || el.directProfile.value === "cnc_generals_zero_hour";
  el.directUdpPorts.disabled = Boolean(profile.lanDiscovery) || detectedServer || Boolean(matchedJoinRoom()?.ports) || isEmulatorProfile(el.directProfile.value) || profile.protocol === "directplay" || profile.protocol === "ipxwrapper" || profile.protocol === "native" || profile.protocol === "native_room" || el.directProfile.value === "swat3" || el.directProfile.value === "nfs_rivals" || internetCnc || isCncGenerals || Boolean(profile.dedicatedServerToggle) || isQuake;

  if (profile.protocol === "udp") {
    const isAgeOfMythology = el.directProfile.value === "age_of_mythology" || el.directProfile.value === "age_of_mythology_titans";
    const isStarCraft = el.directProfile.value === "starcraft";
    const isAvp2Lan = el.directProfile.value === "aliens_vs_predator2";
    const zhrPath = el.directProfile.value === "cnc_generals_zero_hour_remastered"
      && el.directConnectAddress.dataset?.zhrRoom === el.roomCode.value.trim()
      ? el.directConnectAddress.dataset.zhrDisplay : undefined;
    el.directConnectAddress.textContent = internetCnc
      ? zhrPath || profile.connectAddress
      : Boolean(profile.lanDiscovery)
      ? `LAN browser · ${profile.connectAddress}`
      : isAgeOfMythology
      ? profile.connectAddress
      : isStarCraft || isAvp2Lan || isCncGenerals || ["swat4_stetchkov_syndicate", "far_cry", "far_cry_2", "painkiller_black", "sacred_gold", "sacred_2_gold", "guns_gore_cannoli_2", "crysis"].includes(el.directProfile.value)
        ? profile.connectAddress
        : firstPort ? `127.0.0.1:${localBasePort}` : "127.0.0.1";
  } else if (profile.protocol === "tcp") {
    el.directConnectAddress.textContent = profile.connectAddress || "127.0.0.1";

  } else if (profile.protocol === "mixed") {
    const browserJoinProfiles = new Set(["nfs_most_wanted", "nfs_prostreet", "nfs_shift", "dungeon_keeper2", "swat3", "worms_world_party_remastered"]);
    el.directConnectAddress.textContent = ["nfs_rivals", "atomic_bomberman_andrei_ace", "atomic_bomberman_elraro"].includes(el.directProfile.value)
      ? profile.connectAddress
      : browserJoinProfiles.has(el.directProfile.value)
        ? "LAN / multiplayer browser — automatic"
        : "127.0.0.1";
  } else if (profile.protocol === "native" || profile.protocol === "native_room") {
    el.directConnectAddress.textContent = profile.connectAddress;

  } else if (profile.protocol === "ipxwrapper") {
    el.directConnectAddress.textContent = "LAN / IPX — automatic";

  } else {
    el.directConnectAddress.textContent = "127.0.0.2";

  }


  // User-facing help stays task-focused. Detailed transport notes remain in the
  // profile definitions for maintenance/debugging but are intentionally not shown here.
  const playerInstructions = simpleDirectPlayerInstructions(el.directProfile.value, profile, dedicatedEnabled);
  el.directProfileNote.textContent = playerInstructions + (profile.hostsAliases?.length
    ? " Add to host adds 127.0.0.1 " + profile.hostsAliases[0] + " to Windows hosts. This redirects the game's online service to this PC for all users until removed. Windows asks for approval."
    : "");
  el.directIsoField.hidden = !profile.usesIso;
  if (profile.usesIso) {
    el.directIsoHint.textContent = typeof profile.dxwndProfile === "number"
      ? `${profile.name}: helper mounts the selected ISO before starting DxWnd profile ${profile.dxwndProfile}.`
      : `${profile.name}: helper mounts the selected ISO with Windows before launching the game.`;
  }

  const prominentNotice = profile.prominentNotice?.trim() || "";
  el.directProfileNotice.hidden = !prominentNotice;
  el.profileNoticeText.textContent = prominentNotice;

  el.directRoleBadge.textContent = el.directRole.value.toUpperCase();
  el.directRoleBadge.className = el.directRole.value === "host" ? "mode-tag caution" : "mode-tag good";

  if (isWindowsGameMode()) {
    el.dataTransportField.hidden = true;
    el.dataTransport.value = profile.protocol === "tcp" ? "websocket" : "udp";
    const activeSupport = activeDirectSupport();
    const activeProtocolLabel = profile.protocol === "directplay"
      ? "DirectPlay"
      : profile.protocol === "mixed"
        ? "TCP+UDP"
        : profile.protocol === "ipxwrapper"
          ? "IPXWrapper"
          : profile.protocol === "native"
            ? "Native"
            : profile.protocol === "native_room"
              ? "Native + GNH room"
            : profile.protocol.toUpperCase();
    if (profile.protocol === "native") {
      setStatus("Ready — built-in Online / LAN (GNH launch only)", "ok");
    } else if (profile.protocol === "native_room") {
      setStatus("Ready — GNH room + native game networking", "ok");
    } else if (profile.tunnelReady === false) {
      setStatus("Not ready — required protocol bridge is not implemented", "bad");
    } else {
      setStatus(`Ready — ${activeProtocolLabel} profile`, activeSupport === "tested" ? "ok" : "warn");
    }
  }

  refreshGameInfo();
  updateButtons();
}

function updateAppModeUi() {
  const direct = activeAppMode() === "direct_game";
  const ipxwrapper = activeAppMode() === "ipxwrapper";
  const windowsGame = direct || ipxwrapper;
  const dosbox = activeAppMode() === "dosbox";
  const pcem = activeAppMode() === "pcem";
  const emulator = el.appMode.value === "emulator";
  document.querySelector("#programExeLabel")!.textContent = emulator && !pcem ? "Emulator executable" : "Game executable";
  el.browseGameExeBtn.textContent = emulator && !pcem ? "Browse emulator" : "Browse game";
  el.emulatorSettings.hidden = !emulator;
  const platforms: Record<string, string> = {
    pcem: "Classic PC hardware for DOS and Windows.",
    emulator_mesen: "Nintendo Entertainment System / Famicom.",
    emulator_mesen_s: "Super Nintendo / Super Famicom.",
    emulator_project64: "Nintendo 64.",
    emulator_dolphin: "Nintendo GameCube and Wii.",
    emulator_kega_fusion: "Sega Mega Drive / Genesis and 32X.",
  };
  el.emulatorSummary.textContent = platforms[pcem ? "pcem" : el.emulatorProfile.value] || "";
  el.screenMirrorUpnpBox.hidden = !dosbox || selectedDosboxProfile()?.network_mode !== "screenmirror";

  // PCem keeps the bridge statistics. Windows-game and DOSBox modes use their
  // own room status and do not expose meaningful PCem frame counters.
  el.bridgeStats.hidden = !pcem;
  el.internetGameTitle.hidden = !pcem;
  el.pcemConnectionCard.hidden = !pcem;
  el.pcemBackendCard.hidden = !pcem;
  el.pcemNetworkModeField.hidden = !pcem;
  el.dataTransportField.hidden = !pcem;
  el.pcemUdpPathField.hidden = !pcem;
  el.pcemUdpPathHint.hidden = !pcem;
  el.gameNameField.hidden = dosbox || ipxwrapper;
  el.directGameCard.hidden = !windowsGame;
  el.gameInfoCard.hidden = !(windowsGame || dosbox || pcem);
  el.gameInfoCard.querySelector<HTMLElement>(".game-info-footer")!.hidden = false;
  el.dosboxCard.hidden = !dosbox;
  el.txLabel.textContent = windowsGame ? "Game TX" : "PCem TX";
  el.rxLabel.textContent = windowsGame ? "Game RX" : "PCem RX";

  if (windowsGame) {
    el.windowsGameEyebrow.textContent = ipxwrapper
      ? "Windows legacy LAN · IPXWrapper"
      : "GNH 0.7.172 · Direct IP / DirectPlay / Native";
    el.windowsGameTitle.textContent = ipxwrapper
      ? "Windows IPXWrapper games"
      : emulator ? "Emulator Multiplayer" : "Direct IP / DirectPlay / Native Windows games";
    const beforeProfile = lastDirectProfile;
    populateDirectProfileOptions(emulator ? el.emulatorProfile.value : undefined);
    if (el.directProfile.value && el.directProfile.value !== beforeProfile) {
      el.directProfile.dispatchEvent(new Event("change"));
    } else {
      updateDirectProfileUi(false);
    }
    el.directProfile.closest("label")!.hidden = emulator;
    el.dataTransport.value = "udp";
    el.dataTransport.disabled = true;
  } else if (dosbox) {
    el.dataTransport.disabled = true;
    refreshDosboxProfileUi();
  } else {
    el.dataTransport.disabled = false;
    updateBackendUi();
    refreshGameInfo();
  }
  updateDataTransportUi();
  updateButtons();
}

function updateDataTransportUi() {
  const pcem = activeAppMode() === "pcem";
  const udpSelected = el.dataTransport.value === "udp";
  const udpOption = Array.from(el.dataTransport.options).find((option) => option.value === "udp");
  if (udpOption) {
    udpOption.textContent = pcem
      ? "UDP data plane — recommended"
      : "Direct UDP — recommended";
  }

  const showPcemUdpPath = pcem && udpSelected;
  el.pcemUdpPathField.hidden = !showPcemUdpPath;
  el.pcemUdpPathHint.hidden = !showPcemUdpPath;
}

function updateBackendUi() {
  if (isWindowsGameMode()) return;
  const localhost = el.bridgeBackend.value === "localhost";
  el.localhostSettings.hidden = !localhost;
  el.legacyPcapCard.hidden = localhost;

  if (localhost) {
    el.backendBadge.textContent = "Localhost DLL · isolated / no Npcap";
    el.backendBadge.className = "mode-tag good";
    setStatus("Ready — localhost DLL", "ok");
  } else {
    el.backendBadge.textContent = "Network adapter · recommended";
    el.backendBadge.className = "mode-tag good";
    setStatus("Ready — select network adapter", "warn");
  }
}

function selectedRelayNode(): RelayNodeInfo | null {
  const key = el.relayNode.value || config.relay_key || defaultConfig.relay_key;
  return relayCatalog.nodes[key] || null;
}

function selectedRelayLabel(): string {
  const node = selectedRelayNode();
  return node?.name || el.relayNode.value || "Slovenia";
}

function relayFallbackFromConfig(cfg: Partial<AppConfig>): RelayCatalog {
  const key = (cfg.relay_key || defaultConfig.relay_key || "si").trim() || "si";
  return {
    ok: true,
    default: key,
    nodes: {
      [key]: {
        key,
        name: key === "si" ? "Slovenia" : key,
        host: cfg.udp_relay_host || defaultConfig.udp_relay_host,
        relay_url: `https://www.siljo-planet.net/?relay=${encodeURIComponent(cfg.udp_relay_host || defaultConfig.udp_relay_host)}`,
        ws_url: cfg.relay_url || defaultConfig.relay_url,
        udp_port: cfg.udp_relay_port || defaultConfig.udp_relay_port,
        port_min: 2300,
        port_max: 2399,
      },
    },
  };
}

function populateRelayNodeOptions(preferredKey = "") {
  const nodes = Object.values(relayCatalog.nodes || {});
  el.relayNode.innerHTML = "";

  for (const node of nodes) {
    if (!node?.key || !node.host || !node.ws_url || !node.udp_port) continue;
    const option = document.createElement("option");
    option.value = node.key;
    option.textContent = node.name || node.key;
    el.relayNode.appendChild(option);
  }

  if (el.relayNode.options.length === 0) {
    relayCatalog = relayFallbackFromConfig(config);
    const fallback = Object.values(relayCatalog.nodes)[0];
    const option = document.createElement("option");
    option.value = fallback.key;
    option.textContent = fallback.name;
    el.relayNode.appendChild(option);
  }

  const requested = preferredKey || config.relay_key || relayCatalog.default || defaultConfig.relay_key;
  const resolved = Array.from(el.relayNode.options).some((option) => option.value === requested)
    ? requested
    : (Array.from(el.relayNode.options).some((option) => option.value === relayCatalog.default)
        ? relayCatalog.default
        : el.relayNode.options[0].value);
  el.relayNode.value = resolved;
  config.relay_key = resolved;

  const node = selectedRelayNode();
  if (node && relayCatalogLoaded) {
    config.relay_url = node.ws_url;
    config.udp_relay_host = node.host;
    config.udp_relay_port = node.udp_port;
  }

  const count = el.relayNode.options.length;
  const showRelayChoice = count > 1;
  el.relayNodeField.hidden = !showRelayChoice;
  el.relayNodeHint.hidden = !showRelayChoice;
  el.relayNodeHint.textContent = relayCatalogLoaded
    ? `${count} relay location${count === 1 ? "" : "s"} available. PCem and Direct games require HOST and JOIN to use the same location; IPXWrapper/DOSBox JOIN resolves the room endpoint from the server.`
    : "Relay directory unavailable — using the previously saved relay endpoint so existing games keep working.";
}

async function loadRelayCatalog() {
  const savedKey = config.relay_key || defaultConfig.relay_key;
  try {
    const catalog = await invoke<RelayCatalog>("load_relay_nodes");
    if (!catalog?.ok || !catalog.nodes || Object.keys(catalog.nodes).length === 0) {
      throw new Error("Relay API returned no enabled relay nodes.");
    }
    relayCatalog = catalog;
    relayCatalogLoaded = true;
    populateRelayNodeOptions(savedKey);
    const node = selectedRelayNode();
    log(`Relay directory loaded: ${Object.keys(relayCatalog.nodes).length} node(s). Selected ${node?.name || savedKey} (${node?.host || "unknown host"}).`);
  } catch (error) {
    relayCatalogLoaded = false;
    relayCatalog = relayFallbackFromConfig(config);
    populateRelayNodeOptions(savedKey);
    log(`Relay directory unavailable; keeping saved relay settings: ${error}`);
  }
}

function migrateRa3Launcher(cfg: AppConfig): boolean {
  const games = cfg.direct_game_executables;
  const path = games?.red_alert3 || "";
  const next = path.replace(/(^|[\\/])ra3coop\.exe$/i, "$1RA3.exe");
  let changed = next !== path;
  if (changed) games.red_alert3 = next;
  const values = cfg.direct_game_arguments || {};
  for (const key of Object.keys(values)) {
    if (key !== "red_alert3" && !key.startsWith("red_alert3:")) continue;
    const args = parseWindowsArguments(values[key] || "");
    const keep: string[] = [];
    for (let i=0; i<args.length; i++) {
      const arg = args[i].toLowerCase();
      if (arg === "-config" && /_1\.9\.skudef$/i.test(args[i+1] || "")) { i++; continue; }
      if (arg === "--gnh-no-coop") continue;
      if (arg === "-coop") {
        if (/^-(verylow|low|medium|high|veryhigh|ultrahigh)$/i.test(args[i+1] || "")) i++;
        continue;
      }
      keep.push(args[i]);
    }
    if (keep.length === args.length) continue;
    values[key] = keep.map(arg => /[\s"]/.test(arg)
      ? '"' + arg.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, '$1$1') + '"' : arg).join(" ");
    changed = true;
  }
  return changed;
}

async function loadConfig() {
  try {
    config = await invoke<AppConfig>("load_config");
    const migratedRa3 = migrateRa3Launcher(config);
    const migratedKeeper = config.direct_game_executables?.openkeeper === "D:\\Games\\OpenKeeper\\OpenKeeper.exe";
    if (migratedKeeper) config.direct_game_executables.openkeeper = defaultConfig.direct_game_executables.openkeeper;
    const migratedAomHostPort = migrateLegacyAomHostPortArgument(config);
    const migratedBattlefield2Join = migrateLegacyBattlefield2DirectJoinArgument(config);
    const migratedMenuJoin = migrateLegacyMenuJoinArguments(config);
    configToForm(config);
    await updateSessionLogPreference();
    if (migratedRa3 || migratedKeeper || migratedAomHostPort || migratedBattlefield2Join || migratedMenuJoin) {
      await invoke("save_config", { cfg: config });
      if (migratedAomHostPort) log("AoM config migrated: removed obsolete hostPort=2301 launch override.");
      if (migratedBattlefield2Join) log("Battlefield 2 config migrated: removed obsolete +joinServer helper launch override; JOIN now uses the in-game LAN/server browser.");
      if (migratedMenuJoin) log("Removed obsolete automatic JOIN arguments for the affected game profiles.");
    }
    const configPath = await invoke<string>("get_config_path");
    log(`Config path: ${configPath}`);
    log("Config loaded.");
  } catch (e) {
    config = {
      ...defaultConfig,
      direct_game_executables: {},
      direct_game_arguments: {},
      direct_server_executables: {},
      direct_server_arguments: {},
  direct_server_argument_presets: {},
  direct_server_argument_preset: {},
      direct_use_dedicated_server: {},
      direct_add_hosts_entries: {},
    };
    configToForm(config);
    await updateSessionLogPreference();
    log(`Config load failed, using defaults: ${e}`);
  }
}

async function saveConfig() {
  config = formToConfig();
  await invoke("save_config", { cfg: config });
  log("Config saved.");
}

function renderUpdateResult(result: UpdateCheckResult | null, errorMessage = "") {
  if (errorMessage) {
    el.updateBadge.textContent = "Check failed";
    el.updateBadge.className = "mode-tag caution";
    el.updateStatusText.textContent = `Current: GNH 0.7.172 · Update check failed`;
    el.updateNotes.hidden = false;
    el.updateNotes.textContent = errorMessage;
    el.installUpdateBtn.disabled = true;
    return;
  }

  if (!result) {
    el.updateBadge.textContent = "Not checked";
    el.updateBadge.className = "mode-tag caution";
    el.updateStatusText.textContent = "Current: GNH 0.7.172 · Latest: not checked";
    el.updateNotes.hidden = true;
    el.updateNotes.textContent = "";
    el.installUpdateBtn.disabled = true;
    return;
  }

  if (result.available) {
    el.updateBadge.textContent = "Update available";
    el.updateBadge.className = "mode-tag good";
    el.updateStatusText.textContent = `Current: GNH ${result.current_display_version} · Latest: GNH ${result.latest_display_version}`;
    el.updateNotes.hidden = false;
    el.updateNotes.textContent = result.notes?.trim()
      ? `${result.pub_date ? `${result.pub_date} · ` : ""}${result.notes.trim()}`
      : (result.pub_date || "A newer version is available.");
    el.installUpdateBtn.disabled = false;
  } else {
    el.updateBadge.textContent = "Up to date";
    el.updateBadge.className = "mode-tag good";
    el.updateStatusText.textContent = `Current: GNH ${result.current_display_version} · Latest: GNH ${result.latest_display_version}`;
    el.updateNotes.hidden = false;
    el.updateNotes.textContent = "You already have the latest version.";
    el.installUpdateBtn.disabled = true;
  }
}

async function persistUpdateSettings() {
  config = formToConfig();
  el.updateManifestUrl.value = config.update_manifest_url;
  await invoke("save_config", { cfg: config });
}

async function checkForUpdates(manual: boolean) {
  const manifestUrl = el.updateManifestUrl.value.trim();
  if (!manifestUrl) {
    const message = "Update manifest URL is empty.";
    renderUpdateResult(null, message);
    if (manual) throw new Error(message);
    return;
  }

  el.checkUpdateBtn.disabled = true;
  el.installUpdateBtn.disabled = true;
  el.updateBadge.textContent = "Checking…";
  el.updateBadge.className = "mode-tag caution";
  el.updateStatusText.textContent = "Checking for a newer GNH version…";

  try {
    const result = await invoke<UpdateCheckResult>("check_for_update", { manifestUrl });
    lastUpdateCheck = result;
    renderUpdateResult(result);
    log(result.available
      ? `GNH update available: ${result.current_display_version} -> ${result.latest_display_version}.`
      : `GNH update check: ${result.current_display_version} is up to date.`);
  } catch (error) {
    lastUpdateCheck = null;
    const message = String(error);
    renderUpdateResult(null, message);
    log(`GNH update check failed: ${message}`);
    if (manual) throw error;
  } finally {
    el.checkUpdateBtn.disabled = false;
  }
}

async function downloadAndApplyUpdate() {
  if (!lastUpdateCheck?.available) {
    await checkForUpdates(true);
    if (!lastUpdateCheck?.available) return;
  }

  const latest = lastUpdateCheck.latest_display_version;
  const confirmed = window.confirm(
    `Install GNH ${latest}?\n\nClose your running games first. GNH will download and verify the installer, stop the helper connection, close and restart after setup. Your settings are preserved. Windows may ask for administrator approval.`
  );
  if (!confirmed) return;

  await persistUpdateSettings();
  const manifestUrl = el.updateManifestUrl.value.trim();
  await withBusyOverlay(
    `Downloading and verifying GNH ${latest}… GNH will close automatically when the verified update is ready to apply.`,
    () => invoke<string>("download_and_apply_update", { manifestUrl }),
    "Preparing GNH update",
  );
}

async function refreshAdapters() {
  try {
    const adapters = await invoke<NetAdapter[]>("list_adapters");
    const current = el.adapterName.value || config.adapter_name;
    el.adapterName.innerHTML = "";

    for (const a of adapters) {
      const option = document.createElement("option");
      option.value = a.name;
      const desc = a.desc || "";
      option.textContent = desc ? `${desc} — ${a.name}` : a.name;
      el.adapterName.appendChild(option);
    }

    if (adapters.length === 0) {
      const option = document.createElement("option");
      option.value = "";
      option.textContent = "No network adapters found";
      el.adapterName.appendChild(option);
    } else if (current && adapters.some((a) => a.name === current)) {
      el.adapterName.value = current;
    }

    log(`Found ${adapters.length} adapter(s).`);
    setStatus(adapters.length > 0 ? "Network adapters ready" : "No network adapters", adapters.length > 0 ? "ok" : "bad");
  } catch (e) {
    const message = String(e);
    const npcapMissing = message.includes("Npcap runtime is unavailable") || message.includes("wpcap.dll");
    setStatus(npcapMissing ? "Npcap not installed — Direct Game modes still work" : "Network adapter problem", npcapMissing ? "warn" : "bad");
    el.adapterName.innerHTML = "";
    const option = document.createElement("option");
    option.value = "";
    option.textContent = npcapMissing ? "Npcap required only for this PCem mode" : "Could not list adapters";
    el.adapterName.appendChild(option);
    log(`Adapter list failed: ${message}`);
  }
}

async function browsePcem() {
  const selected = await open({
    multiple: false,
    directory: false,
    filters: [
      { name: "Executable", extensions: ["exe"] },
      { name: "All files", extensions: ["*"] },
    ],
  });

  if (typeof selected === "string" && selected.length > 0) {
    el.pcemPath.value = selected;
    await saveConfig();
    log(`PCem path selected: ${selected}`);
  }
}

async function browseExecutable(includeScripts = false): Promise<string | null> {
  const selected = await open({
    multiple: false,
    directory: false,
    filters: [
      includeScripts
        ? { name: "Windows server program or launcher", extensions: ["exe", "bat", "cmd", "jar"] }
        : { name: "Windows executable", extensions: ["exe"] },
      { name: "All files", extensions: ["*"] },
    ],
  });
  return typeof selected === "string" && selected.length > 0 ? selected : null;
}

async function browseGameExe() {
  const selected = await browseExecutable(el.directProfile.value === "openkeeper");

  if (selected) {
    el.directGameExe.value = selected;
    refreshAutomaticQuakeMode(true);
    updateDirectProfileUi(false);
    config = formToConfig();
    await invoke("save_config", { cfg: config });
    resetFirewallUi("Game executable saved. Use Check firewall when you want to verify the rules.");
    refreshGameInfo();
    log(`Game executable saved for ${getDirectProfile().name}: ${selected}`);
  }
}

async function browseGameIso() {
  const selected = await open({
    multiple: false,
    directory: false,
    filters: [
      { name: "ISO disc image", extensions: ["iso"] },
      { name: "All files", extensions: ["*"] },
    ],
  });
  if (typeof selected !== "string" || !selected) return;
  el.directIsoPath.value = selected;
  config = formToConfig();
  await invoke("save_config", { cfg: config });
  log(`ISO image saved for ${getDirectProfile().name}: ${selected}`);
}

async function browseServerExe() {
  const selected = await browseExecutable(true);
  if (!selected) return;
  el.directServerExe.value = selected;
  refreshAutomaticQuakeMode(true);
  updateDirectProfileUi(false);
  config = formToConfig();
  await invoke("save_config", { cfg: config });
  resetFirewallUi("Dedicated server executable saved. Run Check firewall or repair again.");
  log(`Dedicated server executable saved for ${getDirectProfile().name}: ${selected}`);
}

function renderFirewallResult(result: FirewallCheckResult) {
  if (result.ok) {
    el.firewallBadge.textContent = "Firewall OK";
    el.firewallBadge.className = "mode-tag good";
    el.firewallSummary.textContent = result.message;
    setStatus("Windows Firewall ready", "ok");
  } else {
    el.firewallBadge.textContent = "Repair recommended";
    el.firewallBadge.className = "mode-tag caution";
    const missing = result.missing_rules.length ? ` Missing: ${result.missing_rules.join(", ")}.` : "";
    el.firewallSummary.textContent = `${result.message}${missing}`;
    setStatus("Firewall repair recommended", "warn");
  }
}

async function checkFirewall(showLog = true): Promise<FirewallCheckResult> {
  const profile = getDirectProfile();
  if (profile.protocol === "native" || profile.protocol === "native_room") {
    const result: FirewallCheckResult = {
      ok: true,
      needs_repair: false,
      message: `${profile.name} uses its own native game networking; GNH has no game-data tunnel firewall ports to repair.`,
      helper_path: "",
      game_path: el.directGameExe.value.trim(),
      default_outbound_block: false,
      local_rules_blocked: false,
      helper_block_rules: 0,
      game_block_rules: 0,
      missing_rules: [],
    };
    renderFirewallResult(result);
    if (showLog) log(`Firewall check: ${result.message}`);
    return result;
  }
  const result = await invoke<FirewallCheckResult>("check_windows_firewall", {
    gameExe: el.directGameExe.value.trim(),
    serverExe: profileUsesDedicatedToggle() && !useDedicatedServer() ? "" : el.directServerExe.value.trim(),
    hostsAliases: [],
    protocol: profile.protocol,
    ports: el.directUdpPorts.value.trim() || profile.ports,
  });

  renderFirewallResult(result);
  if (showLog) {
    log(`Firewall check: ${result.message}`);
    if (result.default_outbound_block) log("Firewall policy: outbound traffic is blocked by default; explicit helper/game OUT rules are required.");
    if (result.local_rules_blocked) log("Firewall policy blocks local rules. A managed Windows policy may prevent the helper from repairing this computer.");
    if (result.helper_block_rules || result.game_block_rules) {
      log(`Explicit BLOCK rules found: helper=${result.helper_block_rules}, game=${result.game_block_rules}.`);
    }
    if (result.missing_rules.length) {
      log(`Firewall/hosts items still missing: ${result.missing_rules.join(", ")}.`);
    }
  }
  return result;
}

async function repairFirewall(): Promise<FirewallCheckResult> {
  const profile = getDirectProfile();
  if (profile.protocol === "native" || profile.protocol === "native_room") return checkFirewall(true);
  const gameExe = el.directGameExe.value.trim();

  if (!gameExe) {
    throw new Error("Select the game's .exe first. The helper remembers it separately for every profile.");
  }
  setStatus("Waiting for Windows UAC...", "warn");
  el.firewallBadge.textContent = "Waiting for UAC";
  el.firewallBadge.className = "mode-tag caution";
  log(`Starting elevated firewall repair for ${profile.name}.`);

  const message = await invoke<string>("repair_windows_firewall", {
    gameExe,
    serverExe: profileUsesDedicatedToggle() && !useDedicatedServer() ? "" : el.directServerExe.value.trim(),
    hostsAliases: [],
    protocol: profile.protocol,
    ports: el.directUdpPorts.value.trim() || profile.ports,
  });
  log(message);

  const result = await checkFirewall(false);
  if (!result.ok) {
    const missing = result.missing_rules.length ? ` Missing: ${result.missing_rules.join(", ")}.` : "";
    throw new Error(`Firewall repair finished, but checks still report a problem: ${result.message}${missing}`);
  }
  return result;
}

async function launchPcem() {
  const cfg = formToConfig();

  if (cfg.bridge_backend === "localhost") {
    const installMessage = await invoke<string>("launch_pcem_localhost", {
      path: cfg.pcem_path,
      helperUdpPort: cfg.helper_udp_port,
      pcemUdpPort: cfg.pcem_udp_port,
      args: [],
    });
    log(installMessage);
    log(`PCem launched with localhost DLL (${cfg.helper_udp_port}/${cfg.pcem_udp_port}).`);
  } else {
    const restoreMessage = await invoke<string>("launch_pcem", {
      path: cfg.pcem_path,
      args: [],
    });
    log(restoreMessage);
    log("PCem launched in network adapter mode.");
  }
}

function parseWindowsArguments(commandLine: string): string[] {
  const args: string[] = [];
  let current = "";
  let quoted = false;
  let backslashes = 0;

  const flushBackslashes = () => {
    if (backslashes > 0) current += "\\".repeat(backslashes);
    backslashes = 0;
  };

  for (let index = 0; index < commandLine.length; index += 1) {
    const char = commandLine[index];
    if (char === "\\") {
      backslashes += 1;
      continue;
    }
    if (char === '"') {
      current += "\\".repeat(Math.floor(backslashes / 2));
      if (backslashes % 2 === 1) current += '"';
      else quoted = !quoted;
      backslashes = 0;
      continue;
    }
    flushBackslashes();
    if (/\s/.test(char) && !quoted) {
      if (current.length > 0) {
        args.push(current);
        current = "";
      }
    } else {
      current += char;
    }
  }
  flushBackslashes();
  if (current.length > 0) args.push(current);
  return args;
}

async function launchDirectExecutable(path: string, label: string, args: string[] = [], forceElevated = false, cruisnHost?: boolean) {
  const message = await invoke<string>("launch_direct_program", { path, label, args, forceElevated, cruisnHost });
  log(message);
}

function resetDirectTransportReadiness() {
  pendingDirectReady.clear();
  battlefieldVietnamServerWatchGeneration += 1;
}

async function battlefieldVietnamServerPortIsReady(): Promise<boolean> {
  try {
    await invoke<string>("wait_for_udp_ports", {
      ports: [15567],
      timeoutMs: 1000,
    });
    return true;
  } catch {
    return false;
  }
}

function battlefieldVietnamRecoveryDedicatedExe(serverExe: string): string {
  const trimmed = serverExe.trim();
  const slash = Math.max(trimmed.lastIndexOf("\\"), trimmed.lastIndexOf("/"));
  const directory = slash >= 0 ? trimmed.slice(0, slash + 1) : "";
  return `${directory}bfvietnam_w32ded.exe`;
}

async function monitorBattlefieldVietnamFirstDedicatedCrash(serverExe: string, _serverArgs: string[]) {
  const generation = ++battlefieldVietnamServerWatchGeneration;
  const recoveryExe = battlefieldVietnamRecoveryDedicatedExe(serverExe);
  log(`Battlefield Vietnam dedicated recovery armed: if UDP 15567 disappears once, GNH will launch ${recoveryExe} directly (BVServerManager.exe is never relaunched) while keeping this HOST room active.`);

  // Give the freshly launched server/client pair a short settling window before
  // treating a missing listener as a real crash. The initial readiness check has
  // already proved that UDP 15567 was bound at least once.
  await wait(3000);
  let consecutiveMissing = 0;

  while (generation === battlefieldVietnamServerWatchGeneration) {
    if (sessionTransitioning
      || !bridgeRunning
      || activeAppMode() !== "direct_game"
      || el.directProfile.value !== "battlefield_vietnam"
      || el.directRole.value !== "host"
      || !useDedicatedServer("battlefield_vietnam")) {
      return;
    }

    const ready = await battlefieldVietnamServerPortIsReady();
    if (generation !== battlefieldVietnamServerWatchGeneration) return;

    if (ready) {
      consecutiveMissing = 0;
      await wait(750);
      continue;
    }

    consecutiveMissing += 1;
    if (consecutiveMissing < 3) {
      await wait(500);
      continue;
    }

    if (sessionTransitioning || !bridgeRunning || generation !== battlefieldVietnamServerWatchGeneration) return;

    log(`BATTLEFIELD VIETNAM DEDICATED CRASH DETECTED: UDP 15567 disappeared after the initial successful startup. Launching ${recoveryExe} directly once; BVServerManager.exe will not be relaunched and the existing GNH room stays active.`);
    try {
      await launchDirectExecutable(recoveryExe, "Battlefield Vietnam dedicated server recovery", []);
      const readyMessage = await invoke<string>("wait_for_udp_ports", {
        ports: [15567],
        timeoutMs: 180000,
      });
      if (generation !== battlefieldVietnamServerWatchGeneration) return;
      log(`BATTLEFIELD VIETNAM DEDICATED AUTO-RESTART OK: ${readyMessage} Existing room/tunnel preserved; retry the game join if the first attempt was interrupted.`);
    } catch (error) {
      log(`BATTLEFIELD VIETNAM DEDICATED AUTO-RESTART FAILED: ${error}`);
    }
    // Deliberately one-shot. A second failure should stay visible instead of
    // creating an endless server restart loop.
    return;
  }
}

function markDirectTransportReady(message: string): boolean {
  if (
    message.includes("Direct IP UDP tunnel registered")
    || message.includes("ROAD RASH H231 UDP tunnel registered")
    || message.includes("Step On It UDP/WebRTC tunnel registered")
  ) pendingDirectReady.add("udp");
  if (
    message.includes("Direct TCP helper transport connected")
    || message.includes("Direct TCP relay connected")
  ) pendingDirectReady.add("tcp");

  const profile = getDirectProfile();
  const protocol = profile.protocol;
  if (protocol === "native_room") {
    return message.includes("WebSocket control relay connected") || message.includes("WebSocket control/signaling relay reconnected");
  }
  if (protocol === "mixed" || protocol === "directplay") return pendingDirectReady.has("udp") && pendingDirectReady.has("tcp");
  if (protocol === "udp") return pendingDirectReady.has("udp");
  if (protocol === "tcp") return pendingDirectReady.has("tcp");
  return false;
}

function directConnectToken(role: "host" | "join"): string {
  if (el.directProfile.value === "wargus") return "127.0.0.1";
  const profile = getDirectProfile();
  const firstPort = firstDirectPort();
  if (el.directProfile.value === "jazz_jackrabbit_2") return "127.0.0.1";
  if (["cultures2", "hidden_dangerous2"].includes(el.directProfile.value) && role === "join") return profile.connectAddress;
  if (profile.protocol === "udp") {
    const port = role === "host" ? firstPort : directLocalBasePort() + (el.directProfile.value === "call_of_juarez" ? 1 : 0);
    return port ? `127.0.0.1:${port}` : "127.0.0.1";
  }
  if (profile.protocol === "directplay") return "127.0.0.2";
  return firstPort ? `127.0.0.1:${firstPort}` : "127.0.0.1";
}

function directConnectPortToken(role: "host" | "join"): string {
  const profile = getDirectProfile();
  const firstPort = firstDirectPort();
  if (profile.protocol === "udp") {
    const port = role === "host" ? firstPort : directLocalBasePort() + (el.directProfile.value === "call_of_juarez" ? 1 : 0);
    return port ? String(port) : "";
  }
  if (profile.protocol === "directplay") return String(directLocalBasePort());
  return firstPort ? String(firstPort) : "";
}

function expandLaunchArgumentTokens(value: string, role: "host" | "join"): string {
  return value
    .split("{connect}").join(directConnectToken(role))
    .split("{connect_port}").join(directConnectPortToken(role))
    .split("{room}").join(el.roomCode.value.trim().toUpperCase())
    .split("{role}").join(role);
}

function usesLegacyDirectPlayIdentityHook(profileId = el.directProfile.value): boolean {
  return [
    "mechwarrior3",
    "jedi_knight",
    "jedi_knight_mots",
    "star_wars_gb",
    "star_wars_gb_clone_campaigns",
    "settlers3",
  ].includes(profileId);
}

function usesLegacyDirectPlayUdpIdentityHook(profileId = el.directProfile.value): boolean {
  // TCP and UDP peer presentation remain independently selectable. 0.6.343 keeps
  // Colin McRae Rally 2.0 on the normal helper UDP identity (127.0.0.2:2400);
  // only the legacy titles below still request synthetic 198.18.0.1 UDP identity.
  return [
    "jedi_knight",
    "jedi_knight_mots",
    "star_wars_gb",
    "star_wars_gb_clone_campaigns",
    "settlers3",
  ].includes(profileId);
}

function usesDirectPlayForcedConnectHook(profileId = el.directProfile.value): boolean {
  return getDirectProfile(profileId).protocol === "directplay";
}

async function launchDirectPrograms(role: "host" | "join") {
  if (!isWindowsGameMode()) {
    throw new Error(`Internal launch-mode mismatch: Windows game launcher blocked while app mode is ${activeAppMode()}.`);
  }
  if (getDirectProfile().protocol === "ipxwrapper" && activeAppMode() !== "ipxwrapper") {
    throw new Error("Internal launch-mode mismatch: IPXWrapper profile selected outside Windows IPXWrapper mode.");
  }
  const settingsShown = role === lastDirectRole;
  if (!(settingsShown ? el.launchDirectGame.checked : directAutoLaunch(el.directProfile.value, role))) return;
  if (role === "host" && el.directProfile.value === "openkeeper") {
    // The room is already registered. Only avoid starting a second game if a server exists.
    const code = el.roomCode.value;
    const existing = await invoke<boolean>("openkeeper_host_ready").catch(() => false);
    if (el.directProfile.value !== "openkeeper" || code !== el.roomCode.value || el.directRole.value !== role || !bridgeRunning) return;
    if (existing) { log("OpenKeeper server already active on port 7575. Skipping second launch."); return; }
  }

  normalizeSpecialProfileArguments();
  const launchDedicatedServer = useDedicatedServer(el.directProfile.value, role);
  let gameExe = el.directGameExe.value.trim();
  const serverExe = el.directServerExe.value.trim();

  if (el.directProfile.value === "morrowind_tes3mp") {
    const fileName = (value: string) => value.replace(/\\/g, "/").split("/").pop()?.toLowerCase();
    if (gameExe && fileName(gameExe) !== "tes3mp.exe") {
      throw new Error("Morrowind multiplayer requires tes3mp.exe as Game. Install TES3MP and configure its Morrowind data before using this profile.");
    }
    if (role === "host" && launchDedicatedServer && serverExe && fileName(serverExe) !== "tes3mp-server.exe") {
      throw new Error("Select tes3mp-server.exe as the Morrowind dedicated server.");
    }
  }

  if (el.directProfile.value === "skyrim_together_reborn") {
    const fileName = (value: string) => value.replace(/\\/g, "/").split("/").pop()?.toLowerCase();
    if (gameExe && fileName(gameExe) !== "skyrimtogether.exe") {
      throw new Error("Select SkyrimTogether.exe from Skyrim Together Reborn as Game; SkyrimSE.exe alone does not start multiplayer.");
    }
    if (role === "host" && launchDedicatedServer && serverExe && fileName(serverExe) !== "skyrimtogetherserver.exe") {
      throw new Error("Select SkyrimTogetherServer.exe as the Skyrim Together dedicated server.");
    }
  }

  if (el.directProfile.value === "rollercoaster_tycoon_2" && gameExe) {
    const resolvedOpenRct2 = await invoke<string>("resolve_openrct2_executable", { path: gameExe });
    if (resolvedOpenRct2.toLowerCase() !== gameExe.toLowerCase()) {
      log(`OpenRCT2 executable resolved from selected launcher: ${resolvedOpenRct2}`);
    }
    gameExe = resolvedOpenRct2;
  }
  if (gameExe && !(role === "join" && el.directProfile.value === "gforce") && ["alien_nations", "gforce", "crysis", "delta_force_bhd_coop", "penumbra_overture"].includes(el.directProfile.value)) {
    gameExe = await invoke<string>("prepare_captured_game_launch", {
      profile: el.directProfile.value, path: gameExe, host: role === "host", helperPort: directLocalBasePort(),
    });
  }
  const savedGameArguments = settingsShown ? el.directGameArguments.value.trim()
    : configuredGameArgumentsFor(el.directProfile.value, launchDedicatedServer, role);
  const configuredGameArguments = (
    (el.directProfile.value === "call_of_duty" && launchDedicatedServer)
    || el.directProfile.value === "call_of_duty2"
  )
    ? ensureCallOfDutyDedicatedClientArguments(savedGameArguments, el.directServerArguments.value.trim())
    : el.directProfile.value === "simpsons_hit_and_run" && !savedGameArguments
      ? "-launch"
      : savedGameArguments;
  const gameArgsText = expandLaunchArgumentTokens(configuredGameArguments, role);
  const gameArgs = el.directProfile.value === "tribes"
    && role === "join"
    && gameArgsText === 'connect("127.0.0.1:28001");'
      ? [gameArgsText]
      : parseWindowsArguments(gameArgsText);
  if (el.directProfile.value === "openclonk") {
    const safeArgs: string[] = [];
    for (let i=0;i<gameArgs.length;i++) {
      const a=gameArgs[i];
      if (/^--(?:udpport|tcpport)=/.test(a) || a === "--signup" || a === "--nosignup") continue;
      if (a === "--udpport" || a === "--tcpport") { i++; continue; }
      safeArgs.push(a);
    }
    gameArgs.splice(0,gameArgs.length,...safeArgs,"--nosignup","--udpport=-1",`--tcpport=${role === "host" ? 11112 : 11122}`);
  }
  if (el.directProfile.value === "crysis") {
    const nativeArgs = crysisCoopArguments(gameArgs, role);
    gameArgs.splice(0, gameArgs.length, ...nativeArgs);
  }
  if (el.directProfile.value === "revolt_rvgl") {
    if (/rvgl_launcher\.exe$/i.test(gameExe)) {
      const launch = await invoke<{path:string;args:string[]}>("resolve_rvgl_launch", {path:gameExe});
      gameExe=launch.path;gameArgs.unshift(...launch.args);log(`RVGL launcher resolved to ${gameExe}.`);
    }
    if (role === "host" && !gameArgs.includes("-nop2p")) gameArgs.push("-nop2p");
  }
  const serverArgsText = expandLaunchArgumentTokens(el.directServerArguments.value.trim(), role);
  const serverArgs = parseWindowsArguments(serverArgsText);
  if (el.directProfile.value === "kingpin" && !gameArgs.some(a => a.toLowerCase() === "+map")) gameArgs.push("+map","kpdm1");
  if (el.directProfile.value === "far_cry") {
    try { log(await invoke<string>("preload_farcry",{path:gameExe})); }
    catch (error) { log(`Far Cry preload: ${error}`); }
    if (!bridgeRunning || el.directProfile.value !== "far_cry") return;
  }
  // GNH VC VIDEO - local rooms only. Keep the public GTACVC preset intact.
  const vcVideo = el.directProfile.value === "gta_vice_city_gtac"
    && el.roomCode.value.trim().toUpperCase() !== "GTACVC";
  if (vcVideo) {
    if (role === "host" && !serverArgs.length) serverArgs.push("-config", "server-vc.xml");
    if (!gameArgs.length) gameArgs.push("/connect", "127.0.0.1:22002");
    for (let i=0; i+1<gameArgs.length; i++) {
      if (gameArgs[i].toLowerCase() === "/connect" && gameArgs[i+1] === "127.0.0.1:22001") {
        gameArgs[i+1] = "127.0.0.1:22002";
      }
    }
  }
  let xmlPort: number | undefined;
  if (el.directProfile.value.endsWith("_gtac") && serverExe && el.roomCode.value.trim().toUpperCase() !== "GTACVC") {
    const index = serverArgs.findIndex(a => a.toLowerCase() === "-config");
    const config = index >= 0 ? serverArgs[index+1] : vcVideo ? "server-vc.xml" : "server.xml";
    try {
      xmlPort = await invoke<number>("gta_xml_port", {path:serverExe, config});
      const i = gameArgs.findIndex(a => a.toLowerCase() === "/connect");
      if (i < 0) gameArgs.push("/connect", "127.0.0.1:"+xmlPort);
      else if (/^127[.]0[.]0[.]1:220(0[0-9]|10)$/.test(gameArgs[i+1])) gameArgs[i+1]="127.0.0.1:"+xmlPort;
      log(`GTA Connected: ${config} port ${xmlPort}.`);
    } catch (error) { log(`GTA Connected: using profile defaults. ${error}`); }
  }

  const activeProfile = getDirectProfile();
  if (activeProfile.protocol === "ipxwrapper") {
    const normalizedLaunchPath = gameExe.replace(/\//g, "\\").toLowerCase();
    const launchFileName = normalizedLaunchPath.split("\\").pop() || "";
    if (["dosbox.exe", "dosbox-x.exe", "dosbox-staging.exe", "network_run.bat"].includes(launchFileName)) {
      throw new Error(`IPXWrapper launch blocked: the selected Windows game path points to ${launchFileName}. Select the real Windows game executable for ${activeProfile.name}.`);
    }
    log(`IPXWRAPPER GAME AUTO-LAUNCH: role=${role.toUpperCase()} profile=${el.directProfile.value} executable=${gameExe || "<none>"}.`);
  }
  if (activeProfile.usesIso) {
    const isoPath = el.directIsoPath.value.trim();
    if (isoPath) {
      const mountMessage = await invoke<string>("mount_game_iso", { path: isoPath, darkColonyExe: el.directProfile.value === "dark_colony" ? gameExe : null });
      log(mountMessage);
    } else if (activeProfile.isoRequired) {
      throw new Error(`${activeProfile.name} requires its game CD/ISO for this helper profile. Select the .iso before launch.`);
    } else {
      log(`${activeProfile.name} ISO not selected. If the game asks for the CD, choose the ISO in the profile before launching.`);
    }
  }

  const waitPort = ["opensoldat", "soldat"].includes(el.directProfile.value) ? 23073 : el.directProfile.value === "midnight_club_la" ? 31000 : 0;
  if (role === "host" && waitPort && launchDedicatedServer && !detectedLocalDedicatedServer()
      && (!serverExe || serverExe.toLowerCase() === gameExe.toLowerCase())) {
    throw new Error(`Select the separate server executable for UDP ${waitPort} or disable dedicated launch and start the server manually.`);
  }
  if (role === "host" && serverExe && launchDedicatedServer && !detectedLocalDedicatedServer()) {
    if (el.directProfile.value === "minecraft_java") {
      log(await invoke<string>("launch_minecraft_server", { path: serverExe, args: serverArgs }));
    } else {
      await launchDirectExecutable(serverExe, "Dedicated server", serverArgs);
    }
    if (serverArgsText) log("Dedicated server launched with the configured arguments.");
    if (waitPort) {
      log(`Waiting for the local server on UDP ${waitPort} before launching the game.`);
      log(await invoke<string>("wait_for_udp_ports", { ports: [waitPort], timeoutMs: el.directProfile.value === "soldat" ? 120000 : 30000 }));
    } else if (el.directProfile.value === "terraria") {
      log("Terraria: select a world in the server console if prompted. Join via IP at 127.0.0.1 on port 7777 once the server is ready.");
    } else if (el.directProfile.value === "minecraft_java") {
      log("Minecraft Java: waiting for TCP 25565 while the world loads. Use the matching Java Edition client and connect to 127.0.0.1:25565.");
      log(await invoke<string>("wait_for_tcp_ports", { ports: [25565], timeoutMs: 180000 }));
    } else if (el.directProfile.value === "atomic_bomberman_elraro") {
      log("Atomic Bomberman Elraro: waiting for atomic_server.exe on TCP+UDP 27410...");
      log(await invoke<string>("wait_for_tcp_udp_ports", { ports: [27410], timeoutMs: 30000 }));
    } else if (el.directProfile.value === "battlefield_2") {
      log("Battlefield 2: waiting for the dedicated server to bind UDP 16567 and 29900 before launching BF2.exe...");
      const ready = await invoke<string>("wait_for_udp_ports", {
        ports: [16567, 29900],
        timeoutMs: 180000,
      });
      log(`Battlefield 2 dedicated server detected. ${ready}`);
    } else if (el.directProfile.value === "battlefield_1942") {
      log("Battlefield 1942: waiting for the dedicated server to bind UDP 14567 before launching BF1942.exe...");
      const ready = await invoke<string>("wait_for_udp_ports", {
        ports: [14567],
        timeoutMs: 180000,
      });
      log(`Battlefield 1942 dedicated server detected. ${ready}`);
    } else if (el.directProfile.value === "battlefield_vietnam") {
      log("Battlefield Vietnam: waiting for the dedicated server to bind UDP 15567 before launching BfVietnam.exe...");
      const ready = await invoke<string>("wait_for_udp_ports", {
        ports: [15567],
        timeoutMs: 180000,
      });
      log(`Battlefield Vietnam dedicated server detected. ${ready}`);
    } else if (el.directProfile.value === "simpsons_hit_and_run") {
      log("The Simpsons: Hit & Run: waiting for SHARMPServer.exe to bind RakNet UDP 7777 before launching Lucas Mod Launcher...");
      const ready = await invoke<string>("wait_for_udp_ports", {
        ports: [7777],
        timeoutMs: 30000,
      });
      log(`SHAR MP RakNet server detected on UDP 7777. ${ready}`);
    } else if (el.directProfile.value === "skyrim_together_reborn") {
      log("Skyrim Together: waiting for SkyrimTogetherServer.exe on UDP 10578...");
      const ready = await invoke<string>("wait_for_udp_ports", { ports: [10578], timeoutMs: 30000 });
      log(`Skyrim Together server detected. ${ready}`);
    } else if (el.directProfile.value === "morrowind_tes3mp") {
      log("TES3MP: waiting for tes3mp-server.exe to bind UDP 25565 before launching the local client...");
      const ready = await invoke<string>("wait_for_udp_ports", {
        ports: [25565],
        timeoutMs: 30000,
      });
      log(`TES3MP server detected on UDP 25565. ${ready}`);
    } else if (["gta_3_gtac", "gta_vice_city_gtac", "gta_san_andreas_gtac", "gta_4_gtac"].includes(el.directProfile.value)) {
      const gtaConnectedPrimaryPorts: Record<string, number> = {
        gta_3_gtac: 22000,
        gta_vice_city_gtac: vcVideo ? 22002 : 22001,
        gta_san_andreas_gtac: 22003,
        gta_4_gtac: 22004,
      };
      const primaryPort = xmlPort ?? gtaConnectedPrimaryPorts[el.directProfile.value] ?? 22000;
      log(`${activeProfile.name}: waiting for GTA Connected Server.exe to bind UDP and TCP ${primaryPort} before launching Launcher.exe...`);
      const ready = await invoke<string>("wait_for_tcp_udp_ports", {
        ports: [primaryPort],
        timeoutMs: 180000,
      });
      log(`${activeProfile.name} server detected on TCP+UDP ${primaryPort}. ${ready}`);
    } else {
      await wait(getDirectProfile().serverLaunchDelayMs ?? 750);
    }
  }

  const effectiveServerExe = launchDedicatedServer ? serverExe : "";
  const sameExecutable = role === "host"
    && Boolean(gameExe)
    && Boolean(effectiveServerExe)
    && gameExe.toLowerCase() === effectiveServerExe.toLowerCase();
  const sameArguments = sameExecutable
    && gameArgs.length === serverArgs.length
    && gameArgs.every((value, index) => value === serverArgs[index]);

  if (gameExe && !sameArguments) {
    if (sameExecutable) {
      log("Server and game use the same executable; launching a second instance with the game arguments.");
    }
    if (typeof activeProfile.dxwndProfile === "number") {
      const message = await invoke<string>("launch_dxwnd_profile", {
        gameExe,
        profile: activeProfile.dxwndProfile,
      });
      log(message);
      if (gameArgsText) log(`DxWnd profile launch ignores direct game arguments: ${gameArgsText}`);
    } else if (el.directProfile.value === "cnc_generals_zero_hour_remastered") {
      log(await invoke<string>("launch_zhr_game", {path:gameExe, args:gameArgs, host:role==="host"}));
    } else if (el.directProfile.value === "red_alert3") {
      log(await invoke<string>("launch_ra3_game", {path:gameExe, args:gameArgs, host:role==="host"}));
    } else if (el.directProfile.value === "nfs_most_wanted" && role === "join") {
      const message = await invoke<string>("launch_nfs_mw_join_program", { path: gameExe, label: "Game", args: gameArgs });
      log(message);
    } else if (["interstate76", "interstate76_nitro"].includes(el.directProfile.value) && role === "host") {
      const message = await invoke<string>("launch_interstate76_host_program", {
        path: gameExe,
        label: "Game",
        args: gameArgs,
      });
      log(message);
    } else if (["age_of_mythology", "age_of_mythology_titans"].includes(el.directProfile.value) && role === "host") {
      // AoM/Titans HOST must be hooked too. DirectPlay learns the physical LAN
      // peer and otherwise sends UDP 2299/2300 straight back to that address,
      // bypassing the relay. The HOST hook redirects those sends into the same
      // localhost proxies used by the symmetric AoM helper path.
      const message = await invoke<string>("launch_ut2004_join_program", {
        path: gameExe,
        label: "Game",
        args: gameArgs,
        routeLabel: getDirectProfile().name,
        gamePort: 2299,
        helperPort: directLocalBasePort(),
        hostMode: true,
        forceElevated: Boolean(getDirectProfile().forceElevatedGameLaunch),
      });
      log(message);
    } else if (["cnc_generals", "cnc_generals_zero_hour"].includes(el.directProfile.value) && role === "host") {
      // Generals/Zero Hour owns native UDP 8086 plus player-slot gameplay ports
      // 8088-8095. The HOST hook redirects those destinations into distinct
      // localhost helper proxies while the game keeps its native sockets.
      const message = await invoke<string>("launch_ut2004_join_program", {
        path: gameExe,
        label: "Game",
        args: gameArgs,
        routeLabel: getDirectProfile().name,
        gamePort: 8086,
        helperPort: directLocalBasePort(),
        hostMode: true,
        forceElevated: Boolean(getDirectProfile().forceElevatedGameLaunch),
      });
      log(message);
    } else if (el.directProfile.value === "codename_eagle" && role === "host") {
      // Codename Eagle native LAN uses asymmetric discovery: HOST UDP 212
      // broadcasts to 210, then selected peers exchange UDP 212 <-> 212.
      // Hook both native sockets so a same-LAN peer cannot bypass the relay.
      const message = await invoke<string>("launch_ut2004_join_program", {
        path: gameExe,
        label: "Game",
        args: gameArgs,
        routeLabel: getDirectProfile().name,
        gamePort: 210,
        helperPort: directLocalBasePort(),
        hostMode: true,
        forceElevated: Boolean(getDirectProfile().forceElevatedGameLaunch),
      });
      log(message);
    } else if (el.directProfile.value === "flatout2" && role === "host") {
      // H276 native FlatOut 2 LAN: HOST UDP 23757 room advertisements are
      // broadcast, while selected/game traffic is fixed UDP 23756<->23756.
      const message = await invoke<string>("launch_ut2004_join_program", {
        path: gameExe,
        label: "Game",
        args: gameArgs,
        routeLabel: getDirectProfile().name,
        gamePort: 23757,
        helperPort: directLocalBasePort(),
        hostMode: true,
        forceElevated: Boolean(getDirectProfile().forceElevatedGameLaunch),
      });
      log(message);
    } else if (el.directProfile.value === "myth3" && role === "host") {
      // H277 Myth III native LAN: UDP 3453 broadcast discovery is routed through
      // helper :40000, while the actual selected game stream remains TCP 3453.
      const message = await invoke<string>("launch_ut2004_join_program", {
        path: gameExe,
        label: "Game",
        args: gameArgs,
        routeLabel: getDirectProfile().name,
        gamePort: 3453,
        helperPort: directLocalBasePort(),
        hostMode: true,
        forceElevated: Boolean(getDirectProfile().forceElevatedGameLaunch),
      });
      log(message);
    } else if (el.directProfile.value === "sacred_gold" && role === "host") {
      // 0.6.313: keep Sacred's real UDP 2005 socket/broadcast native. The Rust side
      // follows the Sacred child GameServer.exe and arms a child-local Winsock discovery
      // tee as soon as it appears. No HOST bind/recv route hooks are installed.
      const message = await invoke<string>("launch_ut2004_join_program", {
        path: gameExe,
        label: "Game",
        args: gameArgs,
        routeLabel: getDirectProfile().name,
        gamePort: 2005,
        helperPort: directLocalBasePort(),
        hostMode: true,
        forceElevated: Boolean(getDirectProfile().forceElevatedGameLaunch),
      });
      log(message);
    } else if (["starcraft", "dungeon_keeper2"].includes(el.directProfile.value) && role === "host") {
      // Fixed-port HOST peer isolation. StarCraft uses UDP 6112; Dungeon Keeper 2
      // uses TCP/UDP 7575. Pin the native HOST endpoint to 127.0.0.1 so helper
      // relay peers can own stable 127.0.0.X identities on the same fixed port.
      const dungeonKeeper2 = el.directProfile.value === "dungeon_keeper2";
      const gamePort = dungeonKeeper2 ? 7575 : 6112;
      const helperPort = dungeonKeeper2 ? 7575 : directLocalBasePort();
      const message = await invoke<string>("launch_ut2004_join_program", {
        path: gameExe,
        label: "Game",
        args: gameArgs,
        routeLabel: getDirectProfile().name,
        gamePort,
        helperPort,
        hostMode: true,
        forceElevated: Boolean(getDirectProfile().forceElevatedGameLaunch),
      });
      log(message);
    } else if (["longbow2", "black_and_white_ultimate", "call_of_juarez", "call_of_juarez_bound_in_blood", "brothers_in_arms_earned_in_blood"].includes(el.directProfile.value)) {
      // BiA's dispatch key is 7778, separate from Unreal/UT's 7777 hook.
      // Native 7777/7778/8777 map to helper base/base+1/base+2. HOST
      // isolates both beacon 8777 and its own browser 9777; JOIN also isolates 9777.
      const blackWhite = el.directProfile.value === "black_and_white_ultimate";
      const gamePort = el.directProfile.value === "longbow2" ? 26210 : blackWhite ? 2611 : el.directProfile.value === "brothers_in_arms_earned_in_blood" ? 7778
        : el.directProfile.value === "call_of_juarez" ? 26000 : 27632;
      const message = await invoke<string>("launch_ut2004_join_program", {
        path: gameExe, label: "Game", args: gameArgs,
        routeLabel: activeProfile.name, gamePort, helperPort: directLocalBasePort(),
        hostMode: !blackWhite && role === "host", logRole: role,
        forceElevated: Boolean(activeProfile.forceElevatedGameLaunch),
      });
      log(message);
    } else if (["unreal", "ut99", "ut2004", "xiii", "age_of_mythology", "age_of_mythology_titans", "cnc_generals", "cnc_generals_zero_hour", "codename_eagle", "flatout2", "myth3", "wheel_of_time", "swat4_stetchkov_syndicate", "far_cry", "far_cry_2", "painkiller_black", "sacred_gold", "sacred_2_gold", "battlefield_2", "nfs_hp2", "nfs_underground", "nfs_underground2", "nfs_prostreet", "nfs_shift", "igi2", "nolf", "nolf2", "blood2", "forsaken", "interstate76", "interstate76_nitro", "starcraft", "dungeon_keeper2", "battlezone", "road_rash", "road_rash_30th_anniversary"].includes(el.directProfile.value) && (role === "join" || ["road_rash", "road_rash_30th_anniversary", "swat4_stetchkov_syndicate", "far_cry", "far_cry_2", "painkiller_black", "sacred_gold"].includes(el.directProfile.value))) {
      // Fixed-route JOIN hook: force a LAN-selected server endpoint through the
      // helper and present helper replies back as the original server peer.
      // Unreal/UT2004 use 7777 -> 40000.
      // ProStreet keeps exact 10104/10105. SHIFT binds native UDP 1042 itself.
      const nfsHp2 = el.directProfile.value === "nfs_hp2";
      const nfsUnderground = el.directProfile.value === "nfs_underground";
      const nfsUnderground2 = el.directProfile.value === "nfs_underground2";
      const igi2 = el.directProfile.value === "igi2";
      const nolf = el.directProfile.value === "nolf";
      const nolf2 = el.directProfile.value === "nolf2";
      const blood2 = el.directProfile.value === "blood2";
      const forsaken = el.directProfile.value === "forsaken";
      const prostreet = el.directProfile.value === "nfs_prostreet";
      const shift = el.directProfile.value === "nfs_shift";
      const xiii = el.directProfile.value === "xiii";
      const ageOfMythology = el.directProfile.value === "age_of_mythology" || el.directProfile.value === "age_of_mythology_titans";
      const cncGenerals = el.directProfile.value === "cnc_generals" || el.directProfile.value === "cnc_generals_zero_hour";
      const codenameEagle = el.directProfile.value === "codename_eagle";
      const flatout2 = el.directProfile.value === "flatout2";
      const myth3 = el.directProfile.value === "myth3";
      const wheelOfTime = el.directProfile.value === "wheel_of_time";
      const swat4Stetchkov = el.directProfile.value === "swat4_stetchkov_syndicate";
      const farCry = el.directProfile.value === "far_cry";
      const farCry2 = el.directProfile.value === "far_cry_2";
      const painkillerBlack = el.directProfile.value === "painkiller_black";
      const sacredGold = el.directProfile.value === "sacred_gold";
      const sacred2Gold = el.directProfile.value === "sacred_2_gold";
      const battlefield2 = el.directProfile.value === "battlefield_2";
      const interstate76 = ["interstate76", "interstate76_nitro"].includes(el.directProfile.value);
      const starcraft = el.directProfile.value === "starcraft";
      const dungeonKeeper2 = el.directProfile.value === "dungeon_keeper2";
      const battlezone = el.directProfile.value === "battlezone";
      const roadRash = isRoadRashProfile(el.directProfile.value);
      // BattleZone uses 21000 only as the helper probe/sentinel. The Rust route
      // hook treats this profile specially and also catches WUDPLAN peers in
      // the native dynamic UDP 21100-21299 range.
      const gamePort = nfsHp2 ? 8511 : nfsUnderground || nfsUnderground2 ? 3658 : igi2 ? 26001 : nolf || blood2 ? 27888 : nolf2 ? 26888 : forsaken ? 2300 : prostreet ? 10104 : shift ? 1042 : ageOfMythology ? 2299 : cncGenerals ? 8086 : codenameEagle ? 210 : flatout2 ? 23757 : myth3 ? 3453 : wheelOfTime ? 8777 : swat4Stetchkov ? 10480 : farCry ? 49001 : farCry2 ? 9002 : painkillerBlack ? 3455 : sacredGold ? 2005 : sacred2Gold ? 7001 : battlefield2 ? 16567 : interstate76 ? 21157 : starcraft ? 6112 : dungeonKeeper2 ? 7575 : battlezone ? 21000 : roadRash ? 6995 : 7777;
      // XIII's host ports are sorted as 7099,7777, so localBasePort+1 is the
      // helper socket that actually maps to gameplay UDP 7777. DK2 uses an
      // isolated 127.0.0.2:7575 helper endpoint for both TCP and UDP.
      const helperPort = nfsHp2 ? 8511 : nfsUnderground ? 3658 : nfsUnderground2 ? directLocalBasePort() : igi2 ? directLocalBasePort() : nolf ? 27888 : blood2 ? directLocalBasePort() : nolf2 ? 26888 : forsaken ? directLocalBasePort() : prostreet ? 10104 : shift ? directLocalBasePort() : interstate76 ? 21157 : xiii ? directLocalBasePort() + 1 : ageOfMythology || cncGenerals || codenameEagle || flatout2 || myth3 || wheelOfTime || swat4Stetchkov || farCry || farCry2 || painkillerBlack || sacredGold || sacred2Gold || battlefield2 || starcraft || roadRash ? directLocalBasePort() : dungeonKeeper2 ? 7575 : 40000;
      const message = await invoke<string>("launch_ut2004_join_program", {
        path: gameExe,
        label: "Game",
        args: gameArgs,
        routeLabel: getDirectProfile().name,
        gamePort,
        helperPort,
        hostMode: roadRash && role === "host",
        // Display-only role hint: Far Cry/SWAT/Painkiller HOST deliberately reuse
        // the symmetric JOIN-style hook behavior, but their logs should still
        // identify the actual UI role correctly.
        logRole: role,
        forceElevated: Boolean(getDirectProfile().forceElevatedGameLaunch),
      });
      log(message);
    } else if (el.directProfile.value === "settlers4") {
      const message = await invoke<string>("launch_ut2004_join_program", {
        path: gameExe,
        label: "Game",
        args: gameArgs,
        routeLabel: activeProfile.name,
        gamePort: 3105,
        helperPort: 3105,
        hostMode: role === "host",
        forceElevated: Boolean(activeProfile.forceElevatedGameLaunch),
      });
      log(message);
    } else if (el.directProfile.value === "swat3") {
      const message = await invoke<string>("launch_swat3_program", { path: gameExe, label: "Game", args: gameArgs, forceElevated: Boolean(getDirectProfile().forceElevatedGameLaunch) });
      log(message);
    } else if (el.directProfile.value === "worms_world_party_remastered") {
      log(await invoke<string>("launch_worms_remastered", { path: gameExe, args: gameArgs, host: role === "host" }));
    } else if (activeProfile.lanDiscovery) {
      // Only LAN discovery needs redirection. The advertised game ports use loopback directly.
      log(await invoke<string>("launch_captured_lan_program", {
        path: gameExe, args: gameArgs, profile: el.directProfile.value,
        ...activeProfile.lanDiscovery,
      }));
    } else if (role === "join" && ["rise_of_the_triad_ludicrous", "turok2_remastered", "blood_refreshed_supply", "outlaws_remastered", "sin_gold", "sin_reloaded"].includes(el.directProfile.value)) {
      log(await invoke<string>("launch_captured_lan_program", {
        path: gameExe, args: gameArgs, profile: el.directProfile.value,
        gamePort: firstDirectPort(), helperPort: directLocalBasePort(),
      }));
    } else if (activeProfile.lanRoutePort) {
      log(await invoke<string>("launch_ut2004_join_program", {
        path: gameExe, label: "Game", args: gameArgs, routeLabel: activeProfile.name,
        gamePort: activeProfile.lanRoutePort, helperPort: directLocalBasePort(), hostMode: role === "host", logRole: role,
      }));
    } else if (getDirectProfile().protocol === "directplay") {
      const message = await invoke<string>("launch_legacy_directplay_join_program", {
        path: gameExe,
        label: "Game",
        args: gameArgs,
        forceAllTcp: usesDirectPlayForcedConnectHook(),
        // payload SockAddr sanitization remains handled independently in Rust.
        virtualIdentity: usesLegacyDirectPlayIdentityHook(),
        virtualUdpIdentity: usesLegacyDirectPlayUdpIdentityHook(),
        redirectUdp: true,
        forceElevated: Boolean(getDirectProfile().forceElevatedGameLaunch),
        processWideConnectFallback: ["blood2", "star_wars_gb", "star_wars_gb_clone_campaigns", "settlers3", "alien_nations"].includes(el.directProfile.value),
      });
      log(message);
    } else {
      if (el.directProfile.value === "house_of_the_dead_2" && /(?:^|[\\/])hotd2\.exe$/i.test(gameExe)) {
        const direct = gameArgs.filter((arg, i) => {
          const option = /^--(host|join|code|peer|lobby|port)(?:=|$)/i;
          if (option.test(arg)) return false;
          const prev = gameArgs[i - 1];
          return !prev || !option.test(prev) || prev.includes("=") || arg.startsWith("-");
        });
        gameArgs.splice(0, gameArgs.length, ...direct, "--lobby", "127.0.0.1:27020");
        log("HOTD2 private lobby selected on 127.0.0.1:27020. Online Private > " + (role === "host" ? "Host with Code. Share the five digits shown in the game." : "Join with Code. Enter the five digits from the host game."));
      }
      const cruisnHost = el.directProfile.value === "cruisinusa" ? role === "host" : undefined;
      await launchDirectExecutable(gameExe, "Game", gameArgs, Boolean(getDirectProfile().forceElevatedGameLaunch), cruisnHost);
      if (cruisnHost !== undefined) log(cruisnHost ? "Cruis'n USA Head to Head HOST selected. Wait for Player 2." : "Cruis'n USA Head to Head JOIN selected. Automatic connection to 127.0.0.1:47630.");
    }
    if (gameArgsText) log(`${role.toUpperCase()} launched with the configured game arguments.`);
    if (el.directProfile.value === "simcity_4") {
      log("SC4MP HANDOFF: sc4mpclient.exe has been launched with required UAC elevation. GNH tunnels TCP 7240 only; after synchronization SC4MP itself must launch SimCity 4. If GAME TRAFFIC CONFIRMED appears but SimCity 4 still does not open on this PC, inspect the local SC4MP game path/installation or SC4MP client error.");
    }
    if (el.directProfile.value === "simpsons_hit_and_run") {
      log("SHAR MP DIRECT CONNECT: Multiplayer (Beta) must use Host 127.0.0.1 and Port 7777. GNH now tunnels the RakNet game path on UDP 7777; public server-browser discovery/TCP listing is not required for a private GNH room.");
    }
    if (el.directProfile.value === "nolf" && role === "join") {
      log("NOLF JOIN preset enabled: joystick input disabled and mouse-look enabled. Use the in-game LAN server browser; helper captures discovery on UDP 27888.");
    }
  } else if (sameArguments) {
    log("Automatic game launch skipped: server and game executable plus arguments are identical.");
  } else if (!gameExe && !(role === "host" && effectiveServerExe)) {
    log("Automatic game launch skipped: no game executable is selected for this profile.");
  }

  if (
    role === "host"
    && el.directProfile.value === "battlefield_vietnam"
    && launchDedicatedServer
    && Boolean(serverExe)
  ) {
    void monitorBattlefieldVietnamFirstDedicatedCrash(serverExe, serverArgs);
  }
}

function generateRoomCode(): string {
  // Keep generated room codes visually unambiguous in the host/join dialog.
  // In the current UI font J and 9 are easy to confuse (for example T9SUFX
  // vs TJSUFX), which creates two one-peer relay rooms that otherwise look
  // like a networking failure. Existing manually entered J/9 codes still work.
  const alphabet = "ABCDEFGHKLMNPQRSTUVWXYZ2345678";
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (value) => alphabet[value % alphabet.length]).join("");
}

function sanitizeRoomCode(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
}

function showHostRoomDialog(roomCode: string): Promise<boolean> {
  el.hostRoomCodeDisplay.textContent = roomCode;
  el.hostRoomCodeDisplay.hidden = !roomCode;
  el.copyHostRoomCodeBtn.hidden = !roomCode;
  el.hostRoomDialog.querySelector("h2")!.textContent = "Share this room code";
  const relayName = selectedRelayLabel();
  const hasRelayChoice = el.relayNode.options.length > 1;
  const dosboxScreenMirror = activeAppMode() === "dosbox" && selectedDosboxProfile()?.network_mode === "screenmirror";
  const relayNote = dosboxScreenMirror
    ? " Screen Mirror uses direct HOST networking only (UDP input + TCP video); no relay is allocated."
    : !hasRelayChoice
      ? ""
      : (activeAppMode() === "pcem" || activeAppMode() === "direct_game")
        ? ` Relay: ${relayName}. The joining player must select the same relay location.`
        : ` Relay: ${relayName}.`;
  el.hostRoomVisibilityHint.textContent = (el.roomPublic.checked
    ? "Public room: the room code is shown in Games Web Lobby and activity. Share it with the joining player and continue when ready."
    : "Private room: Games Web Lobby and activity will show PRIVATE instead of this code. Share the real code directly with invited players only.") + relayNote;
  if (activeAppMode() === "direct_game" && el.directProfile.value === "openkeeper") {
    el.hostRoomVisibilityHint.textContent = "Click Continue and start to register the code. Create the room on port 7575 in OpenKeeper before connecting in the game." + relayNote;
  }
  el.hostRoomDialog.returnValue = "";
  return new Promise((resolve) => {
    const onClose = () => {
      el.hostRoomDialog.removeEventListener("close", onClose);
      resolve(el.hostRoomDialog.returnValue === "continue");
    };
    el.hostRoomDialog.addEventListener("close", onClose);
    el.hostRoomDialog.showModal();
  });
}

function showJoinRoomDialog(): Promise<string | null> {
  el.joinRoomCodeInput.value = sanitizeRoomCode(el.roomCode.value);
  el.joinRoomCodeError.hidden = true;

  return new Promise((resolve) => {
    const finish = (value: string | null) => {
      el.joinRoomDialog.removeEventListener("close", onClose);
      el.confirmJoinRoomBtn.removeEventListener("click", onConfirm);
      el.joinRoomCodeInput.removeEventListener("keydown", onKeyDown);
      resolve(value);
    };
    const onClose = () => finish(null);
    const onConfirm = () => {
      const code = normalizeJoinCode(sanitizeRoomCode(el.joinRoomCodeInput.value));
      el.joinRoomCodeInput.value = code;
      if (!/^(?:[A-Z0-9]{6}|TERRARIA)$/.test(code)) {
        el.joinRoomCodeError.hidden = false;
        el.joinRoomCodeInput.focus();
        return;
      }
      el.joinRoomDialog.removeEventListener("close", onClose);
      el.joinRoomDialog.close("join");
      finish(code);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Enter") {
        event.preventDefault();
        onConfirm();
      }
    };

    el.joinRoomDialog.addEventListener("close", onClose);
    el.confirmJoinRoomBtn.addEventListener("click", onConfirm);
    el.joinRoomCodeInput.addEventListener("keydown", onKeyDown);
    el.joinRoomDialog.showModal();
    window.setTimeout(() => el.joinRoomCodeInput.focus(), 0);
  });
}

async function copyRoomCode() {
  const roomCode = el.hostRoomCodeDisplay.textContent?.trim() || "";
  if (!roomCode) return;
  try {
    await navigator.clipboard.writeText(roomCode);
    log(`Room code copied: ${roomCode}`);
  } catch {
    log(`Room code: ${roomCode}`);
  }
}

async function ensureRoomCode() {
  if (!el.roomCode.value.trim()) {
    el.roomCode.value = generateRoomCode();
    await saveConfig();
    log(`Room code generated: ${el.roomCode.value}`);
  }
}

async function startIpxWrapperSession(role: "host" | "join"): Promise<IpxWrapperSessionInfo> {
  if (activeAppMode() !== "ipxwrapper") {
    throw new Error(`Internal launch-mode mismatch: refusing to start Windows IPXWrapper while app mode is ${activeAppMode()}. Re-select Windows IPXWrapper games and try again.`);
  }
  const profile = getDirectProfile();
  if (profile.protocol !== "ipxwrapper" || !profile.ipxLobbyKey || !profile.ipxLegacyPort) {
    throw new Error("Selected profile does not contain IPXWrapper lobby metadata.");
  }

  const gameExe = el.directGameExe.value.trim();
  if (!gameExe) {
    throw new Error("Select the game's .exe first. IPXWrapper needs the game folder so the helper can write ipxwrapper.ini.");
  }

  const roomCode = role === "join" ? sanitizeRoomCode(el.roomCode.value) : "";
  if (role === "join" && roomCode.length !== 6) {
    throw new Error("Enter the 6-character IPXWrapper room code first.");
  }

  setStatus(role === "host" ? "Creating IPXWrapper room..." : "Resolving IPXWrapper room...", "warn");
  const info = await invoke<IpxWrapperSessionInfo>("start_ipxwrapper_session", {
    role,
    roomCode,
    gameKey: profile.ipxLobbyKey,
    gameName: profile.name,
    gameExe,
    legacyPort: profile.ipxLegacyPort,
    roomPublic: el.roomPublic.checked,
    relayKey: el.relayNode.value || config.relay_key || defaultConfig.relay_key,
    relayHost: selectedRelayNode()?.host || config.udp_relay_host || defaultConfig.udp_relay_host,
    relayUrl: config.relay_url || defaultConfig.relay_url,
  });

  el.roomCode.value = info.code;
  config.room_code = info.code;
  await saveConfig();

  log(`IPXWRAPPER NATIVE READY: role=${role.toUpperCase()} room=${info.code} game=${profile.name} fallback=${info.relay_host}:${info.relay_port}.`);
  log(`IPXWrapper config written and verified: ${info.ini_path}`);
  if (!info.wrapper_detected) {
    log("IPXWRAPPER WARNING: wsock32.dll/ipxwrapper.dll was not detected in the resolved game/IPXWrapper folder. The helper wrote and verified ipxwrapper.ini, but the wrapper DLL still needs to be installed beside the game that loads it.");
  }
  setStatus(`IPXWrapper ready — room ${info.code}`, "ok");
  return info;
}

async function startDosboxIpxSession(role: "host" | "join"): Promise<DosboxSessionInfo> {
  if (activeAppMode() !== "dosbox") {
    throw new Error(`Internal launch-mode mismatch: refusing to start DOSBox while app mode is ${activeAppMode()}.`);
  }
  const profile = selectedDosboxProfile();
  if (!profile) throw new Error("Select a DOSBox multiplayer game first.");

  const dosboxRoot = el.dosboxRoot.value.trim();
  if (!dosboxRoot) throw new Error("Select the DOSBox folder first.");

  const roomCode = role === "join" ? sanitizeRoomCode(el.roomCode.value) : "";
  if (role === "join" && roomCode.length !== 6) {
    throw new Error("Enter the 6-character DOSBox room code first.");
  }

  const screenMirror = profile.network_mode === "screenmirror";
  const modeLabel = screenMirror ? "DOSBox Screen Mirror" : profile.network_mode === "nullmodem" ? "DOSBox NullModem" : "DOSBox IPX";
  setStatus(
    role === "host"
      ? screenMirror ? `Creating ${modeLabel} direct room...` : `Creating ${modeLabel} relay room...`
      : screenMirror ? `Resolving ${modeLabel} direct host...` : `Resolving ${modeLabel} relay room...`,
    "warn",
  );
  const info = await invoke<DosboxSessionInfo>("start_dosbox_ipx_session", {
    role,
    roomCode,
    gameKey: profile.key,
    dosboxRoot,
    roomPublic: el.roomPublic.checked,
    relayKey: el.relayNode.value || config.relay_key || defaultConfig.relay_key,
    relayHost: selectedRelayNode()?.host || config.udp_relay_host || defaultConfig.udp_relay_host,
    relayUrl: config.relay_url || defaultConfig.relay_url,
  });

  el.roomCode.value = info.code;
  config.room_code = info.code;
  config.dosbox_root = dosboxRoot;
  config.dosbox_profile = profile.key;
  await saveConfig();

  screenMirrorState = info.network_mode === "screenmirror" && info.screen_mirror_session_id !== null
    ? { session_id: info.screen_mirror_session_id, code: info.code, game_key: info.game_key, role, phase: "registered" } : null;
  bridgeRunning = true;
  updateButtons();
  const activeModeLabel = info.network_mode === "screenmirror" ? "Screen Mirror" : info.network_mode === "nullmodem" ? "NullModem" : "IPX";
  if (info.network_mode === "screenmirror") {
    log(`DOSBOX SCREEN MIRROR ROOM REGISTERED: role=${role.toUpperCase()} room=${info.code} game=${info.game_name} host=${info.relay_host} input=UDP ${info.relay_port} video=TCP ${info.video_port}; helper listeners and frames are not confirmed; relay/P2P disabled.`);
  } else {
    log(`DOSBOX ${activeModeLabel} READY: role=${role.toUpperCase()} room=${info.code} game=${info.game_name} relay=${info.relay_host}:${info.relay_port}.`);
  }
  log(`DOSBox profile: ${info.ini_path}`);
  setStatus(screenMirrorState ? `Screen Mirror room ${info.code} registered — helper pending` : `DOSBox ${activeModeLabel} ready — room ${info.code}`, screenMirrorState ? "warn" : "ok");
  return info;
}

async function launchSelectedDosboxGame(role: "host" | "join", info: DosboxSessionInfo) {
  if (activeAppMode() !== "dosbox") {
    throw new Error(`Internal launch-mode mismatch: DOSBox launcher blocked while app mode is ${activeAppMode()}.`);
  }
  if (!el.launchDosboxGame.checked) {
    log("Automatic DOSBox launch is disabled. The room remains active until Stop is pressed.");
    return;
  }
  let playerSlot: number | null = null;
  if (role === "join" && info.network_mode === "screenmirror" && info.max_players > 2) {
    const raw = window.prompt(`Choose player slot (2-${info.max_players}). Each remote player must use a different slot.`, "2");
    if (raw === null) {
      log("Screen-mirror JOIN cancelled before the viewer/controller was launched.");
      return;
    }
    const parsed = Number.parseInt(raw, 10);
    playerSlot = Number.isFinite(parsed) && parsed >= 2 && parsed <= info.max_players ? parsed : 2;
  }
  const message = await invoke<string>("launch_dosbox_ipx_game", {
    role,
    gameKey: info.game_key,
    dosboxRoot: el.dosboxRoot.value.trim(),
    relayHost: info.relay_host,
    relayPort: info.relay_port,
    playerSlot,
  });
  log(message);
}

async function startBridge(): Promise<IpxWrapperSessionInfo | null> {
  await saveConfig();
  const cfg = formToConfig();
  if (cfg.app_mode === "direct_game") {
    if (cfg.direct_profile === "cnc_generals_zero_hour_remastered") {
      if (!el.launchDirectGame.checked) throw Error("ZHR needs automatic game launch on HOST and JOIN.");
      cfg.direct_upnp_enabled={...cfg.direct_upnp_enabled,[cfg.direct_profile]:false};
    }
    if (cfg.direct_profile === "red_alert3" && !el.launchDirectGame.checked) {
      throw new Error("RA3 requires automatic game launch on HOST and JOIN. Enable it and start the room again.");
    }
    if (cfg.direct_role === "join" && cfg.direct_profile === "gforce") {
      log(await invoke<string>("join_gforce",{path:el.directGameExe.value.trim()}));
    }
    if (cfg.direct_role === "host") {
      const profile = getDirectProfile();
      const autoDetect = Boolean(profile.dedicatedServerImages?.length) || /\.exe$/i.test(el.directServerExe.value.trim());
      const ports = profile.dedicatedServerToggle ? profile.ports : cfg.direct_udp_ports;
      const listening = autoDetect && ["tcp", "udp", "mixed", "directplay"].includes(profile.protocol)
        && await invoke<boolean>("detect_dedicated_server", {
          gamePath: el.directGameExe.value.trim(),
          serverPath: el.directServerExe.value.trim(),
          knownImages: profile.dedicatedServerImages || [],
          protocol: profile.protocol,
          ports,
          targetIp: cfg.direct_profile === "terraria" ? "127.0.0.1" : cfg.direct_target_ip,
        }).catch(error => {
          log(`Dedicated server detection unavailable: ${error}`);
          return false;
        });
      if (el.directRole.value !== "host" || el.directProfile.value !== cfg.direct_profile
          || el.roomCode.value.trim().toUpperCase() !== cfg.room_code || activeAppMode() !== "direct_game") {
        throw new Error("The selected HOST room changed. Start the room again.");
      }
      if (listening) {
        saveDirectRoleFields();
        detectedDedicatedHost = { profileId: cfg.direct_profile, roomCode: cfg.room_code };
        el.directGameArguments.value = configuredGameArgumentsFor();
        el.directUdpPorts.value = configuredDirectPorts();
        cfg.direct_udp_ports = el.directUdpPorts.value || effectiveDirectPorts();
        cfg.direct_local_base_port = directLocalBasePort();
        updateDirectProfileUi(false);
        log(`HOST dedicated server detected on ${cfg.direct_protocol.toUpperCase()} ${ports}. Using the running server.`);
      }
      if (profile.dedicatedServerRequiredOnHost && useDedicatedServer()
          && el.launchDirectGame.checked && !el.directServerExe.value.trim() && !listening) {
        throw new Error(`Select ${profile.dedicatedServerHint || "the dedicated server executable"} or start the server before opening the room.`);
      }
    }
    const matched = matchedJoinRoom();
    if (matched?.ports && getDirectProfile().editablePorts) cfg.direct_udp_ports = matched.ports;
    cfg.direct_use_dedicated_server[`${cfg.direct_profile}:${cfg.direct_role}`] = useDedicatedServer();
  }

  if (cfg.app_mode === "dosbox") {
    throw new Error("DOSBox multiplayer uses the Host and Join buttons so the helper can create or resolve the correct web-lobby room type.");
  }

  if (cfg.app_mode === "direct_game" && cfg.direct_protocol === "native") {
    throw new Error("Native online/LAN profiles do not start a GNH tunnel. Use Host or Join to launch the game, then use its built-in networking.");
  }

  if ((cfg.app_mode === "direct_game" || cfg.app_mode === "ipxwrapper") && cfg.direct_protocol === "ipxwrapper") {
    const info = await startIpxWrapperSession(cfg.direct_role === "host" ? "host" : "join");
    bridgeRunning = true;
    updateButtons();
    await syncChatOverlay();
    return info;
  }

  setStatus("Starting Rust bridge...", "warn");
  if (cfg.app_mode === "direct_game") {
    if (cfg.direct_protocol === "native_room") {
      log(`Native multiplayer rendezvous room: role=${cfg.direct_role.toUpperCase()} game=${cfg.game_name}. GNH coordinates the room/launch; game packets remain native.`);
      log(`Game networking: ${el.directConnectAddress.textContent}`);
    } else {
      log(`Direct IP ${cfg.direct_protocol.toUpperCase()} tunnel: role=${cfg.direct_role.toUpperCase()} ports=${cfg.direct_udp_ports}`);
      log(`Joining game address: ${el.directConnectAddress.textContent}`);
    }
  } else if (cfg.bridge_backend === "localhost") {
    log(`PCem connection: localhost DLL. Helper RX=${cfg.helper_udp_port}, PCem RX=${cfg.pcem_udp_port}`);
  } else {
    log(`PCem connection: network adapter. ${cfg.pcem_ip} -> ${cfg.peer_ip}`);
    log(`Adapter: ${cfg.adapter_name || "not selected"}`);
  }
  log(cfg.app_mode === "direct_game"
    ? cfg.direct_protocol === "native_room"
      ? "GNH coordinates the room. Game traffic uses the game's built-in networking."
      : `Data transport: AUTO P2P first (${cfg.direct_protocol.toUpperCase()}) -> existing relay fallback if the direct peer mesh cannot be established.`
    : `Data transport: ${cfg.data_transport === "udp" ? "Direct UDP" : "WebSocket binary fallback"}`);

  try {
    await invoke("start_bridge", { cfg });
  } catch (error) {
    if (cfg.direct_role === "host") clearDetectedDedicatedHost();
    throw error;
  }

  bridgeRunning = true;
  updateButtons();
  await syncChatOverlay();
  return null;
}

let chatOverlayQueue: Promise<void> = Promise.resolve();
function syncChatOverlay(stopping = false): Promise<void> {
  const request = chatOverlayRequest(activeAppMode(), el.directProfile.value,
    bridgeRunning && !stopping, el.chatOverlayEnabled.checked,
    el.roomCode.value, el.chatOverlayNick.value);
  chatOverlayQueue = chatOverlayQueue.catch(error => log(`Chat Overlay: ${error}`)).then(async () => {
    try {
      if (request) log(await invoke<string>("configure_chat_overlay", request));
      else await invoke("stop_chat_overlay");
    } catch (error) {
      log(`Chat Overlay: ${error}. The game tunnel remains independent.`);
    }
  });
  return chatOverlayQueue;
}

// Only retry a pending Cruis'n JOIN. Never relaunch after transport readiness.
type CruisnAttempt = { room:string; retries:number; scheduled:boolean };
let cruisnAttempt: CruisnAttempt | null = null;
function retryCruisn(): boolean {
  const attempt = cruisnAttempt;
  const current = () => attempt === cruisnAttempt && attempt !== null &&
    activeAppMode() === "direct_game" && el.directProfile.value === "cruisinusa" &&
    el.directRole.value === "join" && el.roomCode.value === attempt.room;
  if (!attempt || !current()) return false;
  if (attempt.scheduled) return true;
  if (attempt.retries >= 3) { cruisnAttempt = null; return false; }
  attempt.scheduled = true;
  const delay = 1000 * ++attempt.retries;
  log(`Cruis'n USA: retry ${attempt.retries}/3 in ${delay/1000}s.`);
  window.setTimeout(async () => {
    if (!current() || sessionTransitioning) return;
    try {
      await stopBridgeRuntime("Cruis'n USA retry",true,true);
      if (!current()) return;
      resetDirectTransportReadiness();
      pendingDirectLaunchRole = el.launchDirectGame.checked ? "join" : null;
      attempt.scheduled = false;
      await startBridge();
    } catch (error) {
      attempt.scheduled = false;
      log(String(error));
      if (current() && !retryCruisn()) { pendingDirectLaunchRole=null; setStatus("Bridge error","bad"); }
    }
  },delay);
  return true;
}

async function stopBridgeRuntime(reason: string, automatic: boolean, retry = false) {
  if (!retry) cruisnAttempt = null;
  if (sessionTransitioning) {
    throw new Error("Another tunnel reset is already in progress.");
  }

  sessionTransitioning = true;
  delete el.directConnectAddress.dataset.zhrRoom;
  delete el.directConnectAddress.dataset.zhrDisplay;
  if (el.directProfile.value === "cnc_generals_zero_hour_remastered") {
    el.directConnectAddress.textContent = getDirectProfile().connectAddress;
  }
  screenMirrorState = null;
  clearJoinedPcemRoom();
  updateButtons();
  setStatus(automatic ? "Resetting previous tunnel..." : "Stopping Rust bridge...", "warn");
  log(`${automatic ? "Auto reset" : "Stop"}: ${reason}`);

  try {
    // Always call the Rust stop command, even when the frontend thinks the
    // bridge is stopped. This also clears a stale runtime after a game/profile
    // change or after delayed bridge events.
    await syncChatOverlay(true);
    await invoke("stop_bridge");

    // Give Windows a brief moment to release localhost UDP/TCP sockets before
    // the next game tunnel binds them again.
    await wait(250);

    bridgeRunning = false;
    pendingDirectLaunchRole = null;
    resetDirectTransportReadiness();
    resetBridgeCounters();
    clearDetectedDedicatedHost();
    setStatus(automatic ? "Previous tunnel closed — ready" : "Bridge stopped", "warn");
    log(automatic
      ? "Previous tunnel fully closed. Old room, channels and local game sockets were cleared."
      : "Rust bridge stopped.");
  } finally {
    sessionTransitioning = false;
    updateButtons();
  }
}

async function resetBridgeForNewSession(reason: string) {
  await stopBridgeRuntime(reason, true);
}

async function stopBridge() {
  await stopBridgeRuntime("manual stop requested", false);
}

async function checkRivalsLaunch(role: DirectRole) {
  if (activeAppMode() !== "direct_game" || !el.launchDirectGame.checked) return true;
  const game = el.directGameExe.value.trim();
  const server = el.directServerExe.value.trim();
  const dedicated = role === "host" && useDedicatedServer("nfs_rivals", role);
  const selected = game || (dedicated ? server : "");
  const [path, savedVersion, version] = await invoke<[string,string,string]>("inspect_turbo_rivals", {path:selected});
  if (el.directProfile.value !== "nfs_rivals" || el.directGameExe.value.trim() !== game ||
      el.directServerExe.value.trim() !== server || el.directRole.value !== role) return false;
  log(`TurboRivals ${role.toUpperCase()} · saved EXE ${savedVersion} · ${selected} · GNH admin=OFF`);
  if (path !== selected) {
    if (!window.confirm(`TurboRivals ${savedVersion}\n${selected}\n\nUse the detected installation for HOST and JOIN?\nTurboRivals ${version}\n${path}\n\nCancel to keep the current path and stop.`)) return false;
    if (game) el.directGameExe.value = path;
    if (server && server.toLowerCase() === selected.toLowerCase()) el.directServerExe.value = path;
    await saveConfig();
    log(`TurboRivals · selected ${version} · ${path}`);
  }
  if (dedicated && server && server.toLowerCase() !== selected.toLowerCase()) {
    const [,serverVersion] = await invoke<[string,string,string]>("inspect_turbo_rivals", {path:server});
    if (version !== serverVersion) throw Error(`TurboRivals server ${serverVersion} and launcher ${version} differ. Select the same installation for both.`);
  }
  if (version === "1.7.0") {
    const update = window.confirm(`This file is still TurboRivals 1.7.0.\n${path}\n\nOpen TurboRivals for an update before starting the room? After installing, leave the updated window open and retry HOST or JOIN. Cancel to stop and browse for another copy.`);
    if (update) log(await invoke<string>("launch_direct_program",{path,label:"Game",args:[],forceElevated:false}));
    setStatus("Select the updated TurboRivals.exe and retry", "warn");
    return false;
  }
  return true;
}

async function hostRoom() {
  const profile = getDirectProfile();
  if (joinRoomBusy || sessionTransitioning) return;
  if (isWindowsGameMode()) {
    setDirectRoleValue("host");
    updateDirectProfileUi(false);
  }
  matchedDirectRoom = null;
  clearDetectedDedicatedHost();
  if (isWindowsGameMode() && profile.protocol === "native") {
    await resetBridgeForNewSession("starting a native-online game");
    await saveConfig();
    log(`${profile.name}: native networking profile; GNH room/tunnel is intentionally not used.`);
    setStatus(`${profile.name} — use built-in Online / LAN`, "ok");
    if (el.launchDirectGame.checked) await launchDirectPrograms("host");
    return;
  }
  if (
    isWindowsGameMode()
    && activeAppMode() !== "direct_game"
    && profile.dedicatedServerRequiredOnHost
    && useDedicatedServer()
    && el.launchDirectGame.checked
    && !el.directServerExe.value.trim()
  ) {
    throw new Error(`Select ${profile.dedicatedServerHint || "the dedicated server executable"} before Host room, or disable automatic launch and start the server manually.`);
  }

  if (activeAppMode() === "dosbox") {
    await resetBridgeForNewSession("starting a new DOSBox multiplayer host room");
    await saveConfig();

    let info: DosboxSessionInfo;
    try {
      info = await startDosboxIpxSession("host");
    } catch (error) {
      bridgeRunning = false;
      updateButtons();
      throw error;
    }

    const confirmed = await showHostRoomDialog(info.code);
    if (!confirmed) {
      await stopBridgeRuntime("DOSBox multiplayer host room cancelled", true);
      return;
    }

    const modeLabel = info.network_mode === "screenmirror" ? "DOSBox Screen Mirror" : info.network_mode === "nullmodem" ? "DOSBox NullModem" : "DOSBox IPX";
    log(info.network_mode === "screenmirror"
      ? `HOST room registered; helper launch pending. Room=${info.code} Visibility=${el.roomPublic.checked ? "PUBLIC" : "PRIVATE"} Game=${info.game_name} Mode=${modeLabel} DIRECT input UDP ${info.relay_port} + video TCP ${info.video_port}; no relay.`
      : `Host active. Room=${info.code} Visibility=${el.roomPublic.checked ? "PUBLIC" : "PRIVATE"} Game=${info.game_name} Mode=${modeLabel} relay ${info.relay_host}:${info.relay_port}`);
    await launchSelectedDosboxGame("host", info);
    return;
  }

  if (isWindowsGameMode() && profile.protocol === "ipxwrapper") {
    await resetBridgeForNewSession("starting a new IPXWrapper host room");
    await saveConfig();
    pendingDirectLaunchRole = null;

    let info: IpxWrapperSessionInfo;
    try {
      const started = await startBridge();
      if (!started) throw new Error("IPXWrapper room creation returned no session information.");
      info = started;
    } catch (error) {
      bridgeRunning = false;
      updateButtons();
      throw error;
    }

    const confirmed = await showHostRoomDialog(info.code);
    if (!confirmed) {
      await stopBridgeRuntime("IPXWrapper host room cancelled", true);
      return;
    }

    log(`Host active. Room=${info.code} Visibility=${el.roomPublic.checked ? "PUBLIC" : "PRIVATE"} Game=${profile.name} Mode=IPXWrapper AUTO fallback=${info.relay_host}:${info.relay_port}`);
    if (el.launchDirectGame.checked) {
      await launchDirectPrograms("host");
    }
    return;
  }

  const roomCode = generateRoomCode();
  el.roomCode.value = roomCode;
  if (!await showHostRoomDialog(roomCode)) {
    log("Host room cancelled before the tunnel was started.");
    return;
  }
  if (el.directProfile.value === "nfs_rivals" && !await checkRivalsLaunch("host")) return;
  await resetBridgeForNewSession("starting a new host room");
  await saveConfig();
  log(`New host room code: ${el.roomCode.value}`);
  resetDirectTransportReadiness();
  pendingDirectLaunchRole = activeAppMode() === "direct_game" && el.launchDirectGame.checked ? "host" : null;
  try {
    await startBridge();
  } catch (error) {
    pendingDirectLaunchRole = null;
    throw error;
  }

  const cfg = formToConfig();
  log(`Host active. Room=${cfg.room_code} Visibility=${cfg.room_public ? "PUBLIC" : "PRIVATE"} Game=${cfg.game_name || "Game"} Mode=${cfg.app_mode === "direct_game" ? (cfg.direct_protocol === "native_room" ? "Native networking + GNH room" : `Direct IP ${cfg.direct_protocol.toUpperCase()}`) : cfg.network_mode}`);

  if (cfg.app_mode === "pcem" && cfg.launch_pcem) {
    await launchPcem();
  }
}

function clearJoinedPcemRoom() {
  joinedPcemRoom = null;
  el.gameName.readOnly = false;
  el.gameName.placeholder = "[PCEM] Game Name";
}

function prepareJoinedPcemRoom(code: string) {
  joinedPcemRoom = { code: sanitizeRoomCode(code), startedAt: Date.now(), gameName: "" };
  // An unresolved JOIN must not advertise the previous game's name. The
  // relay already provides the room title in room-info, including private rooms.
  el.gameName.value = "";
  el.gameName.readOnly = true;
  el.gameName.placeholder = "Waiting for room name...";
  log(`PCem JOIN room=${joinedPcemRoom.code}: waiting for the room name from the relay.`);
}

async function applyJoinedPcemRoomName(event: unknown) {
  const joined = joinedPcemRoom;
  if (!joined || sessionTransitioning || activeAppMode() !== "pcem"
      || sanitizeRoomCode(el.roomCode.value) !== joined.code || joined.gameName) return;
  if (!event || typeof event !== "object") return;
  const info = event as Partial<PcemRoomNameEvent>;
  if (typeof info.room_code !== "string" || info.room_code.trim().toUpperCase() !== joined.code
      || info.app_mode !== "pcem" || typeof info.game_name !== "string"
      || typeof info.received_at_ms !== "number" || !Number.isFinite(info.received_at_ms)
      || info.received_at_ms < joined.startedAt) return;
  const gameName = Array.from(info.game_name.replace(/[\u0000-\u001f\u007f-\u009f]/g, " ").trim()).slice(0, 80).join("");
  if (!gameName) return;
  // Pin the first resolved room title for this JOIN. A later host departure
  // must not replace it with an old client's saved game name.
  joined.gameName = gameName;
  el.gameName.value = gameName;
  config = formToConfig();
  log(`PCem room name resolved: Room=${joined.code} Game=${gameName} (relay room metadata).`);
  try {
    await invoke("save_config", { cfg: config });
  } catch (error) {
    log(`Room name resolved, but saving it failed: ${error}`);
  }
}

function autoJoinCatalogs() {
  return {
    windows: Object.entries(directProfiles).map(([key, game]) => ({ key, name: game.name, legacyName: game.legacyName, protocol: game.protocol, ipxKey: game.ipxLobbyKey })),
    dosbox: dosboxProfiles,
  };
}

async function applyAutoJoinSelection(selected: AutoJoinSelection) {
  // Capture unsaved local paths/arguments before selecting the new profile.
  const next = formToConfig();
  const room = selected.room;
  if (room.source === "relay") {
    const node = relayCatalog.nodes[room.relay_key];
    if (!node || node.ws_url !== room.relay_url) throw Error("The found relay is no longer in the local relay directory. Find the room again.");
    next.relay_key = node.key; next.relay_url = node.ws_url;
    next.udp_relay_host = node.host; next.udp_relay_port = node.udp_port;
  }
  next.app_mode = selected.mode; next.room_code = room.code; next.direct_role = "join";
  next.game_name = selected.title;
  if (selected.mode === "dosbox") next.dosbox_profile = selected.profile;
  if (selected.mode === "direct_game" || selected.mode === "ipxwrapper") {
    if (selected.profile !== next.direct_profile) next.direct_udp_ports = "";
    next.direct_profile = selected.profile;
    if (selected.mode === "direct_game") {
      matchedDirectRoom = { profileId: selected.profile, roomCode: room.code, dedicated: room.dedicated, ports: room.direct_ports.trim() };
    }
  }
  if (selected.mode === "pcem") next.network_mode = room.network_mode;
  if (["udp", "websocket"].includes(room.data_transport)) next.data_transport = room.data_transport;
  config = next;
  configToForm(config);
  updateAppModeUi();
  if (selected.mode === "dosbox") refreshDosboxProfileUi();
  if (selected.mode === "direct_game" && room.direct_ports
      && el.directUdpPorts.value.replace(/\s/g, "") !== room.direct_ports.replace(/\s/g, "")) {
    throw Error(`${selected.name}: the saved game/engine settings do not match HOST ports ${room.direct_ports}. Select the matching game version or use manual Join room.`);
  }
  if ((selected.mode === "direct_game" || selected.mode === "ipxwrapper") && el.launchDirectGame.checked && !el.directGameExe.value.trim()) {
    await browseGameExe();
    if (!el.directGameExe.value.trim()) throw Error(`Select the local executable for ${selected.name} before joining.`);
  }
  log(`Room code corrected the selection: Room=${room.code} Game=${selected.name} Mode=${selected.mode}${room.relay_key ? ` Relay=${room.relay_key}` : ""}.`);
}

async function resolveJoinProfileFromCode(roomCode: string) {
  const namedTerraria = roomCode === "TERRARIA";
  let result: AutoJoinResult;
  try {
    result = await lookupRoomWithHostWait(() => invoke<AutoJoinResult>("lookup_room_by_code", {
      roomCode,
      relays: Object.values(relayCatalog.nodes || {})
        .filter(node => !namedTerraria || node.key === el.relayNode.value)
        .map(node => ({ key: node.key, url: node.ws_url })),
    }), roomCode, () => {
      log(`HOST room ${roomCode} is not registered yet; waiting up to 12 seconds before choosing the game. Confirm Continue and start on HOST if its code dialog is still open.`);
      setStatus("Waiting for HOST room registration...", "warn");
    });
  } catch (error) {
    if (namedTerraria) throw Error(`Could not find the Terraria server on the selected relay: ${error}`);
    log(`Room profile lookup unavailable; keeping the manual selection: ${error}`);
    return;
  }
  const catalog = autoJoinCatalogs();
  let selected: AutoJoinSelection;
  try {
    selected = resolveAutoJoin(result, roomCode, catalog.windows, catalog.dosbox);
  } catch (error) {
    if (namedTerraria) throw error;
    // Lookup is an additional correction, never a replacement for manual Join.
    log(`Room profile could not be selected automatically; keeping the manual selection: ${error}`);
    return;
  }
  const currentProfile = selected.mode === "dosbox" ? el.dosboxProfile.value : el.directProfile.value;
  const sameRelay = selected.room.source !== "relay" ||
    (el.relayNode.value === selected.room.relay_key && selectedRelayNode()?.ws_url === selected.room.relay_url);
  if (activeAppMode() === selected.mode && (selected.mode === "pcem" || currentProfile === selected.profile) && sameRelay) {
    if (selected.mode === "direct_game") {
      const { direct_ports: ports, dedicated } = selected.room;
      saveDirectRoleFields();
      matchedDirectRoom = { profileId: selected.profile, roomCode: selected.room.code, dedicated, ports: ports.trim() };
      el.directGameArguments.value = configuredGameArgumentsFor();
      if (ports || getDirectProfile().dedicatedServerToggle) el.directUdpPorts.value = configuredDirectPorts();
      if (ports && el.directUdpPorts.value.replace(/\s/g, "") !== ports.replace(/\s/g, "")) {
        throw Error(`${selected.name}: the local game settings do not match HOST ports ${ports}. Select the matching game version or use manual Join room.`);
      }
    }
    log(`Room code ${roomCode} confirms the selected game: ${selected.name}.`);
  } else {
    await applyAutoJoinSelection(selected);
  }
  if (selected.mode === "direct_game" && selected.room.dedicated != null) {
    log(`Room code ${roomCode}: HOST uses ${selected.room.dedicated ? "a dedicated server" : "in-game hosting"}. Applied to this JOIN.`);
  }
}

async function joinRoom() {
  if (joinRoomBusy || sessionTransitioning) return;
  joinRoomBusy = true; updateButtons();
  try { await joinRoomWithProfileLookup(); }
  finally { joinRoomBusy = false; updateButtons(); }
}

async function joinRoomWithProfileLookup() {
  const profile = getDirectProfile();
  if (isWindowsGameMode() && profile.protocol === "native") {
    await resetBridgeForNewSession("starting a native-online game");
    setDirectRoleValue("join");
    updateDirectProfileUi(false);
    await saveConfig();
    log(`${profile.name}: native networking profile; GNH room/tunnel is intentionally not used.`);
    setStatus(`${profile.name} — use built-in Online / LAN`, "ok");
    if (el.launchDirectGame.checked) await launchDirectPrograms("join");
    return;
  }

  const roomCode = await showJoinRoomDialog();
  if (!roomCode) {
    log("Join room cancelled before the tunnel was started.");
    return;
  }
  if (isWindowsGameMode()) {
    setDirectRoleValue("join");
    if (matchedDirectRoom) {
      saveDirectRoleFields();
      matchedDirectRoom = null;
      el.directGameArguments.value = configuredGameArgumentsFor();
      el.directUdpPorts.value = configuredDirectPorts();
    }
    updateDirectProfileUi(false);
  }
  el.roomCode.value = roomCode;
  await withBusyOverlay("Checking the room's game profile...", () => resolveJoinProfileFromCode(roomCode), "Joining room");
  if (activeAppMode() === "direct_game" && el.directProfile.value === "soldat") {
    if (!window.confirm("Soldat JOIN — enter IP 127.0.0.1 and port 40000 in Join Game. Change the default destination port 23073 to 40000. Leave the local player port unchanged.")) return;
  }

  if (el.directProfile.value === "nfs_rivals" && !await checkRivalsLaunch("join")) return;
  await resetBridgeForNewSession("starting a new join session");
  if (activeAppMode() === "pcem") prepareJoinedPcemRoom(roomCode);

  if (isWindowsGameMode()) {
    setDirectRoleValue("join");
    updateDirectProfileUi(false);
  }
  try {
    await saveConfig();
  } catch (error) {
    clearJoinedPcemRoom();
    throw error;
  }

  if (activeAppMode() === "dosbox") {
    let info: DosboxSessionInfo;
    try {
      info = await startDosboxIpxSession("join");
    } catch (error) {
      bridgeRunning = false;
      updateButtons();
      throw error;
    }
    const modeLabel = info.network_mode === "screenmirror" ? "DOSBox Screen Mirror" : info.network_mode === "nullmodem" ? "DOSBox NullModem" : "DOSBox IPX";
    log(info.network_mode === "screenmirror"
      ? `JOIN room resolved; viewer launch pending. Room=${info.code} Game=${info.game_name} Mode=${modeLabel} DIRECT host=${info.relay_host} input UDP ${info.relay_port} + video TCP ${info.video_port}; no relay.`
      : `Join active. Room=${info.code} Game=${info.game_name} Mode=${modeLabel} relay ${info.relay_host}:${info.relay_port}`);
    await launchSelectedDosboxGame("join", info);
    return;
  }

  if (isWindowsGameMode() && getDirectProfile().protocol === "ipxwrapper") {
    pendingDirectLaunchRole = null;
    let info: IpxWrapperSessionInfo;
    try {
      const started = await startBridge();
      if (!started) throw new Error("IPXWrapper room lookup returned no session information.");
      info = started;
    } catch (error) {
      bridgeRunning = false;
      updateButtons();
      throw error;
    }

    log(`Join active. Room=${info.code} Game=${getDirectProfile().name} Mode=IPXWrapper AUTO fallback=${info.relay_host}:${info.relay_port}`);
    if (el.launchDirectGame.checked) {
      await launchDirectPrograms("join");
    }
    return;
  }

  resetDirectTransportReadiness();
  cruisnAttempt = activeAppMode() === "direct_game" && el.directProfile.value === "cruisinusa"
    ? {room:el.roomCode.value, retries:0, scheduled:false} : null;
  pendingDirectLaunchRole = activeAppMode() === "direct_game" && el.launchDirectGame.checked ? "join" : null;
  try {
    await startBridge();
  } catch (error) {
    if (retryCruisn()) { log(String(error)); return; }
    pendingDirectLaunchRole = null;
    clearJoinedPcemRoom();
    throw error;
  }

  const cfg = formToConfig();
  log(`Join active. Room=${cfg.room_code} Game=${cfg.game_name || "waiting for room name"} Mode=${cfg.app_mode === "direct_game" ? (cfg.direct_protocol === "native_room" ? "Native networking + GNH room" : `Direct IP ${cfg.direct_protocol.toUpperCase()}`) : cfg.network_mode}`);

  if (cfg.app_mode === "pcem" && cfg.launch_pcem) {
    await launchPcem();
  }
}

async function init() {
  setStatus("Loading...", "warn");
  populateDirectProfileOptions();
  updateButtons();

  await listen<PcemRoomNameEvent>("pcem-room-name", (event) => applyJoinedPcemRoomName(event.payload));
  await listen<{ room: string; status: string; detail: string }>("chat-overlay-status", ({ payload }) => {
    log(`Chat Overlay [${payload.room}] ${payload.status}${payload.detail ? `: ${payload.detail}` : ""}`);
  });
  await listen<string>("chat-overlay-name", ({ payload }) => {
    el.chatOverlayNick.value = payload;
    config.chat_overlay_nick = payload;
    void saveConfig().catch(error => log(`Could not save chat name: ${error}`));
  });

  await listen<ScreenMirrorEvent>("screen-mirror-state", ({ payload }) => {
    if (sessionTransitioning) return;
    const next = applyScreenMirrorEvent(screenMirrorState, payload);
    if (next === screenMirrorState) return;
    screenMirrorState = next;
    if (!next) return;
    if (next.phase === "closed" || next.phase === "close_failed" || next.phase === "exited") bridgeRunning = false;
    const text = next.phase === "ready" ? "Screen Mirror HOST local listeners ready — Internet/frame delivery unverified"
      : next.phase === "starting" ? "Screen Mirror starting — finish the native setup dialog"
      : next.phase === "viewer" ? "Screen Mirror viewer launched — check native receive counters"
      : next.phase === "closing" ? "Screen Mirror helper exited — closing HOST room"
      : next.phase === "closed" ? "Screen Mirror HOST room closed"
      : next.phase === "exited" ? "Screen Mirror JOIN viewer closed"
      : next.phase === "close_failed" ? "Screen Mirror room close failed — see log" : "Screen Mirror launch failed — see log";
    setStatus(text, next.phase === "failed" || next.phase === "close_failed" ? "bad" : "warn");
    updateButtons();
  });

  await listen<BridgeEvent>("bridge-event", (event) => {
    const e = event.payload;
    if (e.kind === "park-wait" || e.kind === "park-ready" || e.kind === "park-ended") {
      if (!sessionTransitioning && el.directProfile.value === "rollercoaster_tycoon_2") {
        el.directConnectAddress.dataset.parkWaiting = e.kind === "park-wait" ? "1" : "";
        if (el.directConnectAddress.dataset.parkWaiting) setStatus("Waiting for game server", "warn");
        else if (e.kind === "park-ready") setStatus("OpenRCT2 server connected", "ok");
        else setStatus("OpenRCT2 waiting for JOIN", "warn");
        log(e.message);
      }
      return;
    }
    if (["stopped","disconnected","error","started"].includes(e.kind)) delete el.directConnectAddress.dataset.parkWaiting;
    if (el.directConnectAddress.dataset.parkWaiting && e.kind === "stats" && el.directProfile.value !== "rollercoaster_tycoon_2") delete el.directConnectAddress.dataset.parkWaiting;
    if (e.kind === "zhr-path") {
      const [room, display] = e.message.split("|");
      if (!sessionTransitioning && display && room && room === el.roomCode.value.trim()
          && activeAppMode() === "direct_game" && el.directProfile.value === "cnc_generals_zero_hour_remastered") {
        el.directConnectAddress.dataset.zhrRoom = room;
        el.directConnectAddress.dataset.zhrDisplay = display;
        el.directConnectAddress.textContent = display;
        log(`ZHR 172 · ${display}`);
      }
      return;
    }
    if (["stopped", "disconnected", "error"].includes(e.kind)
        && el.directConnectAddress.dataset.zhrRoom) {
      delete el.directConnectAddress.dataset.zhrRoom;
      delete el.directConnectAddress.dataset.zhrDisplay;
      if (el.directProfile.value === "cnc_generals_zero_hour_remastered") {
        el.directConnectAddress.textContent = getDirectProfile().connectAddress;
      }
    }
    if (screenMirrorState && ["connected", "started", "disconnected", "stopped"].includes(e.kind)) {
      // Screen Mirror lifecycle is scoped by session ID. Generic queued events
      // from an earlier bridge cannot change this room's state.
      log(e.message);
      return;
    }

    if (e.kind === "hook-status" || e.kind === "channel-warning") {
      // A failed native connection attempt closes that channel, while the
      // transport/room and already admitted players continue running.
      log(e.message);
      return;
    }

    // The WebSocket's RTT and empty status snapshots do not measure IPX game traffic.
    const ipx = activeAppMode() === "ipxwrapper";
    if (e.kind === "ipx-path" && (!ipx || sessionTransitioning)) return;
    if (!ipx || e.kind === "ipx-path" || e.kind === "stopped") {
      el.peerCount.textContent = String(e.peers);
      el.linkMode.textContent = e.link_mode || "RELAY";
      el.capPackets.textContent = String(e.cap_packets);
      el.relayTx.textContent = String(e.relay_tx);
      el.relayRx.textContent = String(e.relay_rx);
      el.relayRtt.textContent = ipx && !e.relay_rtt_ms ? "—" : String(e.relay_rtt_ms || 0);
      el.injected.textContent = String(e.injected);
      el.dropped.textContent = String(e.dropped);
    }
    if (e.kind === "ipx-path") return;

    const lifecycleEvent = e.kind === "connected"
      || e.kind === "started"
      || e.kind === "disconnected"
      || e.kind === "stopped";

    if (sessionTransitioning && lifecycleEvent) {
      // A stopped bridge can still have queued lifecycle events in the WebView.
      // Do not let those events mark the freshly reset UI as running again.
      if (e.kind === "stopped") log(e.message);
    } else if (e.kind === "connected") {
      bridgeRunning = true;
      setStatus("Rust bridge connected", "ok");
      log(e.message);
      if (cruisnAttempt && markDirectTransportReady(e.message)) cruisnAttempt = null;
      if (pendingDirectLaunchRole && activeAppMode() === "direct_game" && markDirectTransportReady(e.message)) {
        const role = pendingDirectLaunchRole;
        pendingDirectLaunchRole = null;
        launchDirectPrograms(role).catch((error) => {
          setStatus("Game launch failed", "bad");
          log(`Automatic game/server launch failed: ${error}`);
        });
      }
    } else if (e.kind === "started") {
      bridgeRunning = true;
      setStatus("Rust bridge running", "ok");
      log(e.message);
    } else if (e.kind === "disconnected" || e.kind === "stopped") {
      if (ipx && e.kind === "stopped") el.linkMode.textContent = "—";
      bridgeRunning = false;
      pendingDirectLaunchRole = null;
      setStatus("Bridge status", "warn");
      log(e.message);
    } else if (e.kind === "error") {
      if (retryCruisn()) { log(e.message); return; }
      pendingDirectLaunchRole = null;
      setStatus("Bridge error", "bad");
      log(e.message);
    } else if (e.kind === "warning") {
      // H281: the WebSocket control/signaling path is not the PCem Ethernet
      // data path. A live direct mesh may continue carrying frames while the
      // helper reconnects signaling, so do not turn a healthy P2P bridge red.
      if ((e.link_mode || "").startsWith("DIRECT P2P")) {
        bridgeRunning = true;
        setStatus("P2P active — signaling reconnecting", "warn");
      } else {
        setStatus("Bridge warning", "warn");
      }
      log(e.message);
    } else if (e.kind === "status") {
      if ((e.link_mode || "").startsWith("DIRECT P2P")
          && (e.message.includes("FULL-MESH P2P ACTIVE")
              || e.message.includes("bidirectional Ethernet P2P data CONFIRMED"))) {
        bridgeRunning = true;
        if (!el.directConnectAddress.dataset.parkWaiting) setStatus("Direct P2P mesh active", "ok");
      }
      log(e.message);
    } else if (e.kind === "stats") {
      // A stats event from a live P2P data path is authoritative enough to
      // clear an older transient control/signaling warning in the UI.
      if ((e.link_mode || "").startsWith("DIRECT P2P")) {
        bridgeRunning = true;
        if (!el.directConnectAddress.dataset.parkWaiting) setStatus("Direct P2P mesh active", "ok");
      }
    }

    updateButtons();
  });

  await loadConfig();
  if (!el.chatOverlayNick.value.trim()) {
    try { el.chatOverlayNick.value = await invoke<string>("chat_overlay_default_name"); }
    catch { el.chatOverlayNick.value = "Player"; }
    config.chat_overlay_nick = el.chatOverlayNick.value;
  }
  await loadRelayCatalog();
  try {
    await loadDosboxProfiles();
  } catch (error) {
    log(`DOSBox profile list failed: ${error}`);
  }
  await ensureRoomCode();
  updateDirectProfileUi(false);
  updateAppModeUi();
  updateDataTransportUi();

  if (activeAppMode() === "pcem" && el.bridgeBackend.value === "pcap") {
    await refreshAdapters();
  } else if (activeAppMode() === "pcem") {
    setStatus("Ready — localhost DLL", "ok");
  }

  if (config.update_check_on_startup && (config.update_manifest_url || "").trim()) {
    void checkForUpdates(false);
  }
}

async function autoStopAfterDirectSettingChange(reason: string) {
  if (!bridgeRunning || sessionTransitioning) return;
  await stopBridgeRuntime(`${reason}; waiting for the next Host/Join action`, true);
}

el.chatOverlayEnabled.addEventListener("change", () => {
  void saveConfig().then(() => syncChatOverlay()).then(updateButtons)
    .catch(error => log(`Could not save Chat Overlay preference: ${error}`));
});
el.chatOverlayNick.addEventListener("input", () => { config.chat_overlay_nick = el.chatOverlayNick.value; });
el.chatOverlayNick.addEventListener("change", () => {
  void saveConfig().then(() => syncChatOverlay()).catch(error => log(`Chat Overlay name: ${error}`));
});

el.pcGamingWikiBtn.addEventListener("click", async () => {
  const url = el.pcGamingWikiBtn.dataset.url || "";
  if (!url) return;
  try {
    await invoke("open_external_url", { url });
  } catch (error) {
    log(`Could not open PCGamingWiki: ${error}`);
  }
});

el.engineModBtn.addEventListener("click", async () => {
  const url = el.engineModBtn.dataset.url || "";
  if (!url) return;
  try {
    await invoke("open_external_url", { url });
  } catch (error) {
    log(`Could not open engine/mod page: ${error}`);
  }
});

el.extraGameLinkBtn.addEventListener("click", async () => {
  if (!isWindowsGameMode()) return;
  const link = extraGameLinks[el.directProfile.value];
  if (!link) return;
  try { await invoke("open_external_url", { url: link.url }); }
  catch (error) { log(`Could not open ${link.label}: ${error}`); }
});

el.melonloaderBtn.addEventListener("click", async () => {
  if (!isWindowsGameMode() || el.directProfile.value !== "the_long_dark") return;
  try {
    await invoke("open_external_url", { url: "https://github.com/LavaGang/MelonLoader" });
  } catch (error) {
    log(`Could not open MelonLoader: ${error}`);
  }
});

el.chairloaderBtn.addEventListener("click", async () => {
  if (el.directProfile.value !== "prey_2017_coop") return;
  try {
    await invoke("open_external_url", { url: "https://github.com/thelivingdiamond/Chairloader" });
  } catch (error) {
    log(`Could not open Chairloader: ${error}`);
  }
});

el.serverListBtn.addEventListener("click", async () => {
  const profileId = el.directProfile.value;
  if (profileId !== "interstate76" && profileId !== "interstate76_nitro") return;

  const gameExe = el.directGameExe.value.trim();
  if (!gameExe) {
    setStatus("Select the game EXE first.", "bad");
    log("Add server list failed: game executable path is empty.");
    return;
  }

  try {
    el.serverListBtn.disabled = true;
    const message = await invoke<string>("install_interstate76_server_list", {
      gameKey: profileId,
      gameExe,
    });
    log(message);
    setStatus("Server list installed.", "ok");
  } catch (error) {
    log(`Add server list failed: ${error}`);
    setStatus("Could not install server list.", "bad");
  } finally {
    el.serverListBtn.disabled = false;
  }
});

el.gameHelpBtn.addEventListener("click", async () => {
  const url = el.gameHelpBtn.dataset.url;
  if (!url) return;
  try { await invoke("open_external_url", { url }); }
  catch (error) { log(`Could not open forum help: ${error}`); }
});

el.storeBtn.addEventListener("click", async () => {
  const url = el.storeBtn.dataset.url || "";
  if (!url) return;
  try {
    await invoke("open_external_url", { url });
  } catch (error) {
    log(`Could not open game store page: ${error}`);
  }
});

el.appMode.addEventListener("change", () => {
  const currentProfileId = el.directProfile.value;
  const currentProfile = directProfiles[currentProfileId];
  if (currentProfile) {
    if (currentProfile.protocol === "ipxwrapper") lastIpxWrapperProfile = currentProfileId;
    else if (!isEmulatorProfile(currentProfileId)) lastDirectIpProfile = currentProfileId;
  }
  updateAppModeUi();
  const label = el.appMode.value === "emulator" ? "Emulator Multiplayer" : activeAppMode() === "direct_game"
    ? "Direct IP / DirectPlay / Native Windows games"
    : activeAppMode() === "ipxwrapper"
      ? "Windows IPXWrapper games"
      : activeAppMode() === "dosbox"
        ? "DOSBox multiplayer"
        : "Emulator Multiplayer";
  log(`Game connection type selected: ${label}.`);
  if (activeAppMode() === "dosbox") {
    log("DOSBox lazy profile mode: only the selected game profile is checked/installed when Host or Join starts.");
  }
  saveConfig().catch((e) => log(`Could not save game connection type: ${e}`));
  autoStopAfterDirectSettingChange("game connection type changed")
    .catch((e) => log(`Automatic tunnel reset failed: ${e}`));
});

el.emulatorProfile.addEventListener("change", () => {
  updateAppModeUi();
  log(`Emulator selected: ${el.emulatorProfile.selectedOptions[0]?.textContent || "PCem"}.`);
  saveConfig().catch(error => log(`Could not save emulator selection: ${error}`));
  autoStopAfterDirectSettingChange("emulator changed").catch(error => log(`Automatic tunnel reset failed: ${error}`));
});
el.screenMirrorUpnpEnabled.addEventListener("change", () => {
  saveConfig().catch(error => log(`Could not save Screen Mirror UPnP setting: ${error}`));
});

el.globalGameSearch.addEventListener("input", () => {
  populateGlobalGameSearchResults();
});
el.globalGameSearch.addEventListener("keydown", (event) => {
  if (event.key !== "Enter") return;
  event.preventDefault();
  applyGlobalGameSearch();
});
el.globalGameSearchBtn.addEventListener("click", applyGlobalGameSearch);
el.globalGameSearchResults.addEventListener("change", () => {
  activateGlobalGameSearchResult(el.globalGameSearchResults.value)
    .catch((error) => log(`Game search selection failed: ${error}`));
});

el.dosboxProfile.addEventListener("change", async () => {
  config.dosbox_profile = el.dosboxProfile.value || defaultConfig.dosbox_profile;
  el.screenMirrorUpnpBox.hidden = selectedDosboxProfile()?.network_mode !== "screenmirror";
  refreshDosboxProfileUi();
  try {
    await saveConfig();
  } catch (error) {
    log(`Could not save DOSBox game selection: ${error}`);
  }
});

el.browseDosboxRootBtn.addEventListener("click", async () => {
  try {
    const selected = await open({
      multiple: false,
      directory: true,
      title: "Select DOSBox folder",
      defaultPath: el.dosboxRoot.value.trim() || undefined,
    });
    if (typeof selected !== "string" || !selected) return;
    el.dosboxRoot.value = selected;
    refreshDosboxProfileUi();
    await saveConfig();
    log(`DOSBox folder selected: ${selected}. Profiles are installed lazily; use Add IPX Profiles to copy all embedded DOSBox profiles now.`);
  } catch (error) {
    log(`DOSBox folder/profile setup failed: ${error}`);
  }
});

el.installDosboxProfilesBtn.addEventListener("click", async () => {
  try {
    await installMissingDosboxProfiles(true);
    await saveConfig();
  } catch (error) {
    log(`DOSBox profile installation failed: ${error}`);
  }
});


el.dosboxRoot.addEventListener("change", async () => {
  refreshDosboxProfileUi();
  try {
    await saveConfig();
  } catch (error) {
    log(`Could not save DOSBox folder: ${error}`);
  }
});

el.launchDosboxGame.addEventListener("change", () => {
  saveConfig().catch((error) => log(`Could not save DOSBox launch preference: ${error}`));
});

el.directProfile.addEventListener("change", () => {
  const executables = { ...(config.direct_game_executables || {}) };
  const previousPath = el.directGameExe.value.trim();
  executables[lastDirectProfile] = previousPath;
  config.direct_game_executables = executables;
  saveDirectRoleFields(lastDirectProfile);
  matchedDirectRoom = null;
  detectedDedicatedHost = null;
  const isoImages = { ...(config.direct_iso_images || {}) };
  const previousIso = el.directIsoPath.value.trim();
  if (previousIso) isoImages[lastDirectProfile] = previousIso;
  else delete isoImages[lastDirectProfile];
  config.direct_iso_images = isoImages;
  const servers = { ...(config.direct_server_executables || {}) };
  const previousServer = el.directServerExe.value.trim();
  if (previousServer) servers[lastDirectProfile] = previousServer;
  else delete servers[lastDirectProfile];
  config.direct_server_executables = servers;
  const serverArguments = { ...(config.direct_server_arguments || {}) };
  serverArguments[lastDirectProfile] = el.directServerArguments.value.trim();
  config.direct_server_arguments = serverArguments;
  config.direct_upnp_enabled = {
    ...(config.direct_upnp_enabled || {}),
    [lastDirectProfile]: !upnpOffProfiles.has(lastDirectProfile) && el.directUpnpEnabled.checked,
  };

  lastDirectProfile = el.directProfile.value;
  if (getDirectProfile(lastDirectProfile).protocol === "ipxwrapper") lastIpxWrapperProfile = lastDirectProfile;
  else if (!isEmulatorProfile(lastDirectProfile)) lastDirectIpProfile = lastDirectProfile;
  el.directGameExe.value = executables[lastDirectProfile] ?? defaultConfig.direct_game_executables?.[lastDirectProfile] ?? "";
  el.directIsoPath.value = isoImages[lastDirectProfile] || "";
  const nextProfile = getDirectProfile(lastDirectProfile);
  el.useDedicatedServer.checked = useDedicatedServer(lastDirectProfile);
  el.launchDirectGame.checked = directAutoLaunch(lastDirectProfile, lastDirectRole);
  el.directUpnpEnabled.checked = !upnpOffProfiles.has(lastDirectProfile)
    && Boolean((config.direct_upnp_enabled || {})[lastDirectProfile]);
  el.directGameArguments.value = configuredGameArgumentsFor(
    lastDirectProfile,
    useDedicatedServer(lastDirectProfile),
    el.directRole.value === "host" ? "host" : "join",
  );
  el.directServerExe.value = servers[lastDirectProfile]
    || (["battlefield_vietnam", "opensoldat", "soldat", "midnight_club_la"].includes(lastDirectProfile) ? defaultConfig.direct_server_executables?.[lastDirectProfile] : "")
    || "";
  el.directServerArguments.value = Object.prototype.hasOwnProperty.call(serverArguments, lastDirectProfile)
    ? serverArguments[lastDirectProfile]
    : (nextProfile.defaultServerArguments || "");
  normalizeSpecialProfileArguments(lastDirectProfile);
  resetFirewallUi();
  updateDirectProfileUi(true);
  autoStopAfterDirectSettingChange("Windows game profile changed")
    .catch((e) => log(`Automatic tunnel reset failed: ${e}`));
});

el.quakeMode.addEventListener("change", async () => {
  if (el.directProfile.value !== "quake") return;

  const gameArguments = { ...(config.direct_game_arguments || {}) };
  // The previous mode value is recoverable from the currently displayed port.
  const previousMode: QuakeMode = el.directUdpPorts.value.trim().startsWith("27500") ? "quakeworld" : "netquake";
  const role = el.directRole.value === "host" ? "host" : "join";
  const previousKey = `quake:${previousMode}:${role}`;
  gameArguments[previousKey] = el.directGameArguments.value.trim();
  config.direct_game_arguments = gameArguments;

  el.directUdpPorts.value = effectiveDirectPorts("quake");
  const nextKey = gameArgumentsConfigKey("quake", useDedicatedServer("quake"), role);
  el.directGameArguments.value = Object.prototype.hasOwnProperty.call(gameArguments, nextKey)
    ? gameArguments[nextKey]
    : defaultGameArgumentsForProfile("quake", useDedicatedServer("quake"), role);
  if (isWindowsGameMode()) el.gameName.value = quakeDisplayName();
  resetFirewallUi("Quake protocol changed. Check firewall again if needed.");
  updateDirectProfileUi(false);

  try {
    config = formToConfig();
    await invoke("save_config", { cfg: config });
    log(`Quake protocol selected: ${quakeMode() === "quakeworld" ? "QuakeWorld / ezQuake (UDP 27500)" : "NetQuake (UDP 26000)"}.`);
  } catch (e) {
    log(`Quake protocol save failed: ${e}`);
  }
  autoStopAfterDirectSettingChange("Quake protocol changed")
    .catch((e) => log(`Automatic tunnel reset failed: ${e}`));
});

el.useDedicatedServer.addEventListener("change", async () => {
  const profileId = el.directProfile.value;
  if (!profileUsesDedicatedToggle(profileId) || matchedJoinRoom()?.dedicated != null || detectedLocalDedicatedServer()) return;

  const oldDedicated = useDedicatedServer(profileId);
  const oldPorts = effectiveDirectPorts(profileId);
  const oldLocalBasePort = directLocalBasePort(profileId);
  const gameArguments = { ...(config.direct_game_arguments || {}) };
  gameArguments[gameArgumentsConfigKey(profileId, oldDedicated)] = el.directGameArguments.value.trim();
  config.direct_game_arguments = gameArguments;
  if (lastDirectRole === "join") matchedDirectRoom = null;
  config.direct_use_dedicated_server = {
    ...(config.direct_use_dedicated_server || {}),
    [`${profileId}:${lastDirectRole}`]: el.useDedicatedServer.checked,
  };

  el.directGameArguments.value = configuredGameArgumentsFor(
    profileId,
    el.useDedicatedServer.checked,
    el.directRole.value === "host" ? "host" : "join",
  );
  normalizeSpecialProfileArguments(profileId);
  el.directUdpPorts.value = effectiveDirectPorts(profileId);
  resetFirewallUi(`${getDirectProfile(profileId).name} server mode changed. Check firewall again if needed.`);
  updateDirectProfileUi(false);
  try {
    config = formToConfig();
    await invoke("save_config", { cfg: config });
    log(`${getDirectProfile().name}: ${el.useDedicatedServer.checked ? "dedicated server" : "in-game host"} mode selected.`);
  } catch (e) {
    log(`${getDirectProfile(profileId).name} server mode save failed: ${e}`);
  }
  const newPorts = effectiveDirectPorts(profileId);
  const newLocalBasePort = directLocalBasePort(profileId);
  const transportChanged = oldPorts !== newPorts || oldLocalBasePort !== newLocalBasePort;
  if (transportChanged) {
    autoStopAfterDirectSettingChange(`${getDirectProfile(profileId).name} server mode changed`)
      .catch((e) => log(`Automatic tunnel reset failed: ${e}`));
  } else if (bridgeRunning) {
    log(`${getDirectProfile(profileId).name}: server mode changed without changing tunnel ports; active session stays connected.`);
  }
});

el.addGtaServerBtn.addEventListener("click", async () => {
  const id = el.directProfile.value;
  if (!id.endsWith("_gtac") || sessionTransitioning || bridgeRunning) return;
  const serverExe = el.directServerExe.value.trim() || defaultConfig.direct_server_executables?.[id] || "";
  const folder = serverExe.replace(/[^\\/]+$/, "");
  if (!window.confirm(`Add GTA Connected server files to\n${folder}\n\nIncludes XML configs and resources for III, Vice City, San Andreas and IV. Existing files are kept. Install Server.exe separately. Close the server before continuing.`)) return;
  try {
    const message = await withBusyOverlay("Copying GTA Connected resources…", () =>
      invoke<string>("add_gta_server_files", {serverExe}), "Add server files");
    if (el.directProfile.value === id) {
      if (!el.directServerExe.value.trim()) el.directServerExe.value = serverExe;
      if (!el.directServerArguments.value.trim()) el.directServerArguments.value = defaultConfig.direct_server_arguments?.[id] || "";
    }
    log(message);
    window.alert(message);
  } catch (error) {
    log(`Add server files: ${error}`);
    window.alert(String(error));
  }
});

el.patchHostsBtn.addEventListener("click", async () => {
  const profile = el.directProfile.value;
  const alias = directProfiles[profile]?.hostsAliases?.[0];
  if (!alias || sessionTransitioning || !window.confirm(
    `Add to host for ${directProfiles[profile].name}?\n\n127.0.0.1\t${alias}\n\nThis affects all Windows applications and stays active after exit. Existing hosts will be backed up before changes. Conflicting entries will stop the patch. Windows will ask for permission.`
  )) return;
  try {
    const message = await withBusyOverlay("Waiting for Windows approval…", () =>
      invoke<string>("patch_game_hosts", { profile }), "Add to host");
    log(message);
    window.alert(message);
  } catch (error) {
    log(`Add to host: ${error}`);
    window.alert(String(error));
  }
});

el.directUpnpEnabled.addEventListener("change", async () => {
  const profileId = el.directProfile.value;
  const profile = getDirectProfile(profileId);
  if (upnpOffProfiles.has(profileId)) {
    el.directUpnpEnabled.checked = false;
  }
  config.direct_upnp_enabled = {
    ...(config.direct_upnp_enabled || {}),
    [profileId]: !upnpOffProfiles.has(profileId) && el.directUpnpEnabled.checked,
  };
  updateDirectProfileUi(false);
  try {
    config = formToConfig();
    await invoke("save_config", { cfg: config });
    log(`${profile.name}: automatic router UPnP ${el.directUpnpEnabled.checked ? "enabled" : "disabled"}.`);
  } catch (e) {
    log(`UPnP preference save failed: ${e}`);
  }
});

el.directRole.addEventListener("change", () => {
  setDirectRoleValue(el.directRole.value === "host" ? "host" : "join");
  updateDirectProfileUi(false);
  autoStopAfterDirectSettingChange("Direct IP role changed")
    .catch((e) => log(`Automatic tunnel reset failed: ${e}`));
  void saveConfig().catch(e => log(`Could not save HOST/JOIN settings: ${e}`));
});

el.launchDirectGame.addEventListener("change", () => {
  void saveConfig().catch(e => log(`Could not save automatic game launch: ${e}`));
});

el.directUdpPorts.addEventListener("input", () => {
  updateDirectProfileUi(false);
});

el.directUdpPorts.addEventListener("change", async () => {
  try {
    await saveConfig();
    await autoStopAfterDirectSettingChange("Direct IP game ports changed");
  } catch (e) {
    log(`Direct IP ports update failed: ${e}`);
  }
});

el.directGameArguments.addEventListener("change", async () => {
  try {
    config = formToConfig();
    await invoke("save_config", { cfg: config });
    log(`${lastDirectRole.toUpperCase()} game launch arguments saved for ${getDirectProfile().name}.`);
  } catch (e) {
    log(`Game launch arguments save failed: ${e}`);
  }
});

el.directServerArguments.addEventListener("change", async () => {
  try {
    config = formToConfig();
    await invoke("save_config", { cfg: config });
    log(`Dedicated server arguments saved for ${getDirectProfile().name}.`);
  } catch (e) {
    log(`Dedicated server arguments save failed: ${e}`);
  }
});

el.directGameExe.addEventListener("input", () => {
  refreshAutomaticQuakeMode(false);
  if (el.directProfile.value === "openkeeper") refreshGameInfo();
  if (el.directProfile.value === "quake") updateDirectProfileUi(false);
  resetFirewallUi("Game executable changed. Use Check firewall when you want to verify the rules.");
});

el.directServerExe.addEventListener("input", () => {
  refreshAutomaticQuakeMode(false);
  if (el.directProfile.value === "quake") updateDirectProfileUi(false);
  resetFirewallUi("Dedicated server executable changed. Run Check firewall or repair again.");
});

el.directServerExe.addEventListener("change", async () => {
  try {
    refreshAutomaticQuakeMode(true);
    updateDirectProfileUi(false);
    config = formToConfig();
    await invoke("save_config", { cfg: config });
    log(`Dedicated server executable saved for ${getDirectProfile().name}: ${el.directServerExe.value.trim() || "not selected"}`);
  } catch (e) {
    log(`Dedicated server executable save failed: ${e}`);
  }
});

el.directGameExe.addEventListener("change", async () => {
  try {
    refreshAutomaticQuakeMode(true);
    updateDirectProfileUi(false);
    config = formToConfig();
    await invoke("save_config", { cfg: config });
    log(`Game executable saved for ${getDirectProfile().name}: ${el.directGameExe.value.trim() || "not selected"}`);
  } catch (e) {
    setStatus("Could not save game executable", "bad");
    log(`Game executable save failed: ${e}`);
  }
});

el.directIsoPath.addEventListener("change", async () => {
  try {
    config = formToConfig();
    await invoke("save_config", { cfg: config });
    log(`ISO image saved for ${getDirectProfile().name}: ${el.directIsoPath.value.trim() || "not selected"}`);
  } catch (e) {
    log(`ISO image save failed: ${e}`);
  }
});

el.roomCode.addEventListener("input", () => {
  const roomCode = sanitizeRoomCode(el.roomCode.value);
  const refreshSettings = lastDirectRole === "join" && matchedDirectRoom?.roomCode !== roomCode && matchedDirectRoom?.profileId === el.directProfile.value
    || lastDirectRole === "host" && detectedDedicatedHost?.roomCode !== roomCode && detectedDedicatedHost?.profileId === el.directProfile.value;
  el.roomCode.value = roomCode;
  if (refreshSettings) {
    matchedDirectRoom = null;
    detectedDedicatedHost = null;
    el.directGameArguments.value = configuredGameArgumentsFor();
    el.directUdpPorts.value = configuredDirectPorts();
    updateDirectProfileUi(false);
  }
});

el.relayNode.addEventListener("change", async () => {
  const node = selectedRelayNode();
  if (!node) return;

  try {
    await autoStopAfterDirectSettingChange(`relay changed to ${node.name || node.key}`);
    config = formToConfig();
    await invoke("save_config", { cfg: config });
    log(`Relay selected: ${node.name || node.key} — ${node.host}:${node.udp_port}.`);
  } catch (error) {
    log(`Relay selection save/reset failed: ${error}`);
  }
});

el.dataTransport.addEventListener("change", () => {
  updateDataTransportUi();
  log(`Data transport selected: ${el.dataTransport.value === "udp" ? "UDP data plane" : "WebSocket fallback"}.`);
});

el.pcemUdpPath.addEventListener("change", async () => {
  try {
    await autoStopAfterDirectSettingChange(`PCem UDP path changed to ${el.pcemUdpPath.value === "relay" ? "relay only" : "P2P"}`);
    config = { ...config, ...formToConfig() };
    await saveConfig();
    log(`PCem UDP path selected: ${el.pcemUdpPath.value === "relay" ? "Relay only — STUN/hole punching disabled" : "P2P — dynamic full mesh with relay fallback"}.`);
  } catch (error) {
    log(`PCem UDP path save/reset failed: ${error}`);
  }
});

el.bridgeBackend.addEventListener("change", async () => {
  updateBackendUi();

  if (el.bridgeBackend.value === "pcap" && (el.adapterName.options.length === 0 || !el.adapterName.value)) {
    await refreshAdapters();
  }

  log(`PCem connection selected: ${el.bridgeBackend.value === "localhost" ? "localhost DLL" : "network adapter"}.`);
});

el.refreshAdaptersBtn.addEventListener("click", refreshAdapters);
el.browsePcemBtn.addEventListener("click", () => browsePcem().catch((e) => log(`Browse failed: ${e}`)));
el.browseGameExeBtn.addEventListener("click", () => browseGameExe().catch((e) => log(`Game browse failed: ${e}`)));
el.browseIsoBtn.addEventListener("click", () => browseGameIso().catch((e) => log(`ISO browse failed: ${e}`)));
el.browseServerExeBtn.addEventListener("click", () => browseServerExe().catch((e) => log(`Server browse failed: ${e}`)));
el.checkFirewallBtn.addEventListener("click", () => withBusyOverlay(
  "Checking Windows Firewall rules and policy…",
  () => checkFirewall(),
  "Please wait — checking firewall",
).catch((e) => {
  setStatus("Firewall check failed", "bad");
  el.firewallBadge.textContent = "Check failed";
  el.firewallBadge.className = "mode-tag caution";
  log(`Firewall check failed: ${e}`);
}));
el.repairFirewallBtn.addEventListener("click", () => withBusyOverlay(
  "Checking rules, waiting for UAC and applying the repair…",
  () => repairFirewall(),
  "Please wait — repairing firewall",
).catch((e) => {
  setStatus("Firewall repair failed", "bad");
  el.firewallBadge.textContent = "Repair failed";
  el.firewallBadge.className = "mode-tag caution";
  log(`Firewall repair failed: ${e}`);
}));
el.updateCheckOnStartup.addEventListener("change", () => {
  persistUpdateSettings().catch((e) => log(`Update preference save failed: ${e}`));
});
el.updateManifestUrl.addEventListener("change", () => {
  lastUpdateCheck = null;
  renderUpdateResult(null);
  persistUpdateSettings().catch((e) => log(`Update manifest URL save failed: ${e}`));
});
el.checkUpdateBtn.addEventListener("click", () => checkForUpdates(true).catch((e) => log(`Manual update check failed: ${e}`)));
el.installUpdateBtn.addEventListener("click", () => downloadAndApplyUpdate().catch((e) => {
  setStatus("Update failed", "bad");
  log(`GNH update failed: ${e}`);
}));

el.saveBtn.addEventListener("click", () => saveConfig().catch((e) => log(`Save failed: ${e}`)));
el.startBridgeBtn.addEventListener("click", () => startBridge().catch((e) => {
  bridgeRunning = false;
  setStatus("Bridge failed", "bad");
  log(`Start bridge failed: ${e}`);
  updateButtons();
}));
el.stopBridgeBtn.addEventListener("click", () => stopBridge().catch((e) => log(`Stop bridge failed: ${e}`)));
el.launchBtn.addEventListener("click", () => launchPcem().catch((e) => log(`Launch failed: ${e}`)));
el.copyHostRoomCodeBtn.addEventListener("click", () => copyRoomCode().catch((e) => log(`Copy room code failed: ${e}`)));
el.copyLogBtn.addEventListener("click", () => copyLog().catch((e) => log(`Copy log failed: ${e}`)));
document.querySelector("#discordSupportBtn")!.addEventListener("click", () => {
  void invoke("open_external_url", { url: "https://discord.com/invite/ZqGRBGF8JV" })
    .catch(error => {
      log(`Could not open Discord: ${error}`);
      setStatus("Could not open Discord.", "bad");
    });
});
el.loggingEnabled.addEventListener("change", () => persistLoggingSettings().catch((error) => {
  setStatus("Could not save log preference", "bad");
  log(`Could not save log preference: ${error}`);
}));
el.hostBtn.addEventListener("click", () => hostRoom().catch((e) => log(`Host failed: ${e}`)));
el.joinBtn.addEventListener("click", () => joinRoom().catch((e) => log(`Join failed: ${e}`)));


init().catch((e) => {
  setStatus("Startup failed", "bad");
  log(`Startup failed: ${e}`);
});

attachServerPresets(el.directServerArguments, () => el.directProfile.value, () => config, async () => {
  config = formToConfig();
  await invoke("save_config", {cfg: config});
}, message => log(message), [el.directProfile, el.directRole]);

const minecraftButton = document.getElementById("minecraftOptionsBtn") as HTMLButtonElement;
minecraftButton.onclick = async () => {
  minecraftButton.disabled = true;
  try {
    const { attachMinecraftOptions } = await import("./minecraft-options");
    attachMinecraftOptions(minecraftButton, el.directServerExe, el.directServerArguments, log);
    minecraftButton.disabled = false;
    if (!minecraftButton.hidden) minecraftButton.click();
  } catch (error) {
    minecraftButton.disabled = false;
    log(`Could not load Minecraft options: ${error}`);
  }
};

// DLL modification is opt-in. Host/Join only validate the existing patch.
el.ggc2PatchBtn.addEventListener("click", () => {
  if (bridgeRunning || sessionTransitioning) { log("Stop the GNH session and close Guns, Gore & Cannoli 2 before patching its LAN module."); return; }
  const path=el.directGameExe.value.trim();
  void withBusyOverlay("Patching the selected GGC2 LAN module; the original DLL is backed up…",async()=>{log(await invoke<string>("patch_ggc2_module",{path}));}).catch(e=>log(`GGC2 patch failed: ${e}`));
});

el.extraPatchBtn.addEventListener("click", async () => {
  const id = el.directProfile.value;
  try {
    if (id === "cnc_generals_zero_hour_remastered") {
      if (bridgeRunning || sessionTransitioning || joinRoomBusy) {log("Stop the GNH session before applying Patch.");return;}
      const path=el.directGameExe.value.trim();
      if (!window.confirm("Download missing GNH-LAN64.exe and license files from www.siljo-planet.net (up to 30 MB)? GNH checks both files and keeps the original game unchanged.")) return;
      const message=await withBusyOverlay("Checking installed ZHR files…",async()=>{
        const unlisten=await listen<string>("zhr-patch-progress",({payload})=>{ el.busyOverlayMessage.textContent=payload; });
        try {return await invoke<string>("patch_zhr",{path});}
        finally {unlisten();}
      });
      log(message);
      if (el.directProfile.value===id && el.directGameExe.value.trim()===path) setStatus("ZHR patch ready","ok");
    } else if (id === "openkeeper") {
      if (bridgeRunning || sessionTransitioning) { log("Stop the GNH session before changing the OpenKeeper launcher."); return; }
      const path = el.directGameExe.value.trim();
      await withBusyOverlay("Checking OpenKeeper launcher…", async () => {
        const selected = await invoke<string>("patch_openkeeper", {path});
        if (el.directProfile.value !== id || el.directGameExe.value.trim() !== path) return;
        const previous = config;
        el.directGameExe.value = selected;
        try {
          await saveConfig();
        } catch (error) {
          el.directGameExe.value = path;
          config = previous;
          throw error;
        }
        resetFirewallUi("OpenKeeper launcher changed.");
        refreshGameInfo();
        log(`OpenKeeper launcher saved: ${selected}. The original BAT is unchanged.`);
      });
    } else if (id === "gforce") {
      if (bridgeRunning || sessionTransitioning) { log("Stop GNH and close G-Force first."); return; }
      const path = el.directGameExe.value.trim();
      await withBusyOverlay("Checking G-Force and saving backup…", async () => {
        log(await invoke<string>("patch_gforce", {path}));
      });
    } else if (id === "midtown_madness2") {
      await invoke("open_external_url",{url:"https://github.com/Dummiesman/mm2hook"});
    }
  } catch (error) {
    log(`Patch: ${error}`);
    if (id==="cnc_generals_zero_hour_remastered") setStatus(String(error),"bad");
  }
});

// Opt-in only: normal Host, Join and game launch never modify Longbow files.
el.longbow2PatchBtn.addEventListener("click", () => {
  if (el.directProfile.value !== "longbow2") return;
  if (bridgeRunning || sessionTransitioning) { log("Stop the GNH session and close Longbow 2 before patching."); return; }
  const path = el.directGameExe.value.trim();
  void withBusyOverlay("Checking Longbow 2 patches and saving backups…", async () => {
    log(await invoke<string>("patch_longbow2", {path}));
  }).catch(error => log(`Longbow 2 patch failed: ${error}`));
});
