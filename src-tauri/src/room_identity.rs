//! PCem room titles come from the relay's room snapshot, never its hello echo.
//! Game names are display metadata; they do not select a transport or emulator.

#[derive(Debug, PartialEq, Eq)]
pub struct PcemRoomName {
    pub room_code: String,
    pub game_name: String,
}

pub fn pcem_room_name(
    expected_room: &str,
    expected_mode: &str,
    message_type: &str,
    room: Option<&str>,
    app_mode: Option<&str>,
    peers: Option<u64>,
    game_name: Option<&str>,
) -> Option<PcemRoomName> {
    if !expected_mode.trim().eq_ignore_ascii_case("pcem") || message_type != "room-info" {
        return None;
    }
    let expected_room = expected_room.trim().to_ascii_uppercase();
    if expected_room.len() != 6 || !expected_room.bytes().all(|c| c.is_ascii_alphanumeric()) {
        return None;
    }
    if room?.trim().to_ascii_uppercase() != expected_room || peers? < 2 {
        return None;
    }
    if app_mode.is_some_and(|mode| !mode.trim().eq_ignore_ascii_case("pcem")) {
        return None;
    }
    let game_name: String = game_name?.chars()
        .map(|c| if c.is_control() { ' ' } else { c })
        .collect();
    let game_name: String = game_name.trim().chars().take(80).collect();
    if game_name.is_empty() {
        return None;
    }
    Some(PcemRoomName { room_code: expected_room, game_name })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample(kind: &str, room: &str, mode: Option<&str>, peers: u64, name: &str) -> Option<PcemRoomName> {
        pcem_room_name("E6LNFD", "pcem", kind, Some(room), mode, Some(peers), Some(name))
    }

    #[test]
    fn host_room_snapshot_resolves_public_and_private_code() {
        assert_eq!(sample("room-info", " e6lnfd ", Some("pcem"), 2, "Longbow2"),
            Some(PcemRoomName { room_code: "E6LNFD".to_string(), game_name: "Longbow2".to_string() }));
        // Older compatible relays may omit appMode. Private rooms still send
        // their actual code to participants, rather than the public PRIVATE mask.
        assert!(sample("room-info", "E6LNFD", None, 2, "Longbow2").is_some());
        assert!(sample("room-info", "PRIVATE", Some("pcem"), 2, "Longbow2").is_none());
    }

    #[test]
    fn own_hello_echo_and_self_only_room_cannot_supply_a_title() {
        for kind in ["hello-ok", "welcome", "pong", "registered", "udp-room-info"] {
            assert!(sample(kind, "E6LNFD", Some("pcem"), 2, "MechWarrior 4").is_none());
        }
        for peers in [0, 1] {
            assert!(sample("room-info", "E6LNFD", Some("pcem"), peers, "MechWarrior 4").is_none());
        }
    }

    #[test]
    fn other_rooms_modes_and_missing_fields_are_rejected() {
        assert!(sample("room-info", "ABC234", Some("pcem"), 2, "Longbow2").is_none());
        for mode in ["direct_game", "p2p_signal", "dosbox", ""] {
            assert!(sample("room-info", "E6LNFD", Some(mode), 2, "Longbow2").is_none());
        }
        assert!(pcem_room_name("E6LNFD", "p2p_signal", "room-info", Some("E6LNFD"), None, Some(2), Some("Longbow2")).is_none());
        assert!(pcem_room_name("E6LNFD", "pcem", "room-info", None, None, Some(2), Some("Longbow2")).is_none());
        assert!(pcem_room_name("E6LNFD", "pcem", "room-info", Some("E6LNFD"), None, None, Some("Longbow2")).is_none());
        assert!(pcem_room_name("E6LNFD", "pcem", "room-info", Some("E6LNFD"), None, Some(2), None).is_none());
        assert!(pcem_room_name("BAD!", "pcem", "room-info", Some("BAD!"), None, Some(2), Some("Longbow2")).is_none());
    }

    #[test]
    fn titles_are_single_line_bounded_and_unicode_safe() {
        assert_eq!(sample("room-info", "E6LNFD", Some("PCEM"), 2, "  Longbow\n2\0  ").unwrap().game_name, "Longbow 2");
        assert!(sample("room-info", "E6LNFD", None, 2, " \t\n\0 ").is_none());
        let name = "🚁".repeat(90);
        assert_eq!(sample("room-info", "E6LNFD", None, 2, &name).unwrap().game_name.chars().count(), 80);
    }
}
