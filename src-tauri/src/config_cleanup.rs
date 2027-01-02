//! Remove the accidental Custom preset once; keep later deliberate selections.
use std::collections::HashMap;

// Clean saved selections/settings for removed profiles. Game and emulator
// configuration files are never changed by this migration.
pub fn retired_profile(key: &str) -> bool {
    matches!(key.split(':').next().unwrap_or("").trim().to_ascii_lowercase().as_str(),
        "toca2" | "atomic_bomberman_remake_2" | "emulator_xemu" | "emulator_xenia" | "alpha_centauri" | "alpha_centauri_alien_crossfire" | "turok2")
}

pub fn remove_retired_profile_settings<T>(settings: &mut HashMap<String, T>) {
    settings.retain(|key, _| !retired_profile(key));
}

pub fn migrate_custom_path(paths: &mut HashMap<String, String>, completed: &mut bool) {
    if *completed { return; }
    *completed = true;
    let accidental = r"D:\Games\Sid Meier's Alpha Centauri Planetary Pack\terranx_PRACX.exe";
    if paths.get("custom").is_some_and(|value| value.trim().replace('/', "\\").eq_ignore_ascii_case(accidental)) {
        paths.insert("custom".into(), String::new());
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn retired_paths_and_role_arguments_are_removed_without_touching_other_games() {
        let mut paths: HashMap<String, String> = HashMap::from([
            ("emulator_xemu".into(), "xemu.exe".into()),
            ("emulator_xenia:join".into(), "old args".into()),
            ("alpha_centauri".into(), "terran.exe".into()),
            ("alpha_centauri_alien_crossfire:host".into(), "old args".into()),
            ("turok2".into(), "Turok2MP.exe".into()),
            ("atomic_bomberman_remake_2:join".into(), "retired args".into()),
            ("turok2_remastered".into(), "Turok2.exe".into()),
            ("emulator_mesen_s".into(), "Mesen-S.exe".into()),
            ("custom".into(), "my game.exe".into()),
        ]);
        remove_retired_profile_settings(&mut paths);
        assert_eq!(paths.len(), 3);
        assert_eq!(paths["emulator_mesen_s"], "Mesen-S.exe");
        assert_eq!(paths["turok2_remastered"], "Turok2.exe");
        assert_eq!(paths["custom"], "my game.exe");
        remove_retired_profile_settings(&mut paths);
        assert_eq!(paths.len(), 3);
    }
    #[test] fn retired_flags_are_removed_but_unrelated_names_are_preserved() {
        let mut flags = HashMap::from([
            ("EMULATOR_XENIA".into(), true),
            ("ALPHA_CENTAURI_ALIEN_CROSSFIRE".into(), true),
            ("emulator_project64".into(), true),
            ("emulator_xenia_custom".into(), false),
        ]);
        remove_retired_profile_settings(&mut flags);
        assert_eq!(flags.len(), 2);
        assert!(flags["emulator_project64"]);
        assert!(!retired_profile("emulator_xenia_custom"));
    }
    #[test] fn accidental_path_is_cleared_once_without_touching_the_actual_game() {
        let path = r"D:\Games\Sid Meier's Alpha Centauri Planetary Pack\terranx_PRACX.exe";
        let mut paths = HashMap::from([("custom".into(), path.into()), ("other_profile".into(),path.into())]);
        let mut done = false;
        migrate_custom_path(&mut paths, &mut done);
        assert_eq!(paths["custom"], ""); assert_eq!(paths["other_profile"], path); assert!(done);
        paths.insert("custom".into(), path.into());
        migrate_custom_path(&mut paths, &mut done);
        assert_eq!(paths["custom"], path, "A later deliberate selection must survive");
    }
    #[test] fn other_custom_paths_and_explicit_empty_values_are_preserved() {
        for path in [r"E:\Games\mygame.exe", ""] {
            let mut paths = HashMap::from([("custom".into(), path.into())]);
            migrate_custom_path(&mut paths, &mut false);
            assert_eq!(paths["custom"], path);
        }
    }
}
