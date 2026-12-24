//! Private two-player HOTD2RE 2.3 lobby. Both endpoints are loopback-only.
//! Never forward advertised IPs, relay credentials or client-selected targets.
use std::{
    hash::{BuildHasher, RandomState},
    io,
    net::{Ipv4Addr, SocketAddr, UdpSocket},
    time::{Duration, Instant},
};
const LB: &[u8] = b"H2LB\x01";
const FRAME: &[u8] = b"GNH149HD";
const LOCAL: Ipv4Addr = Ipv4Addr::LOCALHOST;
fn id() -> u32 {
    (RandomState::new().hash_one(1u8) as u32).max(1)
}
fn number(b: &[u8]) -> u32 {
    u32::from_le_bytes(b[..4].try_into().unwrap())
}
fn reply(kind: u8) -> Vec<u8> {
    let mut b = LB.to_vec();
    b.push(kind);
    b
}
fn packet(kind: u8, attempt: u32, value: u32) -> Vec<u8> {
    let mut b = FRAME.to_vec();
    b.push(kind);
    b.extend(attempt.to_le_bytes());
    b.extend(value.to_le_bytes());
    b
}
fn game(b: &[u8]) -> bool {
    (6..=65507).contains(&b.len()) && b.starts_with(b"H2NP")
}
// Keep fragments small enough to allow for tunnel headers.
const BLOCK: usize = 960;
const TTL: Duration = Duration::from_secs(3);
struct Assembly {
    seq: u32,
    at: Instant,
    data: Vec<u8>,
    seen: u128,
}
#[derive(Default)]
struct Stats {
    large_tx: u64,
    large_rx: u64,
    max: usize,
    source: u64,
    invalid: u64,
    io: u64,
    expired: u64,
    welcome_tx: u64,
    welcome_rx: u64,
}
pub struct Lobby {
    buf: Vec<u8>,
    seq: u32,
    partial: Vec<Assembly>,
    stats: Stats,
    last_peer: Option<Instant>,
    host: bool,
    lobby: UdpSocket,
    proxy: UdpSocket,
    client: Option<SocketAddr>,
    room: u32,
    code: u32,
    build: u32,
    attempt: u32,
    peer: Option<u32>,
    pending: Option<(Instant, Instant)>,
    answer: Option<(u32, Vec<u8>)>,
    events: Vec<&'static str>,
    pub dropped: u64,
    pub tx: u64,
    pub rx: u64,
}
impl Lobby {
    pub fn open(host: bool) -> io::Result<Self> {
        Self::bind(host, 27020)
    }
    fn bind(host: bool, port: u16) -> io::Result<Self> {
        let lobby = UdpSocket::bind((LOCAL, port))?;
        let proxy = UdpSocket::bind((LOCAL, 0))?;
        lobby.set_nonblocking(true)?;
        proxy.set_nonblocking(true)?;
        Ok(Self {
            buf: vec![0; 65536],
            seq: id(),
            partial: vec![],
            stats: Stats::default(),
            last_peer: None,
            host,
            lobby,
            proxy,
            client: None,
            room: 0,
            code: 0,
            build: 0,
            attempt: 0,
            peer: None,
            pending: None,
            answer: None,
            events: vec![],
            dropped: 0,
            tx: 0,
            rx: 0,
        })
    }
    pub fn detail(&self) -> String {
        let x = &self.stats;
        format!("large TX/RX={}/{} welcome TX/RX={}/{} max-local={}B source={} invalid={} io={} expired={}",x.large_tx,x.large_rx,x.welcome_tx,x.welcome_rx,x.max,x.source,x.invalid,x.io,x.expired)
    }
    fn deliver(&mut self, data: &[u8]) -> Option<usize> {
        if !game(data) {
            self.stats.invalid += 1;
            self.dropped += 1;
            return None;
        }
        if self.proxy.send_to(data, self.client?).is_ok() {
            self.last_peer = Some(Instant::now());
            self.rx += 1;
            if data.len() > BLOCK {
                self.stats.large_rx += 1
            }
            if data[4] == 2 {
                self.stats.welcome_rx += 1
            }
            return Some(data.len());
        }
        self.stats.io += 1;
        self.dropped += 1;
        None
    }
    fn expire(&mut self, now: Instant) {
        let n = self.partial.len();
        self.partial
            .retain(|a| now.saturating_duration_since(a.at) < TTL);
        let lost = (n - self.partial.len()) as u64;
        self.stats.expired += lost;
        self.dropped += lost;
    }
    fn fragment(&mut self, b: &[u8]) -> Option<usize> {
        if b.len() < 8 {
            return None;
        }
        let seq = number(b);
        let total = u16::from_le_bytes([b[4], b[5]]) as usize;
        let part = b[6] as usize;
        let off = part * BLOCK;
        if !(BLOCK + 1..=65507).contains(&total)
            || off >= total
            || b.len() - 7 != (total - off).min(BLOCK)
        {
            return None;
        }
        let pos = if let Some(i) = self.partial.iter().position(|a| a.seq == seq) {
            i
        } else {
            if self.partial.len() >= 8 {
                self.dropped += 1;
                self.stats.invalid += 1;
                return None;
            }
            self.partial.push(Assembly {
                seq,
                at: Instant::now(),
                data: vec![0; total],
                seen: 0,
            });
            self.partial.len() - 1
        };
        let a = &mut self.partial[pos];
        if total != a.data.len() || a.seen & (1u128 << part) != 0 {
            return None;
        }
        a.data[off..off + b.len() - 7].copy_from_slice(&b[7..]);
        a.seen |= 1u128 << part;
        if a.seen.count_ones() as usize == total.div_ceil(BLOCK) {
            let done = self.partial.swap_remove(pos);
            return self.deliver(&done.data);
        }
        None
    }
    fn note(&mut self, s: &'static str) {
        if self.events.len() < 8 && !self.events.contains(&s) {
            self.events.push(s)
        }
    }
    pub fn events(&mut self) -> Vec<&'static str> {
        std::mem::take(&mut self.events)
    }
    fn send_local(&mut self, src: SocketAddr, mut b: Vec<u8>) {
        b.resize(b.len().max(18), 0);
        if self.lobby.send_to(&b, src).is_err() {
            self.stats.io += 1;
            self.dropped += 1
        }
    }
    fn notify(&mut self, result: u8) {
        let Some(src) = self.client else { return };
        let mut b = reply(if self.host { 104 } else { 103 });
        if !self.host {
            b.extend(self.room.to_le_bytes());
            b.push(result)
        }
        // Direct-only lobby response. Omit optional public relay and rejoin fields.
        if result == 0 {
            let Ok(addr) = self.proxy.local_addr() else {
                return;
            };
            b.extend(LOCAL.octets());
            b.extend(addr.port().to_le_bytes());
            b.extend([0u8; 6]);
        } else {
            b.resize(23, 0)
        }
        self.send_local(src, b);
    }
    fn control(&mut self, src: SocketAddr, b: &[u8], now: Instant) {
        if src.ip() != LOCAL || src.port() < 1024 || b.len() < 6 || !b.starts_with(LB) {
            return;
        }
        match b[5] {
            1 if self.host && b.len() >= 11 => {
                let build = number(&b[6..]);
                if self.client != Some(src)
                    || self.build != build
                    || self.room == 0
                    || self.peer.is_some()
                {
                    self.client = Some(src);
                    self.build = build;
                    self.room = 1 + id() % 60000;
                    self.code = 10000 + id() % 90000;
                    self.peer = None;
                    self.partial.clear();
                    self.last_peer = None;
                    self.attempt = 0;
                    self.answer = None;
                    self.note("HOTD2 PRIVATE ROOM CREATED. Share the five-digit code displayed by the game.");
                }
                let mut r = reply(101);
                r.extend(self.room.to_le_bytes());
                r.extend(self.code.to_le_bytes());
                self.send_local(src, r);
            }
            2 if self.host
                && self.client == Some(src)
                && b.len() >= 14
                && number(&b[6..]) == self.room
                && number(&b[10..]) == self.code =>
            {
                self.send_local(src, reply(105))
            }
            3 => self.send_local(src, reply(102)),
            4 if !self.host && b.len() >= 18 => {
                let code = number(&b[10..]);
                let build = number(&b[14..]);
                if self.pending.is_none()
                    || self.code != code
                    || self.client != Some(src)
                    || self.build != build
                {
                    self.client = Some(src);
                    self.peer = None;
                    self.partial.clear();
                    self.last_peer = None;
                    self.room = 0;
                    self.code = code;
                    self.build = build;
                    self.attempt = id();
                    self.pending = Some((now, now));
                    self.note("HOTD2 PRIVATE JOIN requested. Waiting for the GNH host.");
                }
            }
            5 if self.host
                && self.client == Some(src)
                && self.peer.is_none()
                && b.len() >= 14
                && number(&b[6..]) == self.room
                && number(&b[10..]) == self.code =>
            {
                self.client = None;
                self.room = 0;
            }
            _ => {}
        }
    }
    pub fn poll(
        &mut self,
        own: u32,
        mut send: impl FnMut(u32, &[u8]) -> bool,
        mut tx: impl FnMut(usize),
    ) {
        let now = Instant::now();
        self.expire(now);
        let mut buf = [0u8; 4096];
        for _ in 0..32 {
            let Ok((n, src)) = self.lobby.recv_from(&mut buf) else {
                break;
            };
            self.control(src, &buf[..n], now)
        }
        if let Some((start, next)) = self.pending {
            if now.duration_since(start) >= Duration::from_secs(6) {
                self.pending = None;
                self.notify(1);
                self.note("HOTD2 JOIN timeout. Check that the host opened a private room on the same GNH version.");
            } else if now >= next {
                let mut b = packet(1, self.attempt, self.code);
                b.extend(self.build.to_le_bytes());
                if !send(own, &b) {
                    self.stats.io += 1;
                    self.dropped += 1
                }
                self.pending = Some((start, now + Duration::from_millis(250)));
            }
        }
        if let Some((ch, b)) = self.answer.take() {
            if !send(ch, &b) {
                self.stats.io += 1;
                self.dropped += 1
            }
        }
        for _ in 0..128 {
            let (n, src) = match self.proxy.recv_from(&mut self.buf) {
                Ok(pair) => pair,
                Err(e) if e.kind() == io::ErrorKind::WouldBlock => break,
                Err(_) => {
                    self.stats.io += 1;
                    self.dropped += 1;
                    break;
                }
            };
            let Some(ch) = self.peer else { continue };
            if Some(src) != self.client {
                self.stats.source += 1;
                self.dropped += 1;
                continue;
            }
            self.stats.max = self.stats.max.max(n);
            let d = &self.buf[..n];
            if !game(d) {
                self.stats.invalid += 1;
                self.dropped += 1;
                continue;
            }
            let sent = if n <= BLOCK {
                let mut b = packet(3, self.attempt, self.room);
                b.extend(d);
                send(ch, &b)
            } else {
                self.seq = self.seq.wrapping_add(1);
                d.chunks(BLOCK).enumerate().all(|(i, chunk)| {
                    let mut b = packet(4, self.attempt, self.room);
                    b.extend(self.seq.to_le_bytes());
                    b.extend((n as u16).to_le_bytes());
                    b.push(i as u8);
                    b.extend(chunk);
                    send(ch, &b)
                })
            };
            if sent {
                self.tx += 1;
                tx(n);
                if n > BLOCK {
                    self.stats.large_tx += 1
                }
                if d[4] == 2 {
                    self.stats.welcome_tx += 1
                }
            } else {
                self.stats.io += 1;
                self.dropped += 1
            }
        }
    }
    pub fn receive(&mut self, ch: u32, own: u32, b: &[u8]) -> Option<usize> {
        if b.len() < 17 || !b.starts_with(FRAME) || (!self.host && ch != own) {
            return None;
        }
        let attempt = number(&b[9..]);
        let value = number(&b[13..]);
        if attempt == 0 {
            return None;
        }
        match b[8] {
            1 if self.host && b.len() == 21 => {
                let status = if self.client.is_none() || self.code != value {
                    1
                } else if self.build != number(&b[17..]) {
                    4
                } else if self.peer.is_some()
                    && (self.peer != Some(ch) || attempt != self.attempt)
                    && self
                        .last_peer
                        .is_some_and(|t| t.elapsed() < Duration::from_secs(8))
                {
                    2
                } else {
                    0
                };
                if status == 0 {
                    if self.peer != Some(ch) || self.attempt != attempt {
                        self.partial.clear();
                        self.last_peer = Some(Instant::now());
                        self.note("HOTD2 PRIVATE MATCH. Waiting for H2NP game packets.");
                    }
                    self.peer = Some(ch);
                    self.attempt = attempt;
                    self.notify(0);
                }
                let mut a = packet(2, attempt, if status == 0 { self.room } else { 0 });
                a.push(status);
                self.answer = Some((ch, a));
            }
            2 if !self.host
                && b.len() == 18
                && attempt == self.attempt
                && self.pending.is_some() =>
            {
                self.pending = None;
                self.room = value;
                if b[17] == 0 && value != 0 {
                    self.peer = Some(ch);
                    self.note("HOTD2 PRIVATE MATCH. Waiting for H2NP game packets.");
                } else {
                    self.note(match b[17] {
                        2 => "HOTD2 JOIN busy. Wait 8 seconds after a failed attempt and retry.",
                        4 => "HOTD2 JOIN refused. Game builds differ.",
                        _ => "HOTD2 JOIN refused. Verify the current private code and room.",
                    });
                }
                self.notify(b[17]);
            }
            3 | 4 if self.peer == Some(ch) && attempt == self.attempt && value == self.room => {
                if b[8] == 4 {
                    return self.fragment(&b[17..]);
                }
                if b.len() <= 17 + BLOCK {
                    return self.deliver(&b[17..]);
                }
            }
            _ => {}
        }
        None
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    fn socket() -> UdpSocket {
        let s = UdpSocket::bind((LOCAL, 0)).unwrap();
        s.set_read_timeout(Some(Duration::from_secs(1))).unwrap();
        s
    }
    fn read(s: &UdpSocket) -> Vec<u8> {
        let mut b = [0; 512];
        let n = s.recv(&mut b).unwrap();
        b[..n].to_vec()
    }
    fn pump(a: &mut Lobby, b: &mut Lobby) {
        let mut incoming = vec![];
        a.poll(
            if a.host { 56 } else { 17 },
            |ch, data| {
                incoming.push((ch, data.to_vec()));
                true
            },
            |_| {},
        );
        for (ch, p) in incoming {
            b.receive(ch, if b.host { 56 } else { 17 }, &p);
        }
    }
    fn endpoint(b: &[u8]) -> SocketAddr {
        let i = if b[5] == 103 { 11 } else { 6 };
        assert_eq!(&b[i..i + 4], &[127, 0, 0, 1]);
        assert_eq!(&b[i + 6..], &[0; 6]);
        SocketAddr::from((LOCAL, u16::from_le_bytes([b[i + 4], b[i + 5]])))
    }
    #[test]
    fn private_match() {
        let mut a = Lobby::bind(true, 0).unwrap();
        let mut b = Lobby::bind(false, 0).unwrap();
        let p1 = socket();
        let p2 = socket();
        let request = b"H2LB\x01\x01\x11\x22\x33\x44\x5e\xc0\xa8\x01\x02\x87\x69\x00";
        p1.send_to(request, a.lobby.local_addr().unwrap()).unwrap();
        pump(&mut a, &mut b);
        let room = read(&p1);
        assert_eq!(room[5], 101);
        assert_eq!(number(&room[10..]), a.code);
        let mut join = b"H2LB\x01\x04\0\0\0\0".to_vec();
        join.extend(a.code.to_le_bytes());
        join.extend(&request[6..]);
        p2.send_to(&join, b.lobby.local_addr().unwrap()).unwrap();
        pump(&mut b, &mut a);
        pump(&mut a, &mut b);
        let host = read(&p1);
        let guest = read(&p2);
        assert_eq!(host[5], 104);
        assert_eq!(guest[5], 103);
        assert_eq!(guest[10], 0);
        let data = b"H2NP\x02\x03game";
        p2.send_to(data, endpoint(&guest)).unwrap();
        pump(&mut b, &mut a);
        assert_eq!(read(&p1), data);
        p1.send_to(data, endpoint(&host)).unwrap();
        pump(&mut a, &mut b);
        assert_eq!(read(&p2), data);
        assert_eq!((a.tx, b.tx, a.rx, b.rx), (1, 1, 1, 1));
        let mut fake = packet(3, a.attempt, a.room);
        fake.extend(data);
        assert_eq!(a.receive(987, 56, &fake), None);
        fake[9] ^= 1;
        assert_eq!(a.receive(17, 56, &fake), None);
    }
    #[test]
    fn reject_invalid() {
        let mut a = Lobby::bind(true, 0).unwrap();
        let game = socket();
        a.control(
            game.local_addr().unwrap(),
            b"H2LB\x01\x01\x01\0\0\0\x01\0\0\0\0\0\0\0",
            Instant::now(),
        );
        let _ = read(&game);
        for (code, build) in [(a.code + 1, 1u32), (a.code, 2)] {
            let mut b = packet(1, 1, code);
            b.extend(build.to_le_bytes());
            a.receive(8, 9, &b);
            assert_ne!(a.answer.take().unwrap().1[17], 0);
            assert!(a.peer.is_none());
        }
        for n in 0..21 {
            a.receive(1, 2, &[0; 21][..n]);
        }
    }
}
#[cfg(test)]
mod large_tests {
    use super::*;
    #[test]
    fn welcome_and_fragment_limits() {
        let mut a = Lobby::bind(true, 0).unwrap();
        let mut b = Lobby::bind(false, 0).unwrap();
        let g1 = UdpSocket::bind((LOCAL, 0)).unwrap();
        let g2 = UdpSocket::bind((LOCAL, 0)).unwrap();
        g2.set_read_timeout(Some(Duration::from_secs(1))).unwrap();
        a.client = Some(g1.local_addr().unwrap());
        b.client = Some(g2.local_addr().unwrap());
        for x in [&mut a, &mut b] {
            x.room = 99;
            x.attempt = 77;
            x.peer = Some(5)
        }
        for n in [960usize, 961, 3982, 3996, 4096, 4097, 60064, 65507] {
            let mut d: Vec<u8> = (0..n).map(|i| (i % 251) as u8).collect();
            d[..6].copy_from_slice(b"H2NP\x02\x03");
            g1.send_to(&d, a.proxy.local_addr().unwrap()).unwrap();
            let mut frames = vec![];
            a.poll(
                1,
                |_, p| {
                    assert!(p.len() <= 984);
                    frames.push(p.to_vec());
                    true
                },
                |size| assert_eq!(size, n),
            );
            assert_eq!(frames.len(), n.div_ceil(BLOCK));
            if frames.len() > 1 {
                let f = frames.last().unwrap();
                assert_eq!(b.receive(5, 5, f), None);
                let mut bad = f.clone();
                bad[23] = 255;
                assert_eq!(b.receive(5, 5, &bad), None);
                assert_eq!(b.receive(1, 5, f), None);
            }
            let sizes: Vec<_> = frames
                .iter()
                .rev()
                .filter_map(|f| b.receive(5, 5, f))
                .collect();
            assert_eq!(sizes, vec![n]);
            let mut r = vec![0; 65536];
            let size = g2.recv(&mut r).unwrap();
            assert_eq!(&r[..size], &d[..]);
            if n == 4097 {
                assert_eq!(b.receive(5, 5, &frames[0]), None);
                b.expire(Instant::now() + Duration::from_secs(4));
                assert_eq!(b.stats.expired, 1);
                assert!(b.partial.is_empty())
            }
        }
        assert_eq!((a.stats.welcome_tx, b.stats.welcome_rx), (8, 8));
        assert_eq!(a.dropped, 0);
    }
    #[test]
    fn retry_after_idle() {
        let mut a = Lobby::bind(true, 0).unwrap();
        let game = UdpSocket::bind((LOCAL, 0)).unwrap();
        a.client = Some(game.local_addr().unwrap());
        a.peer = Some(3);
        a.attempt = 7;
        a.code = 23456;
        a.room = 1;
        a.build = 44;
        let mut req = packet(1, 8, 23456);
        req.extend(44u32.to_le_bytes());
        a.last_peer = Some(Instant::now());
        a.receive(4, 1, &req);
        assert_eq!(a.answer.take().unwrap().1[17], 2);
        a.last_peer = Some(Instant::now() - Duration::from_secs(9));
        a.receive(4, 1, &req);
        assert_eq!(a.answer.take().unwrap().1[17], 0);
        assert_eq!(a.peer, Some(4));
    }
}
