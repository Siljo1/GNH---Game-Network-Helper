//! Count game data separately from IPX registration and P2P heartbeats.
use std::time::{Duration, Instant};
#[derive(Default)]
pub struct Flow {
    pub direct_tx: u64,
    pub direct_rx: u64,
    pub relay_tx: u64,
    pub relay_rx: u64,
    pub direct_bytes: u64,
    pub relay_bytes: u64,
    pub dropped: u64,
    pub relay_setup_ms: Option<u128>,
    last: Option<Instant>,
    stable: Option<Instant>,
    active: u32,
}
impl Flow {
    pub fn retry(&mut self, ready: bool, peers: u32, now: Instant) -> bool {
        if !ready || peers < 2 || self.active != peers {
            self.stable = None
        }
        self.active = peers;
        ready
            && peers >= 2
            && now.duration_since(*self.stable.get_or_insert(now)) >= Duration::from_secs(3)
    }
    pub fn sent(&mut self, direct: bool, n: usize, ok: bool) {
        if !ok {
            self.dropped += 1;
            return;
        }
        if direct {
            self.direct_tx += 1;
            self.direct_bytes += n as u64
        } else {
            self.relay_tx += 1;
            self.relay_bytes += n as u64
        }
    }
    pub fn received(&mut self, direct: bool, n: usize) {
        if direct {
            self.direct_rx += 1;
            self.direct_bytes += n as u64
        } else {
            self.relay_rx += 1;
            self.relay_bytes += n as u64
        }
    }
    pub fn report(
        &mut self,
        mode: &str,
        path: &str,
        rtt: Option<u64>,
        final_log: bool,
    ) -> Option<String> {
        let now = Instant::now();
        if !final_log && self.last.get_or_insert(now).elapsed() < Duration::from_secs(10) {
            return None;
        }
        self.last = Some(now);
        let sample = rtt.map_or_else(|| "n/a".to_string(), |x| format!("{x} ms"));
        let setup = self
            .relay_setup_ms
            .map_or_else(|| "n/a".to_string(), |x| format!("{x} ms"));
        Some(format!("DOSBOX {mode} FLOW [{}] path={path} direct TX/RX={}/{} bytes={} relay TX/RX={}/{} bytes={} dropped={} direct helper RTT={sample} relay setup={setup} (totals, excludes control; not game ping)",if final_log{"FINAL"}else{"10s"},self.direct_tx,self.direct_rx,self.direct_bytes,self.relay_tx,self.relay_rx,self.relay_bytes,self.dropped))
    }
}
// Each peer can recover at a different instant. A direct IPX datagram can
// address the DOSBox relay node learned before recovery. Preserve the peer's
// last visible address for two-player sessions on either transport.
#[derive(Default)]
pub struct Nodes {
    direct: Option<[u8; 6]>,
    relay: Option<[u8; 6]>,
    visible: Option<[u8; 6]>,
}
impl Nodes {
    pub fn incoming(&mut self, d: &mut [u8], direct: bool, local: [u8; 6], pair: bool) {
        if d.len() < 30 {
            return;
        }
        if d[10..16] != [255; 6] || (!direct && pair && &d[6..10] == b"GN1U") {
            d[6..10].fill(0);
            d[10..16].copy_from_slice(&local)
        }
        if !pair {
            return;
        }
        let source: [u8; 6] = d[22..28].try_into().unwrap();
        if direct {
            self.direct = Some(source)
        } else {
            self.relay = Some(source)
        }
        d[22..28].copy_from_slice(self.visible.get_or_insert(source));
    }
    pub fn outgoing(&self, d: &mut [u8], direct: bool) {
        if d.len() < 30 || d[10..16] == [255; 6] {
            return;
        }
        if self.visible.is_some_and(|node| d[10..16] == node) {
            if let Some(node) = if direct { self.direct } else { self.relay } {
                d[10..16].copy_from_slice(&node);
            } else if !direct {
                // One remote peer. Bootstrap the return path through DOSBox broadcast.
                // Mark only synthetic unicast so the far proxy restores the destination.
                d[6..10].copy_from_slice(b"GN1U");
                d[10..16].fill(255);
            }
        }
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn stable_retry() {
        let mut f = Flow::default();
        let t = Instant::now();
        assert!(!f.retry(true, 2, t));
        assert!(!f.retry(false, 2, t + Duration::from_secs(2)));
        assert!(!f.retry(true, 2, t + Duration::from_secs(3)));
        assert!(f.retry(true, 2, t + Duration::from_secs(6)));
        assert!(!f.retry(true, 3, t + Duration::from_secs(7)));
    }
    #[test]
    fn migration() {
        let mut n = Nodes::default();
        let mut d = [0; 32];
        d[22..28].fill(3);
        n.incoming(&mut d, false, [1; 6], true);
        d[22..28].fill(4);
        n.incoming(&mut d, true, [1; 6], true);
        assert_eq!(&d[22..28], &[3; 6]);
        d[10..16].fill(3);
        n.outgoing(&mut d, true);
        assert_eq!(&d[10..16], &[4; 6]);
        d[10..16].fill(255);
        n.outgoing(&mut d, false);
        assert_eq!(&d[10..16], &[255; 6]);
    }
    #[test]
    fn counters() {
        let mut f = Flow::default();
        f.sent(true, 12, true);
        f.sent(false, 30, false);
        f.received(false, 10);
        let s = f.report("IPX", "Relay", None, true).unwrap();
        assert!(s.contains("direct TX/RX=1/0 bytes=12 relay TX/RX=0/1 bytes=10 dropped=1"));
    }
}

// Both transports carry the same sequenced records. The pair relay copies
// bytes unchanged. The versioned rendezvous keeps legacy raw peers separate.
use std::collections::{BTreeMap, VecDeque};
pub const WINDOW: usize = 64;
const HEADER: usize = 15;
const LIMIT: usize = 8192;
pub fn frame(kind: u8, id: u64, data: &[u8]) -> Vec<u8> {
    let mut out = b"GNM1".to_vec();
    out.push(kind);
    out.extend_from_slice(&id.to_be_bytes());
    out.extend_from_slice(&(data.len() as u16).to_be_bytes());
    out.extend_from_slice(data);
    out
}
pub fn extract(buf: &mut Vec<u8>) -> Result<Option<Vec<u8>>, ()> {
    if buf.len() < HEADER {
        return Ok(None);
    }
    let n = u16::from_be_bytes([buf[13], buf[14]]) as usize;
    if !buf.starts_with(b"GNM1") || n > LIMIT {
        return Err(());
    }
    if buf.len() < HEADER + n {
        return Ok(None);
    }
    Ok(Some(buf.drain(..HEADER + n).collect()))
}
#[derive(Default)]
pub struct Serial {
    next: u64,
    expected: u64,
    unacked: VecDeque<(u64, Vec<u8>)>,
    pending: BTreeMap<u64, Vec<u8>>,
    pub ping: Option<(u64, Instant, bool)>,
    pub rtt: Option<(u128, Instant, bool)>,
}
impl Serial {
    pub fn full(&self) -> bool {
        self.unacked.len() >= WINDOW
    }
    pub fn push(&mut self, data: &[u8]) {
        self.unacked
            .push_back((self.next, frame(1, self.next, data)));
        self.next += 1;
    }
    pub fn outstanding(&self) -> impl Iterator<Item = &Vec<u8>> {
        self.unacked.iter().map(|(_, b)| b)
    }
    pub fn receive(
        &mut self,
        raw: &[u8],
        direct: bool,
        out: &mut VecDeque<Vec<u8>>,
        flow: &mut Flow,
    ) -> Result<Option<Vec<u8>>, ()> {
        if raw.len() < HEADER
            || !raw.starts_with(b"GNM1")
            || raw.len() != HEADER + u16::from_be_bytes([raw[13], raw[14]]) as usize
            || raw.len() > HEADER + LIMIT
        {
            return Err(());
        }
        let id = u64::from_be_bytes(raw[5..13].try_into().unwrap());
        match raw[4] {
            1 if raw.len() > HEADER => {
                if id >= self.expected + WINDOW as u64 {
                    return Err(());
                }
                if id >= self.expected && !self.pending.contains_key(&id) {
                    flow.received(direct, raw.len() - HEADER);
                    self.pending.insert(id, raw[HEADER..].to_vec());
                    while let Some(d) = self.pending.remove(&self.expected) {
                        out.push_back(d);
                        self.expected += 1;
                    }
                }
                Ok(Some(frame(2, self.expected, &[])))
            }
            2 if id <= self.next => {
                while self.unacked.front().is_some_and(|(seq, _)| *seq < id) {
                    self.unacked.pop_front();
                }
                Ok(None)
            }
            3 => Ok(Some(frame(4, id, &[]))),
            4 => {
                if let Some((token, start, path)) = self.ping {
                    if token == id && direct == path {
                        self.rtt = Some((start.elapsed().as_millis(), Instant::now(), path));
                        self.ping = None;
                    }
                }
                Ok(None)
            }
            _ => Err(()),
        }
    }
}
#[cfg(test)]
mod serial_tests {
    use super::*;
    #[test]
    fn fragmented_tcp_replay_after_recovery() {
        let mut a = Serial::default();
        let mut b = Serial::default();
        let mut out = VecDeque::new();
        let mut f = Flow::default();
        a.push(b"abc");
        a.push(b"xyz");
        let frames: Vec<_> = a.outstanding().cloned().collect();
        let mut buf = frames[0][..8].to_vec();
        assert_eq!(extract(&mut buf), Ok(None));
        buf.extend_from_slice(&frames[0][8..]);
        buf.extend_from_slice(&frames[1]);
        b.receive(&frames[1], true, &mut out, &mut f).unwrap();
        assert!(out.is_empty());
        let ack = b
            .receive(
                &extract(&mut buf).unwrap().unwrap(),
                false,
                &mut out,
                &mut f,
            )
            .unwrap()
            .unwrap();
        b.receive(
            &extract(&mut buf).unwrap().unwrap(),
            false,
            &mut out,
            &mut f,
        )
        .unwrap();
        a.receive(&ack, true, &mut out, &mut f).unwrap();
        assert_eq!(a.outstanding().count(), 0);
        assert_eq!(out.into_iter().flatten().collect::<Vec<_>>(), b"abcxyz");
        assert_eq!(f.direct_rx + f.relay_rx, 2);
        assert!(buf.is_empty());
    }
    #[test]
    fn probe_is_never_delivered() {
        let mut state = Serial::default();
        let mut q = VecDeque::new();
        let mut f = Flow::default();
        assert_eq!(
            state.receive(&frame(3, 10, &[]), false, &mut q, &mut f),
            Ok(Some(frame(4, 10, &[])))
        );
        assert!(q.is_empty());
        assert_eq!(f.relay_rx, 0);
        assert!(state.receive(&[0; 16], false, &mut q, &mut f).is_err());
    }
}
