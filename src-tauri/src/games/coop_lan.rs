//! Two-player Silent Hill United LAN bridge and Mega Man X discovery.
//! Only packets from a local game may choose a local destination port.
use socket2::{Domain, Protocol, Socket, Type};
use std::{
    io,
    net::{Ipv4Addr, SocketAddr, UdpSocket},
    time::{Duration, Instant},
};
const SH: u16 = 25567;
const MM: u16 = 48777;
const SUB: &[u8] = b"GNH146-LAN-REQUEST";
const GAME: &[u8] = b"GNH146-SHU-DATA";
const LOCAL: Ipv4Addr = Ipv4Addr::LOCALHOST;
const PROXY: Ipv4Addr = Ipv4Addr::new(127, 0, 0, 2);

fn mega(b: &[u8], ad: bool) -> Option<Vec<u8>> {
    let mut f: Vec<_> = std::str::from_utf8(b).ok()?.split('\n').collect();
    let index = if ad { 3 } else { 2 };
    if ad {
        if !b.starts_with(b"RNETBC1\nANNOUNCE\n") || f.get(4) != Some(&"Mega Man X") {
            return None;
        }
        f[2] = "lan:127.0.0.1:7777";
    } else if !b.starts_with(b"RNETDJ1\nJOIN_OK\n") {
        return None;
    }
    if f.get(index)?.parse::<SocketAddr>().ok()?.port() != 7777 {
        return None;
    }
    f[index] = "127.0.0.1:7777";
    Some(f.join("\n").into_bytes())
}
pub fn mega_reply(b: &[u8]) -> Option<Vec<u8>> {
    mega(b, false)
}
fn fields(data: &[u8], from_host: bool) -> Option<Vec<&str>> {
    let f: Vec<_> = std::str::from_utf8(data).ok()?.split('|').collect();
    if f.get(1) != Some(&"1")
        || f.get(2)?.len() != 32
        || !f[2].bytes().all(|c| c.is_ascii_hexdigit())
    {
        return None;
    }
    let host = matches!(
        f[0],
        "SHUROOM"
            | "SHUSELECT"
            | "SHUROUND_PREPARE"
            | "SHUROUND_COMMIT"
            | "SHUROUND_ABORT"
            | "SHUROUND_RETURN"
            | "SHUROUND_LOBBY"
            | "SHUSTART"
            | "SHUCLOSE"
    );
    if !host
        && !matches!(
            f[0],
            "SHUJOIN"
                | "SHUCHAR_CLEAR"
                | "SHUROUND_RETURN_REQUEST"
                | "SHUROUND_RETURNED"
                | "SHUCHAR"
                | "SHUROUND_PREPARED"
                | "SHUROUND_BOOT_READY"
                | "SHUROUND_COMMIT_ACK"
                | "SHULEAVE"
                | "SHUREADY"
        )
    {
        return None;
    }
    (host == from_host).then_some(f)
}
fn port_field(kind: &str) -> Option<usize> {
    match kind {
        "SHUROOM" | "SHUJOIN" | "SHUCHAR" => Some(4),
        "SHUROUND_PREPARE" => Some(6),
        _ => None,
    }
}
fn own_port(data: &[u8], host: bool) -> Option<u16> {
    let f = fields(data, host)?;
    let p = f.get(port_field(f[0])?)?.parse::<u16>().ok()?;
    (p >= 1024 && p != SH).then_some(p)
}
fn translate(data: &[u8], remote_host: bool, proxy: u16, local: Option<u16>) -> Option<Vec<u8>> {
    let mut f = fields(data, remote_host)?;
    let p = proxy.to_string();
    if let Some(i) = port_field(f[0]) {
        *f.get_mut(i)? = &p
    }
    let entries;
    if f[0] == "SHUROOM" {
        let mut list = Vec::new();
        for row in f.get(13)?.split(';') {
            let mut r: Vec<_> = row.split(',').map(String::from).collect();
            if r.len() < 5 {
                return None;
            }
            if r[0] == "0" {
                r[2] = p.clone();
                r[4] = PROXY.to_string()
            } else if let Some(v) = local {
                r[2] = v.to_string();
                r[4] = LOCAL.to_string()
            }
            list.push(r.join(","));
        }
        entries = list.join(";");
        f[13] = &entries;
    }
    Some(f.join("|").into_bytes())
}
// Use a second ID only in the guest LAN browser. Native multicast packets
// can then neither overwrite the forwarded room nor join the host twice.
#[derive(Default)]
struct Room {
    original: String,
    alias: String,
}
impl Room {
    fn incoming(&mut self, data: &[u8], host: bool) -> Option<Vec<u8>> {
        let mut f = fields(data, !host)?;
        if host {
            if self.original != f[2] {
                return None;
            }
            return Some(data.to_vec());
        }
        let name;
        if f[0] == "SHUROOM" {
            name = format!("GNH {}", f.get(3)?.chars().take(11).collect::<String>());
            f[3] = &name;
            if self.original != f[2] {
                self.original = f[2].to_owned();
                self.alias = format!(
                    "{:032x}",
                    u128::from_str_radix(f[2], 16).ok()? ^ (1u128 << 124)
                );
            }
        }
        if self.original != f[2] {
            return None;
        }
        f[2] = &self.alias;
        Some(f.join("|").into_bytes())
    }
    fn outgoing(&mut self, data: &[u8], host: bool) -> Option<Vec<u8>> {
        let mut f = fields(data, host)?;
        if host {
            if f[0] == "SHUROOM" {
                self.original = f[2].to_owned()
            }
            if f[2] != self.original {
                return None;
            }
        } else {
            if f[2] != self.alias {
                return None;
            }
            f[2] = &self.original;
        }
        Some(f.join("|").into_bytes())
    }
}
pub struct Bridge {
    room: Room,
    control: Option<UdpSocket>,
    multicast: bool,
    ctrl_tx: u64,
    ctrl_rx: u64,
    ignored: u64,
    pub port: u16,
    host: bool,
    capture: Option<UdpSocket>,
    proxy: UdpSocket,
    peer: Option<(u32, Instant)>,
    sub: Option<Instant>,
    local: Option<u16>,
    last: Vec<u8>,
    last_at: Instant,
    pub tx: u64,
    pub rx: u64,
}
impl Bridge {
    pub fn open(host: bool, silent: bool) -> io::Result<Self> {
        let port = if silent { SH } else { MM };
        // Keep 127.0.0.1:25567 available to the game. Windows receives
        // multicast on the selected interface. Unicast replies use .2.
        #[cfg(windows)]
        let iface = if silent {
            crate::direct_ipv4_route_local_addr(Ipv4Addr::new(239, 255, 72, 85))
                .map_err(io::Error::other)?
        } else {
            Ipv4Addr::UNSPECIFIED
        };
        #[cfg(not(windows))]
        let iface = Ipv4Addr::UNSPECIFIED;
        let control = if silent {
            let s = Socket::new(Domain::IPV4, Type::DGRAM, Some(Protocol::UDP))?;
            s.set_reuse_address(true)?;
            s.bind(&SocketAddr::from((PROXY, SH)).into())?;
            s.set_nonblocking(true)?;
            Some(s.into())
        } else {
            None
        };
        let mut multicast = false;
        let capture = if host || silent {
            let s = Socket::new(Domain::IPV4, Type::DGRAM, Some(Protocol::UDP))?;
            s.set_reuse_address(true)?;
            s.bind(&SocketAddr::from((iface, port)).into())?;
            s.set_nonblocking(true)?;
            if silent {
                multicast = s
                    .join_multicast_v4(&Ipv4Addr::new(239, 255, 72, 85), &iface)
                    .is_ok();
            }
            Some(s.into())
        } else {
            None
        };
        let proxy = UdpSocket::bind((if silent { PROXY } else { LOCAL }, 0))?;
        proxy.set_nonblocking(true)?;
        Ok(Self {
            room: Room::default(),
            control,
            multicast,
            ctrl_tx: 0,
            ctrl_rx: 0,
            ignored: 0,
            port,
            host,
            capture,
            proxy,
            peer: None,
            sub: None,
            local: None,
            last: vec![],
            last_at: Instant::now(),
            tx: 0,
            rx: 0,
        })
    }
    pub fn status(&self) -> String {
        format!(
            "control TX/RX={}/{} local-game-port={} room={} peer={} ignored={} multicast={}",
            self.ctrl_tx,
            self.ctrl_rx,
            self.local.unwrap_or(0),
            !self.room.original.is_empty(),
            !self.host || self.peer.is_some(),
            self.ignored,
            self.multicast
        )
    }
    pub fn poll(&mut self, channel: u32, mut send: impl FnMut(u32, &[u8]) -> bool) {
        let now = Instant::now();
        if self.host && self.peer.is_some_and(|(_, t)| t.elapsed().as_secs() > 8) {
            self.peer = None
        }
        if !self.host
            && self
                .sub
                .is_none_or(|t| t.elapsed() >= Duration::from_secs(2))
        {
            send(channel, SUB);
            self.sub = Some(now)
        }
        let target = if self.host {
            self.peer.map(|v| v.0)
        } else {
            Some(channel)
        };
        let mut b = [0u8; 4001];
        for (s, unicast) in self
            .capture
            .iter()
            .map(|s| (s, false))
            .chain(self.control.iter().map(|s| (s, true)))
        {
            for _ in 0..64 {
                let Ok((n, src)) = s.recv_from(&mut b) else {
                    break;
                };
                if n > 4000
                    || (if unicast {
                        src.ip() != LOCAL
                    } else {
                        src.ip().is_loopback()
                    })
                    || !crate::step_on_it_source_is_local(src, Ipv4Addr::UNSPECIFIED)
                {
                    continue;
                }
                let mut d = &b[..n];
                let mapped;
                if self.port == SH {
                    if src.port() != SH || fields(d, self.host).is_none() {
                        continue;
                    }
                    let Some(v) = self.room.outgoing(d, self.host) else {
                        self.ignored += 1;
                        continue;
                    };
                    mapped = v;
                    d = &mapped;
                    if let Some(p) = own_port(d, self.host) {
                        self.local = Some(p)
                    }
                } else if !d.starts_with(b"RNETBC1\nANNOUNCE\n") {
                    continue;
                }
                if self.last == d && self.last_at.elapsed() < Duration::from_millis(50) {
                    continue;
                }
                self.last.clear();
                self.last.extend_from_slice(d);
                self.last_at = now;
                if let Some(id) = target {
                    if send(id, d) {
                        self.ctrl_tx += 1;
                    }
                }
            }
        }
        if self.port == SH {
            for _ in 0..96 {
                let Ok((n, src)) = self.proxy.recv_from(&mut b) else {
                    break;
                };
                if !src.ip().is_loopback()
                    || Some(src.port()) != self.local
                    || n == 0
                    || n + GAME.len() > 4000
                {
                    continue;
                }
                if let Some(id) = target {
                    let mut frame = GAME.to_vec();
                    frame.extend_from_slice(&b[..n]);
                    if send(id, &frame) {
                        self.tx += 1
                    }
                }
            }
        }
    }
    pub fn receive(&mut self, channel: u32, own: u32, data: &[u8]) -> bool {
        if self.host {
            if data == SUB {
                if self.peer.is_none_or(|v| v.0 == channel) {
                    self.peer = Some((channel, Instant::now()));
                }
                return false;
            }
            if self.peer.map(|v| v.0) != Some(channel) {
                return false;
            }
        } else if channel != own {
            return false;
        }
        if self.port == MM {
            return !self.host
                && mega(data, true).is_some_and(|v| self.proxy.send_to(&v, (LOCAL, MM)).is_ok());
        }
        if let Some(d) = data.strip_prefix(GAME) {
            if let Some(p) = self.local {
                if !d.is_empty() && self.proxy.send_to(d, (LOCAL, p)).is_ok() {
                    self.rx += 1;
                    return true;
                }
            }
            return false;
        }
        let Ok(addr) = self.proxy.local_addr() else {
            return false;
        };
        let Some(s) = self.control.as_ref() else {
            return false;
        };
        let Some(v) = translate(data, !self.host, addr.port(), self.local) else {
            return false;
        };
        let Some(packet) = self.room.incoming(&v, self.host) else {
            return false;
        };
        if s.send_to(&packet, (LOCAL, SH)).is_ok() {
            self.ctrl_rx += 1;
            true
        } else {
            false
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn room_and_game() {
        let room=b"SHUROOM|1|00000000000000000000000000000001|host|56340|4|2|Open|0|0|1|a,b,,|0.0.5|0,a,56340,0,127.0.0.1,id;1,b,49522,1,192.168.1.57,|1|Lobby";
        assert_eq!(own_port(room, true), Some(56340));
        assert_eq!(own_port(room, false), None);
        let r = String::from_utf8(translate(room, true, 46000, Some(49522)).unwrap()).unwrap();
        assert!(r.contains("host|46000|"));
        assert!(r.contains("0,a,46000,0,127.0.0.2,id;1,b,49522,1,127.0.0.1,"));
        let j = b"SHUJOIN|1|00000000000000000000000000000001|player|49522|1|0.0.5|";
        assert_eq!(own_port(j, false), Some(49522));
        assert_eq!(
            own_port(&translate(j, false, 45000, None).unwrap(), false),
            Some(45000)
        );
        assert!(translate(b"SHUJOIN|1|bad", false, 45000, None).is_none());
    }
    #[test]
    fn separate_room_identity() {
        let mut host = Room::default();
        let mut join = Room::default();
        let id = "00000000000000000000000000000001";
        let ad=format!("SHUROOM|1|{id}|friend|50001|4|1|Open|0|0|1|friend,,,|0.0.5|0,friend,50001,0,127.0.0.1,id|1|Lobby");
        let forwarded = host.outgoing(ad.as_bytes(), true).unwrap();
        let guest = join.incoming(&forwarded, false).unwrap();
        assert_ne!(join.alias, id);
        assert!(std::str::from_utf8(&guest)
            .unwrap()
            .contains("|GNH friend|"));
        let native = format!("SHUJOIN|1|{id}|guest|49521|1|0.0.5|");
        assert!(join.outgoing(native.as_bytes(), false).is_none());
        let reply = native.replace(id, &join.alias);
        let back = join.outgoing(reply.as_bytes(), false).unwrap();
        assert_eq!(host.incoming(&back, true).unwrap(), native.as_bytes());
        let prepare = format!("SHUROUND_PREPARE|1|{id}|3|{id}|map|50001|2");
        let out = join.incoming(prepare.as_bytes(), false).unwrap();
        assert_eq!(fields(&out, true).unwrap()[4], id);
    }
    #[test]
    fn mega_address() {
        assert_eq!(
            mega_reply(b"RNETDJ1\nJOIN_OK\n192.168.1.9:7777\nhost\n").unwrap(),
            b"RNETDJ1\nJOIN_OK\n127.0.0.1:7777\nhost\n"
        );
        assert!(mega_reply(b"TENR\x04").is_none());
        assert_eq!(
            mega(
                b"RNETBC1\nANNOUNCE\nlan:10.1.2.3:7777\n10.1.2.3:7777\nMega Man X\n",
                true
            )
            .unwrap(),
            b"RNETBC1\nANNOUNCE\nlan:127.0.0.1:7777\n127.0.0.1:7777\nMega Man X\n"
        );
    }
}
