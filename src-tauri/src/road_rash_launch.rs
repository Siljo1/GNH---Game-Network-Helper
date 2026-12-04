//! Identify the two Road Rash profiles that use the H231 route and supervisor.

pub fn is_route(label: &str, game_port: u16) -> bool {
    game_port == 6995
        && matches!(label.trim(), "Road Rash" | "Road Rash 30th Anniversary Edition")
}

pub fn uses_connected_udp(module_name: &str, game_port: u16) -> bool {
    game_port == 6995
        && (module_name.eq_ignore_ascii_case("ROADRASH.EXE")
            || module_name.eq_ignore_ascii_case("RoadRash95.exe"))
}
