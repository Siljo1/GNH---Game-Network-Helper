//! Native IPXWrapper for Windows games. No DOSBox handshake and no LAN rebroadcast.
use std::{
    collections::VecDeque,
    fs,
    io::{self, Write},
    net::Ipv4Addr,
    path::Path,
    time::{Duration, Instant},
};
pub const PORT: u16 = 54792;
fn clean(text: &str) -> String {
    let mut result = String::new();
    if text.starts_with('\u{feff}') {
        result.push('\u{feff}');
    }
    for row in text.trim_start_matches('\u{feff}').split_inclusive('\n') {
        let t = row.trim();
        if t.starts_with("; GNH 0.7.081 local DOSBox-IPX P2P proxy.")
            || t.starts_with("; GNH local IPXWrapper proxy.")
        {
            continue;
        }
        if t.split_once(['=', ':']).is_some_and(|(k, _)| {
            ["dosbox server address", "dosbox server port"]
                .iter()
                .any(|key| k.trim().eq_ignore_ascii_case(key))
        }) {
            continue;
        }
        result.push_str(row);
    }
    if result.trim_start_matches('\u{feff}').trim().is_empty() {
        result.push_str("; Windows games native IPXWrapper UDP\r\n");
    }
    result
}
// Keeping a local INI selects native defaults without writing HKCU.
pub fn prepare(path: &Path) -> io::Result<()> {
    let old = match fs::symlink_metadata(path) {
        Ok(m) if m.is_file() && m.len() <= 1024 * 1024 => Some(fs::read_to_string(path)?),
        Ok(_) => {
            return Err(io::Error::other(
                "Expected a regular IPXWrapper INI under 1 MiB",
            ))
        }
        Err(e) if e.kind() == io::ErrorKind::NotFound => None,
        Err(e) => return Err(e),
    };
    let new = clean(old.as_deref().unwrap_or_default());
    if old.as_ref() == Some(&new) {
        return Ok(());
    }
    let create = |p: &Path| fs::OpenOptions::new().create_new(true).write(true).open(p);
    if let Some(data) = &old {
        let backup = path.with_file_name("ipxwrapper.ini.bak_gnh_native_r5");
        match create(&backup) {
            Ok(mut f) => {
                if let Err(e) = f.write_all(data.as_bytes()).and_then(|_| f.sync_all()) {
                    drop(f);
                    let _ = fs::remove_file(backup);
                    return Err(e);
                }
            }
            Err(e)
                if e.kind() == io::ErrorKind::AlreadyExists
                    && fs::symlink_metadata(&backup)?.is_file() => {}
            Err(e) => return Err(e),
        }
    }
    let tmp = path.with_file_name(format!("ipxwrapper.gnh-{}.tmp", std::process::id()));
    let mut f = create(&tmp)?;
    let res = (|| {
        f.write_all(new.as_bytes())?;
        f.sync_all()?;
        drop(f);
        if fs::read_to_string(&tmp)? != new
            || match old {
                Some(x) => fs::read_to_string(path)? != x,
                None => path.try_exists()?,
            }
        {
            return Err(io::Error::other("INI changed during preparation"));
        }
        fs::rename(&tmp, path)
    })();
    if res.is_err() {
        let _ = fs::remove_file(tmp);
    }
    res
}
// IPXWrapper 0.7.2 src/ipxwrapper.h: type, two 12-byte addresses, BE payload size.
// Exclude internal SPX lookup/control traffic (source socket zero).
type Node = [u8; 6];
pub fn addresses(b: &[u8]) -> Option<(Node, Node)> {
    if !(27..=8219).contains(&b.len())
        || usize::from(u16::from_be_bytes([b[25], b[26]])) != b.len() - 27
        || b[23..25] == [0, 0]
        || b[11..13] == [0, 0]
    {
        return None;
    }
    let src: Node = b[17..23].try_into().ok()?;
    let dst: Node = b[5..11].try_into().ok()?;
    (src != [0; 6] && src != [255; 6] && dst != [0; 6] && src != dst).then_some((src, dst))
}
use std::net::SocketAddrV4;
pub fn endpoint(
    rows: &[(Ipv4Addr, u16, u32)],
    pid: u32,
    observed: Option<SocketAddrV4>,
    default_ip: Ipv4Addr,
) -> Option<SocketAddrV4> {
    if pid == 0 || !rows.iter().any(|&(_, p, id)| p == PORT && id == pid) {
        return None;
    }
    let mut candidates = rows.iter().filter_map(|&(addr, p, id)| {
        if id != pid
            || p == PORT
            || p < 1024
            || addr.is_loopback()
            || addr.is_multicast()
            || addr.is_broadcast()
        {
            return None;
        }
        let ip = if addr.is_unspecified() {
            observed.map(|a| *a.ip()).unwrap_or(default_ip)
        } else {
            addr
        };
        let ep = SocketAddrV4::new(ip, p);
        if observed.is_some_and(|o| o != ep)
            || rows
                .iter()
                .any(|&(_, other, proc)| other == p && proc != pid)
        {
            return None;
        }
        Some(ep)
    });
    let ep = candidates.next()?;
    candidates.next().is_none().then_some(ep)
}
#[cfg(test)]
fn private(rows: &[(Ipv4Addr, u16, u32)], pid: u32, observed: Option<u16>) -> Option<u16> {
    let ip = Ipv4Addr::new(192, 168, 1, 1);
    endpoint(rows, pid, observed.map(|p| SocketAddrV4::new(ip, p)), ip).map(|a| a.port())
}
#[test]
fn secondary_interface() {
    let wifi = Ipv4Addr::new(172, 20, 10, 2);
    let lan = Ipv4Addr::new(192, 168, 1, 9);
    let mut rows = vec![
        (Ipv4Addr::UNSPECIFIED, PORT, 42),
        (wifi, PORT, 42),
        (wifi, 50123, 42),
    ];
    let ep = SocketAddrV4::new(wifi, 50123);
    assert_eq!(endpoint(&rows, 42, None, lan), Some(ep));
    assert_eq!(
        endpoint(&rows, 42, Some(SocketAddrV4::new(lan, 50123)), lan),
        None
    );
    rows.push((lan, 50124, 42));
    assert_eq!(endpoint(&rows, 42, None, lan), None);
    assert_eq!(endpoint(&rows, 42, Some(ep), lan), Some(ep));
    rows.push((wifi, 50123, 99));
    assert_eq!(endpoint(&rows, 42, Some(ep), lan), None);
}
// Session sender ID and increasing packet number allow exact suppression across
// relay transitions, without dropping intentionally repeated game packets.
const MAGIC: &[u8; 8] = b"IX\x00\x00NR5!";
pub struct Native {
    id: u64,
    seq: u64,
    local: Option<Node>,
    lan: Vec<(Node, Instant)>,
    seen: VecDeque<(u64, u64)>,
    ready: Vec<(Node, Instant)>,
    pending: VecDeque<(Instant, Node, bool, Vec<u8>)>,
    start: Instant,
    quota: [usize; 2],
    pub skipped: u64,
    pub lan_hits: u64,
    pub limited: u64,
}
impl Native {
    pub fn new(id: u64) -> Self {
        Self {
            id,
            seq: 0,
            local: None,
            lan: vec![],
            seen: VecDeque::new(),
            ready: vec![],
            pending: VecDeque::new(),
            start: Instant::now(),
            quota: [0; 2],
            skipped: 0,
            lan_hits: 0,
            limited: 0,
        }
    }
    pub fn reset(&mut self) {
        self.local = None;
        self.pending.clear();
        self.ready.clear()
    }
    fn allow(&mut self, i: usize, now: Instant) -> bool {
        if now.saturating_duration_since(self.start) >= Duration::from_millis(125) {
            self.start = now;
            self.quota = [0; 2]
        }
        if self.quota[i] >= 64 {
            self.limited += 1;
            return false;
        }
        self.quota[i] += 1;
        true
    }
    pub fn observe(&mut self, b: &[u8], now: Instant) {
        if let Some((src, _)) = addresses(b) {
            self.lan.retain(|(n, _)| *n != src);
            if self.lan.len() >= 64 {
                self.lan.remove(0);
            }
            self.lan.push((src, now));
        }
    }
    fn native(&self, n: Node, t: Instant) -> bool {
        self.lan.iter().any(|&(node, last)| {
            node == n && t.saturating_duration_since(last) < Duration::from_secs(60)
        })
    }
    pub fn tx(&mut self, b: &[u8], now: Instant) -> Option<Vec<u8>> {
        let (src, dst) = addresses(b)?;
        if self.local.is_some_and(|n| n != src) || !self.allow(0, now) {
            return None;
        }
        self.local = Some(src);
        if self.native(dst, now) {
            self.lan_hits += 1;
            return None;
        }
        self.seq += 1;
        Some(
            [
                MAGIC.as_slice(),
                &self.id.to_be_bytes(),
                &self.seq.to_be_bytes(),
                b,
            ]
            .concat(),
        )
    }
    pub fn receive(&mut self, b: &[u8], direct: bool, now: Instant) {
        if b.len() < 51 || !b.starts_with(MAGIC) {
            self.skipped += 1;
            return;
        }
        let Some((src, dst)) = addresses(&b[24..]) else {
            self.skipped += 1;
            return;
        };
        let id = u64::from_be_bytes(b[8..16].try_into().unwrap());
        let seq = u64::from_be_bytes(b[16..24].try_into().unwrap());
        if id == self.id
            || seq == 0
            || Some(src) == self.local
            || (dst != [255; 6] && self.local.is_some_and(|n| dst != n))
            || self.seen.contains(&(id, seq))
        {
            self.skipped += 1;
            return;
        }
        if !self.allow(1, now) || self.pending.len() >= 128 {
            self.skipped += 1;
            return;
        }
        if self.seen.len() >= 512 {
            self.seen.pop_front();
        }
        self.seen.push_back((id, seq));
        if self.native(src, now) {
            self.lan_hits += 1;
            return;
        }
        // Allow the native LAN copy to arrive first on initial discovery.
        self.ready
            .retain(|(_, t)| now.saturating_duration_since(*t) < Duration::from_secs(30));
        let due = if let Some(row) = self.ready.iter_mut().find(|row| row.0 == src) {
            let d = row.1.max(now);
            row.1 = d;
            d
        } else {
            if self.ready.len() >= 32 {
                self.ready.remove(0);
            }
            let d = now + Duration::from_millis(40);
            self.ready.push((src, d));
            d
        };
        self.pending.push_back((due, src, direct, b[24..].to_vec()))
    }
    pub fn drain(&mut self, now: Instant, mut send: impl FnMut(bool, &[u8])) {
        while self.pending.front().is_some_and(|p| p.0 <= now) {
            let (_, src, direct, b) = self.pending.pop_front().unwrap();
            if self.native(src, now) {
                self.lan_hits += 1;
            } else {
                send(direct, &b)
            }
        }
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    fn pkt() -> Vec<u8> {
        let mut b = vec![0; 30];
        b[17] = 2;
        b[5..11].fill(255);
        b[23] = 4;
        b[11] = 4;
        b[26] = 3;
        b
    }
    #[test]
    fn web_mode() {
        let s="; test\r\ndosbox server address = 127.0.0.2\r\nDOSBOX SERVER PORT: 9876\r\n[network]\nmode=winsock";
        let v = clean(s);
        assert_eq!(v, "; test\r\n[network]\nmode=winsock");
        assert_eq!(clean(&v), v);
        assert!(!v.contains("dosbox server"))
    }
    #[test]
    fn private_only() {
        let ip = Ipv4Addr::UNSPECIFIED;
        let mut r = vec![
            (ip, PORT, 42),
            (ip, 53222, 42),
            (Ipv4Addr::LOCALHOST, 44212, 42),
        ];
        assert_eq!(private(&r, 42, None), Some(53222));
        r.push((ip, 53555, 42));
        assert_eq!(private(&r, 42, None), None)
    }
    #[test]
    fn paths() {
        let t = Instant::now();
        let mut a = Native::new(1);
        let mut b = Native::new(2);
        let p = pkt();
        let f = a.tx(&p, t).unwrap();
        for i in 0..f.len() {
            b.receive(&f[..i], false, t)
        }
        b.receive(&f, true, t);
        b.receive(&f, false, t);
        a.receive(&f, false, t);
        let later = t + Duration::from_secs(1);
        let mut v = vec![];
        b.drain(later, |d, data| v.push((d, data.to_vec())));
        assert_eq!(v, [(true, p.clone())]);
        a.drain(later, |_, _| panic!());
        let new = a.tx(&p, later).unwrap();
        b.receive(&new, false, later);
        b.observe(&p, later);
        b.drain(later, |_, _| panic!());
        assert_eq!(b.lan_hits, 1);
        let mut invalid = p;
        invalid[23] = 0;
        assert!(addresses(&invalid).is_none());
    }
}
#[cfg(test)]
mod regression {
    use super::*;
    #[test]
    fn backup_is_exact_and_launch_is_idempotent() {
        let dir = std::env::temp_dir().join(format!("gnh-ini-r5-{}", std::process::id()));
        fs::create_dir(&dir).unwrap();
        let p = dir.join("ipxwrapper.ini");
        let input="; GNH 0.7.081 local DOSBox-IPX P2P proxy. Do not edit\r\ndosbox server address = 127.0.0.2\r\ndosbox server port = 49809\r\n[network]\r\nmode=winsock\r\nudp_port=55236\r\n";
        fs::write(&p, input).unwrap();
        for _ in 0..4 {
            prepare(&p).unwrap();
        }
        assert_eq!(
            fs::read_to_string(&p).unwrap(),
            input[input.find("[network]").unwrap()..]
        );
        assert_eq!(
            fs::read_to_string(dir.join("ipxwrapper.ini.bak_gnh_native_r5")).unwrap(),
            input
        );
        fs::remove_dir_all(dir).unwrap();
    }
    #[test]
    fn multiple_private_ports_need_observed_source() {
        let any = Ipv4Addr::UNSPECIFIED;
        let rows = [
            (any, PORT, 42),
            (any, 51000, 42),
            (any, 51001, 42),
            (any, 51001, 50),
        ];
        assert_eq!(private(&rows, 42, Some(51000)), Some(51000));
        assert_eq!(private(&rows, 42, Some(51001)), None);
        assert_eq!(private(&rows, 42, Some(54000)), None);
    }
}
