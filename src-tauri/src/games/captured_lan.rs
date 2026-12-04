//! Native game ports observed in the paired 2026-11-10 captures.
//! Only the six new profiles use these IPv4 loopback routes.
use super::GameId;
use std::net::{Ipv4Addr, SocketAddrV4};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Route {
    pub game_port: u16,
    pub obsolete_port: u16,
    pub kex: bool,
}

impl Route {
    pub fn join_address(self) -> SocketAddrV4 {
        SocketAddrV4::new(Ipv4Addr::LOCALHOST, self.game_port)
    }

    pub fn migrate_old_ports(self, old: &str) -> String {
        let old = old.trim();
        if old.is_empty() || old == self.obsolete_port.to_string() {
            self.game_port.to_string()
        } else {
            old.to_string()
        }
    }
}

pub fn resolve(id: GameId) -> Option<Route> {
    match id {
        GameId::RiseOfTheTriadLudicrous | GameId::Turok2Remastered
        | GameId::BloodRefreshedSupply | GameId::OutlawsRemastered =>
            Some(Route { game_port: 5069, obsolete_port: 5029, kex: true }),
        GameId::SinGold => Some(Route { game_port: 27015, obsolete_port: 22450, kex: false }),
        GameId::SinReloaded => Some(Route { game_port: 28010, obsolete_port: 5029, kex: false }),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn observed_server_ports_are_joined_on_ipv4_loopback() {
        for (id, port) in [
            (GameId::RiseOfTheTriadLudicrous, 5069),
            (GameId::Turok2Remastered, 5069),
            (GameId::BloodRefreshedSupply, 5069),
            (GameId::OutlawsRemastered, 5069),
            (GameId::SinGold, 27015), (GameId::SinReloaded, 28010),
        ] {
            let route = resolve(id).unwrap();
            assert_eq!(route.game_port, port);
            assert_eq!(route.join_address(), SocketAddrV4::new(Ipv4Addr::LOCALHOST, port));
            assert_eq!(route.migrate_old_ports(&route.obsolete_port.to_string()), port.to_string());
            assert_eq!(route.migrate_old_ports("54321"), "54321");
        }
    }

    #[test]
    fn unrelated_games_and_retired_retail_turok_do_not_gain_this_route() {
        for id in [GameId::Quake3, GameId::RoadRash, GameId::RoadRash30thAnniversary,
            GameId::EmulatorDolphin, GameId::Unknown] {
            assert!(resolve(id).is_none());
        }
        assert!(resolve(super::super::resolve("turok2").id).is_none());
    }
}
