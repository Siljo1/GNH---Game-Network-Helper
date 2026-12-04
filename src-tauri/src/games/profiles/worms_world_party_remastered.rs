use crate::games::{GameId, GamePolicy, GameSpec};
use std::collections::HashMap;
use std::net::{Ipv4Addr, UdpSocket};
use std::time::{Duration, Instant};

pub const PROFILE: &str = "worms_world_party_remastered";
pub const GAME_PORT: u16 = 17011;
pub const DISCOVERY_PORT: u16 = 17012;
pub const CAPTURE_PORT: u16 = 40172;
pub const VIRTUAL_HOST: Ipv4Addr = Ipv4Addr::new(127, 0, 0, 2);
pub const SPEC: GameSpec = GameSpec {
    id: GameId::WormsWorldPartyRemastered,
    profile: PROFILE,
    policy: GamePolicy::GENERIC,
};

const SUBSCRIBE: &[u8] = b"GNH-WWP-LAN-1";
const SUBSCRIBE_INTERVAL: Duration = Duration::from_secs(2);
const CHANNEL_TTL: Duration = Duration::from_secs(12);
const ADVERTISEMENT_TTL: Duration = Duration::from_secs(35);

pub fn is_advertisement(payload: &[u8]) -> bool {
    // Match the native game-list record seen on UDP 17012. Presence and
    // chat datagrams use this port too, but do not advertise a game.
    payload.len() == 188
        && payload[4..6] == 2000_u16.to_le_bytes()
        && payload[120..122] == GAME_PORT.to_le_bytes()
}

pub struct Discovery {
    socket: UdpSocket,
    host: bool,
    latest: Option<(Instant, Vec<u8>)>,
    subscribers: HashMap<u32, Instant>,
    last_subscribe: Option<Instant>,
}

impl Discovery {
    pub fn bind(host: bool) -> std::io::Result<Self> {
        let address = if host { (Ipv4Addr::LOCALHOST, CAPTURE_PORT) } else { (VIRTUAL_HOST, DISCOVERY_PORT) };
        let socket = UdpSocket::bind(address)?;
        socket.set_nonblocking(true)?;
        Ok(Self {
            socket, host, latest: None, subscribers: HashMap::new(), last_subscribe: None,
        })
    }

    pub fn tick(&mut self, channel: u32, mut send: impl FnMut(bool, u32, &[u8])) {
        let now = Instant::now();
        if !self.host {
            // The JOIN LAN browser sends native broadcasts while it waits.
            // Consume the locally redirected traffic on the virtual endpoint.
            let mut packet = [0_u8; 2048];
            for _ in 0..16 {
                if self.socket.recv_from(&mut packet).is_err() { break; }
            }
            if self.last_subscribe.is_none_or(|previous| now.duration_since(previous) >= SUBSCRIBE_INTERVAL) {
                send(false, channel, SUBSCRIBE);
                self.last_subscribe = Some(now);
            }
            return;
        }
        self.subscribers.retain(|_, seen| now.duration_since(*seen) < CHANNEL_TTL);
        let mut packet = [0_u8; 2048];
        for _ in 0..16 {
            let Ok((size, source)) = self.socket.recv_from(&mut packet) else { break };
            if !source.ip().is_loopback() || source.port() != DISCOVERY_PORT || !is_advertisement(&packet[..size]) {
                continue;
            }
            let advertisement = &packet[..size];
            self.latest = Some((now, advertisement.to_vec()));
            for &peer in self.subscribers.keys() {
                send(true, peer, advertisement);
            }
        }
    }

    pub fn receive(
        &mut self, from_host: bool, channel: u32, local_channel: u32, payload: &[u8],
        mut reply: impl FnMut(&[u8]),
    ) -> bool {
        if self.host && !from_host && payload == SUBSCRIBE {
            let now = Instant::now();
            self.subscribers.retain(|_, seen| now.duration_since(*seen) < CHANNEL_TTL);
            if self.subscribers.len() < 32 || self.subscribers.contains_key(&channel) {
                self.subscribers.insert(channel, now);
                if let Some((seen, latest)) = &self.latest {
                    if now.duration_since(*seen) < ADVERTISEMENT_TTL { reply(latest); }
                }
            }
        } else if !self.host && from_host && channel == local_channel && is_advertisement(payload) {
            return self.socket.send_to(payload, (Ipv4Addr::LOCALHOST, DISCOVERY_PORT)).is_ok();
        }
        false
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn discovery_advertises_the_host_on_the_join_loopback_alias() {
        let mut host = Discovery::bind(true).unwrap();
        let mut join = Discovery::bind(false).unwrap();
        let local_worms = UdpSocket::bind((Ipv4Addr::LOCALHOST, DISCOVERY_PORT)).unwrap();
        local_worms.set_read_timeout(Some(Duration::from_secs(1))).unwrap();
        let peer_id = 57;
        let mut reply = Vec::<u8>::new();
        join.tick(peer_id, |from_host, channel, payload| {
            assert!(!from_host);
            assert_eq!(channel, peer_id);
            assert!(!host.receive(from_host, channel, 0, payload, |bytes| reply.extend_from_slice(bytes)));
        });
        assert!(reply.is_empty());

        let mut advertisement = [0_u8; 188];
        advertisement[4..6].copy_from_slice(&2000_u16.to_le_bytes());
        advertisement[120..122].copy_from_slice(&GAME_PORT.to_le_bytes());
        local_worms.send_to(b"presence", (Ipv4Addr::LOCALHOST, CAPTURE_PORT)).unwrap();
        local_worms.send_to(&advertisement, (Ipv4Addr::LOCALHOST, CAPTURE_PORT)).unwrap();
        host.tick(0, |from_host, channel, payload| {
            assert!(from_host);
            assert_eq!(channel, peer_id);
            assert_eq!(payload, advertisement);
            assert!(!join.receive(from_host, channel + 1, peer_id, payload, |_| unreachable!()));
            assert!(join.receive(from_host, channel, peer_id, payload, |_| unreachable!()));
        });
        let mut received = [0_u8; 256];
        let (len, source) = local_worms.recv_from(&mut received).unwrap();
        assert_eq!(source, (VIRTUAL_HOST, DISCOVERY_PORT).into());
        assert_eq!(&received[..len], advertisement);
    }
}
