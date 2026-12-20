//! Cruis'n USA HD. Paired LAN captures show a TCP stream to host port 47630.
use crate::games::{GameId, GamePolicy, GameSpec};

pub const PROFILE: &str = "cruisinusa";
pub const LOCAL_BASE_PORT: u16 = 47630;
pub const PORTS: &[u16] = &[LOCAL_BASE_PORT];
pub const SPEC: GameSpec = GameSpec {
    id: GameId::CruisnUsa,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};

// Match the HD mod's two network launchers. Scope settings to this child.
pub fn head_to_head(command: &mut std::process::Command, host: bool, args: &[String]) {
    command.env("CRUISN_H2H", if host { "host" } else { "join:127.0.0.1" });
    command.env_remove("CRUISN_H2H_LOCAL");
    let has = |flag: &str| args.iter().any(|arg| arg.eq_ignore_ascii_case(flag));
    if !has("-windowed") && !has("-fullscreen") {
        command.arg("-fullscreen");
    }
    if !has("-CruisnInProcess") {
        command.arg("-CruisnInProcess");
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn head_to_head_launch() {
        for (host, value) in [(true, "host"), (false, "join:127.0.0.1")] {
            for flags in [vec![], vec!["-windowed", "-CruisnInProcess"]] {
                let mut cmd = std::process::Command::new("Cruisn_USA_HD.exe");
                cmd.args(&flags);
                head_to_head(&mut cmd, host, &flags.iter().map(|s| s.to_string()).collect::<Vec<_>>());
                assert!(cmd.get_envs().any(|(key, val)| key == "CRUISN_H2H" && val == Some(value.as_ref())));
                assert_eq!(cmd.get_args().collect::<Vec<_>>(), if flags.is_empty() { vec!["-fullscreen", "-CruisnInProcess"] } else { flags });
            }
        }
    }
}
