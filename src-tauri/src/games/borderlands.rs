//! Bridge only matching LAN searches. The game keeps its own discovery socket.
//! UDP 7777 and the BL3 handshake on 8675 use the normal opaque UDP path.
use super::GameId;
use std::{
    collections::HashMap,
    io,
    net::{Ipv4Addr, SocketAddr, UdpSocket},
    time::{Duration, Instant},
};

pub const GAME_PORT: u16 = 7777;
pub const DISCOVERY_PORT: u16 = 14001;
pub const COLLECTOR_PORT: u16 = 40140;
const MAX_PENDING: usize = 64;
const TTL: Duration = Duration::from_secs(10);
const MAX_PACKET: usize = 4000;
type Nonce = [u8; 8];

pub fn enabled(id: GameId) -> bool {
    matches!(
        id,
        GameId::Borderlands
            | GameId::BorderlandsPreSequel
            | GameId::Borderlands2
            | GameId::Borderlands3
    )
}

fn header(id: GameId, data: &[u8], reply: bool) -> Option<Nonce> {
    if !enabled(id) || data.len() > MAX_PACKET {
        return None;
    }
    let pos = if id == GameId::Borderlands3 {
        if data.get(..11)? != b"\x0b\x01\0\0\0\x05Spark" {
            return None;
        }
        15
    } else {
        if data.first() != Some(&7) || data.get(2..5)? != [0x4d, 0xd3, 0x7b] {
            return None;
        }
        6
    };
    if data.get(pos..pos + 2)? != (if reply { b"SR" } else { b"SQ" }) {
        return None;
    }
    if !reply && data.len() != pos + 10 {
        return None;
    }
    data.get(pos + 2..pos + 10)?.try_into().ok()
}

fn field_end(data: &[u8], offset: usize) -> Option<usize> {
    let len = u32::from_be_bytes(data.get(offset..offset + 4)?.try_into().ok()?) as usize;
    let end = (offset + 4).checked_add(len)?;
    (end <= data.len()).then_some(end)
}

// UE3 advertises a network-order address and port. Spark embeds a variable-width
// IPv4 string after its identity fields. Leave all identifiers and metadata intact.
fn answer(id: GameId, data: &[u8]) -> Option<(Nonce, Vec<u8>)> {
    let nonce = header(id, data, true)?;
    let result = if id == GameId::Borderlands3 {
        let first = field_end(data, 25)?;
        let second = field_end(data, first)?;
        let start = field_end(data, second + 8)? + 8;
        let end = field_end(data, start)?;
        let _addr = std::str::from_utf8(data.get(start + 4..end)?)
            .ok()?
            .parse::<Ipv4Addr>()
            .ok()?;
        // A complete session identifier follows the address.
        if field_end(data, end)? <= end + 4 {
            return None;
        }
        let local = b"127.0.0.1";
        let mut out = Vec::with_capacity(data.len() + local.len());
        out.extend_from_slice(&data[..start]);
        out.extend_from_slice(&(local.len() as u32).to_be_bytes());
        out.extend_from_slice(local);
        out.extend_from_slice(&data[end..]);
        if out.len() > MAX_PACKET {
            return None;
        }
        out
    } else {
        let tag: &[u8] = match id {
            GameId::BorderlandsPreSequel => b"BORDERLANDSTPS-",
            GameId::Borderlands => b"BORDERLANDS-",
            GameId::Borderlands2 => b"BORDERLANDS2-",
            _ => return None,
        };
        if data.get(20..24)? != (GAME_PORT as u32).to_be_bytes()
            || !data[24..].windows(tag.len()).any(|x| x == tag)
        {
            return None;
        }
        let mut out = data.to_vec();
        out[16..20].copy_from_slice(&Ipv4Addr::LOCALHOST.octets());
        out
    };
    Some((nonce, result))
}

pub struct Discovery {
    id: GameId,
    host: bool,
    socket: UdpSocket,
    game_addr: SocketAddr,
    pending: HashMap<Nonce, (u32, Instant)>,
}

