//! IPXWrapper titles intentionally share one protocol implementation.

pub fn contains(profile: &str) -> bool {
    matches!(
        profile,
        
        "revolt" |
        "hidden_dangerous" |
        "dark_angael" |
        "kknd2_krossfire" |
        "warcraft2_bne" |
        "ignition" |
        "postal" |
        "aliens_vs_predator_1999" |
        "atomic_bomberman" |
        "carmageddon2" |
        "carmageddon_tdr2000" |
        "colin_mcrae_rally2" |
        "red_alert2" |
        "red_alert2_yuri" |
        "dark_colony" |
        "delta_force" |
        "delta_force2" |
        "diablo1" |
        "dune2000" |
        "dungeon_keeper" |
        "dungeon_keeper_deeper_dungeons" |
        "f1_97" |
        "gta2" |
        "moto_racer" |
        "moto_racer2" |
        "sega_touring_car" |
        "lords_of_magic_se" |
        "star_wars_episode_i_racer" |
        "worms_2_plus" |
        "fifa_98" |
        "daytona_usa_deluxe" |
        "hyperblade" |
        "star_trek_away_team" |
        "test_drive5" |
        "future_cop_lapd" |
        "get_medieval" |
        "laser_arena" |
        "machines_wired_for_war" |
        "motorhead" |
        "rival_realms" |
        "speed_demons" |
        "ultimate_race_pro" |
        "take_no_prisoners" |
        "jedi_knight" |
        "jedi_knight_mots" |
        "heroes3_ipx" |
        "stronghold_crusader_ipx" |
        "stronghold_crusader_extreme_ipx" |
        "settlers3_ipx" |
        "total_annihilation_ipx" |
        "dungeon_keeper2_ipx" |
        "hexen2_ipx" |
        "hexen2_portals_ipx" |
        "interstate76_ipx" |
        "mageslayer" |
        "monster_truck_madness" |
        "monster_truck_madness2" |
        "motocross_madness_ipx" |
        "motocross_madness2_ipx" |
        "midtown_madness_ipx" |
        "midtown_madness2_ipx" |
        "nfs2_ipx" |
        "nfs3_ipx" |
        "nfs_high_stakes_ipx" |
        "starcraft_ipx" |
        "toca2_ipx" |
        "twisted_metal2" |
        "sega_rally2_ipx" |
        "starcraft_brood_war_ipx"
    )
}
