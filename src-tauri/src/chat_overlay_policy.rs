//! Chat is opt-in and scoped to the requested classic game profiles.
pub const PROFILES: &[&str] = &[
    "atomic_bomberman", "age_of_empires2", "red_alert2", "red_alert2_yuri",
    "diablo1", "devilutionx", "diablo2", "diablo_first_person", "star_wars_gb",
    "star_wars_gb_clone_campaigns", "dune2000",
];

pub fn wire_room(profile: &str, code: &str) -> Result<String, String> {
    if !PROFILES.contains(&profile) { return Err("Chat Overlay is not enabled for this game profile.".into()); }
    let code = code.trim().to_ascii_uppercase();
    if code.len() != 6 || !code.bytes().all(|c| c.is_ascii_uppercase() || c.is_ascii_digit()) {
        return Err("Chat Overlay needs the active six-character GNH room code.".into());
    }
    // Match the standalone overlay and website chat: the visible code is the
    // actual chat room, without a private GNH namespace.
    Ok(code)
}

pub fn nickname(value: &str) -> String {
    let clean: String = value.chars().filter(|c| !c.is_control()).collect();
    // Match the server's 20 UTF-16-unit nickname limit without splitting Unicode.
    let mut result = String::new();
    let mut units = 0;
    for c in clean.trim().chars() {
        if units + c.len_utf16() > 20 { break; }
        units += c.len_utf16(); result.push(c);
    }
    if result.is_empty() { "Player".into() } else { result }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn requested_profiles_use_the_plain_code_for_standalone_compatibility() {
        for profile in PROFILES {
            let room = wire_room(profile, " abc123 ").unwrap();
            assert_eq!(room, "ABC123");
        }
        for p in ["atomic_bomberman_fan_remake", "black_and_white_ultimate", "custom", ""] {
            assert!(wire_room(p, "ABC123").is_err());
        }
        for code in ["", "ABCDE", "ABCDEFG", "ABC|12", "ABC\n12", "../123", "ŠBC123"] {
            assert!(wire_room("diablo1", code).is_err());
        }
    }
    #[test]
    fn names_are_bounded_and_unicode_is_preserved() {
        assert_eq!(nickname("  Jure\n  "), "Jure");
        assert_eq!(nickname("\0\n"), "Player");
        assert_eq!(nickname(&"🎮".repeat(15)), "🎮".repeat(10));
        assert_eq!(nickname(&"x".repeat(25)), "x".repeat(20));
    }
}