impl Discovery {
    pub fn bind(id: GameId, host: bool) -> io::Result<Self> {
        Self::open(id, host, COLLECTOR_PORT, DISCOVERY_PORT)
    }
    fn open(id: GameId, host: bool, collector: u16, game_port: u16) -> io::Result<Self> {
        let socket = UdpSocket::bind((Ipv4Addr::LOCALHOST, collector))?;
        socket.set_nonblocking(true)?;
        Ok(Self {
            id,
            host,
            socket,
            game_addr: (Ipv4Addr::LOCALHOST, game_port).into(),
            pending: HashMap::new(),
        })
    }
    fn remember(&mut self, nonce: Nonce, channel: u32) -> bool {
        self.pending.retain(|_, (_, time)| time.elapsed() < TTL);
        if channel == 0
            || self
                .pending
                .get(&nonce)
                .is_some_and(|(ch, _)| *ch != channel)
            || (self.pending.len() >= MAX_PENDING && !self.pending.contains_key(&nonce))
        {
            return false;
        }
        self.pending.insert(nonce, (channel, Instant::now()));
        true
    }
    fn lookup(&self, nonce: Nonce) -> Option<u32> {
        let &(ch, time) = self.pending.get(&nonce)?;
        (time.elapsed() < TTL).then_some(ch)
    }
    pub fn poll(&mut self, local_channel: u32, mut send: impl FnMut(u32, &[u8])) {
        let mut buf = [0u8; MAX_PACKET + 1];
        for _ in 0..32 {
            let Ok((len, addr)) = self.socket.recv_from(&mut buf) else {
                break;
            };
            if addr != self.game_addr {
                continue;
            }
            let data = &buf[..len];
            if self.host {
                if let Some((nonce, out)) = answer(self.id, data) {
                    if let Some(channel) = self.lookup(nonce) {
                        send(channel, &out)
                    }
                }
            } else if let Some(nonce) = header(self.id, data, false) {
                if self.remember(nonce, local_channel) {
                    send(local_channel, data)
                }
            }
        }
    }
    pub fn receive(&mut self, channel: u32, local_channel: u32, data: &[u8]) -> bool {
        if self.host {
            let Some(nonce) = header(self.id, data, false) else {
                return false;
            };
            self.remember(nonce, channel)
                && self
                    .socket
                    .send_to(data, self.game_addr)
                    .is_ok_and(|n| n == data.len())
        } else {
            if channel != local_channel {
                return false;
            }
            let Some((nonce, out)) = answer(self.id, data) else {
                return false;
            };
            self.lookup(nonce) == Some(channel)
                && self
                    .socket
                    .send_to(&out, self.game_addr)
                    .is_ok_and(|n| n == out.len())
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn field(out: &mut Vec<u8>, s: &[u8]) {
        out.extend((s.len() as u32).to_be_bytes());
        out.extend(s)
    }
    fn game() -> UdpSocket {
        let s = UdpSocket::bind((Ipv4Addr::LOCALHOST, 0)).unwrap();
        s.set_read_timeout(Some(Duration::from_secs(1))).unwrap();
        s
    }
    fn next(lan: &mut Discovery, ch: u32) -> (u32, Vec<u8>) {
        let start = Instant::now();
        loop {
            let mut out = None;
            lan.poll(ch, |peer, data| out = Some((peer, data.to_vec())));
            if let Some(v) = out {
                return v;
            }
            assert!(start.elapsed() < Duration::from_secs(1));
            std::thread::sleep(Duration::from_millis(1));
        }
    }
    #[test]
    fn four_private_browser_round_trips() {
        for (id, tag) in [
            (GameId::Borderlands, "BORDERLANDS-"),
            (GameId::BorderlandsPreSequel, "BORDERLANDSTPS-"),
            (GameId::Borderlands2, "BORDERLANDS2-"),
            (GameId::Borderlands3, "Spark"),
        ] {
            let mut q = if id == GameId::Borderlands3 {
                b"\x0b\x01\0\0\0\x05SparkabcdSQ".to_vec()
            } else {
                b"\x07\x01\x4d\xd3\x7b\xfeSQ".to_vec()
            };
            q.extend(*b"abcdefgh");
            let mut r = q.clone();
            r[q.len() - 9] = b'R';
            let mut expected = r.clone();
            if id == GameId::Borderlands3 {
                for (bytes, ip) in [(&mut r, "192.0.2.123"), (&mut expected, "127.0.0.1")] {
                    field(bytes, b"first");
                    field(bytes, b"second");
                    bytes.extend([0; 8]);
                    field(bytes, b"third");
                    bytes.extend([0; 8]);
                    field(bytes, ip.as_bytes());
                    field(bytes, b"opaque-session");
                    bytes.extend([10, 22, 18]);
                }
            } else {
                r.extend([192, 0, 2, 123]);
                expected.extend([127, 0, 0, 1]);
                for bytes in [&mut r, &mut expected] {
                    bytes.extend(7777u32.to_be_bytes());
                    bytes.extend(tag.as_bytes());
                    bytes.extend([1, 2, 3]);
                }
            }
            for n in 0..r.len() {
                let _ = answer(id, &r[..n]);
            }
            assert!(answer(id, &q).is_none());
            assert!(answer(GameId::DiabloFirstPerson, &r).is_none());
            let (j, h) = (game(), game());
            let mut join = Discovery::open(id, false, 0, j.local_addr().unwrap().port()).unwrap();
            let mut host = Discovery::open(id, true, 0, h.local_addr().unwrap().port()).unwrap();
            assert!(!join.receive(11, 11, &r));
            j.send_to(&q, join.socket.local_addr().unwrap()).unwrap();
            let (ch, request) = next(&mut join, 11);
            assert_eq!(request, q);
            assert!(host.receive(ch, 22, &request));
            assert!(!host.receive(33, 22, &request));
            let mut buf = [0; 512];
            let n = h.recv(&mut buf).unwrap();
            assert_eq!(&buf[..n], &q);
            h.send_to(&r, host.socket.local_addr().unwrap()).unwrap();
            let (target, reply) = next(&mut host, 22);
            assert_eq!(target, 11);
            assert_eq!(reply, expected);
            assert!(!join.receive(target, 33, &reply));
            assert!(join.receive(target, 11, &reply));
            let n = j.recv(&mut buf).unwrap();
            assert_eq!(&buf[..n], &expected);
            join.pending.values_mut().next().unwrap().1 -= TTL;
            assert!(!join.receive(target, 11, &reply));
        }
    }
}
