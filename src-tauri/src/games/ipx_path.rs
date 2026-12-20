//! IPXWrapper only. Count complete data sends and packets delivered to the
//! local game. Signaling, registration, keepalives and P2P probes stay separate.
use std::{
    net::UdpSocket,
    sync::{Mutex, OnceLock},
    thread::Thread,
    time::{Duration, Instant},
};

#[derive(Default, Copy, Clone, Debug)]
pub struct Counts {
    pub local: u64,
    pub bytes: u64,
    pub direct_tx: u64,
    pub direct_rx: u64,
    pub relay_tx: u64,
    pub relay_rx: u64,
    pub failures: u64,
    pub dropped: u64,
}

impl Counts {
    pub fn report(&self, prev: Self, label: &str, status: &Path) -> String {
        let rtt = status
            .rtt
            .map_or_else(|| "n/a".to_string(), |ms| format!("{ms} ms"));
        format!("IPXWRAPPER FLOW [{label}] direct TX/RX={}/{} relay TX/RX={}/{} local={} direct-send-errors={} dropped={} | path={} peers={} active={} recent={} public-candidate={} direct RTT={rtt}",
            self.direct_tx-prev.direct_tx,self.direct_rx-prev.direct_rx,
            self.relay_tx-prev.relay_tx,self.relay_rx-prev.relay_rx,
            self.local-prev.local,self.failures-prev.failures,self.dropped-prev.dropped,status.mode,
            status.peers,status.active,status.recent,if status.mapped {"yes"}else{"no"})
    }
}

pub struct Path {
    pub mode: &'static str,
    pub peers: u32,
    pub active: usize,
    pub recent: usize,
    pub mapped: bool,
    pub rtt: Option<u64>,
}

#[derive(Default)]
struct State {
    last_relay: Option<Instant>,
    counts: Counts,
    rtt: Option<(Instant, u64)>,
    mapped: bool,
    active: usize,
    recent: usize,
}

#[derive(Default)]
pub struct Traffic {
    state: Mutex<State>,
    relay: OnceLock<UdpSocket>,
    pub worker: OnceLock<Thread>,
    pub proxy: OnceLock<Thread>,
}

pub fn refresh_due(mapped: bool, ready: bool, elapsed: Duration) -> bool {
    if mapped {
        !ready && elapsed >= Duration::from_secs(15)
    } else {
        elapsed >= Duration::from_secs(3)
    }
}
impl Traffic {
    pub fn attach(&self, socket: &UdpSocket) -> std::io::Result<()> {
        self.relay
            .set(socket.try_clone()?)
            .map_err(|_| std::io::Error::other("IPXWrapper fallback already registered"))
    }
    pub fn topology(&self, active: usize, recent: usize, mapped: bool, ready: bool) {
        let mut s = self.state.lock().unwrap();
        s.active = active;
        s.recent = recent;
        s.mapped = mapped;
        if !ready || active != 1 {
            s.rtt = None
        }
    }
    pub fn pong(&self, ms: u64) {
        if ms <= 6000 {
            self.state.lock().unwrap().rtt = Some((Instant::now(), ms.max(1)));
        }
    }
    pub fn snapshot(&self, peers: u32, ready: bool) -> (Counts, Path) {
        let s = self.state.lock().unwrap();
        let rtt = s
            .rtt
            .filter(|(at, _)| ready && peers == 2 && at.elapsed() < Duration::from_secs(4))
            .map(|(_, ms)| ms);
        (
            s.counts,
            Path {
                mode: if ready {
                    "DIRECT P2P"
                } else if peers >= 2
                    || s.last_relay
                        .is_some_and(|at| at.elapsed() < Duration::from_secs(10))
                {
                    "RELAY"
                } else {
                    "WAITING"
                },
                peers,
                active: s.active,
                recent: s.recent,
                mapped: s.mapped,
                rtt,
            },
        )
    }
    pub fn local(&self, len: usize) {
        let c = &mut self.state.lock().unwrap().counts;
        c.local += 1;
        c.bytes += len as u64;
    }
    pub fn delivered(&self, direct: bool, ok: bool) {
        let mut state = self.state.lock().unwrap();
        if ok && !direct {
            state.last_relay = Some(Instant::now());
        }
        let c = &mut state.counts;
        if !ok {
            c.dropped += 1
        } else if direct {
            c.direct_rx += 1
        } else {
            c.relay_rx += 1
        }
    }
    pub fn relay(&self, data: &[u8]) {
        let ok = self
            .relay
            .get()
            .is_some_and(|s| s.send(data).is_ok_and(|n| n == data.len()));
        let mut state = self.state.lock().unwrap();
        if ok {
            state.last_relay = Some(Instant::now());
            state.counts.relay_tx += 1
        } else {
            state.counts.dropped += 1
        }
    }
    pub fn direct(&self, ok: bool, expected: usize, data: &[u8]) {
        {
            let c = &mut self.state.lock().unwrap().counts;
            if ok {
                c.direct_tx += 1;
                return;
            }
            c.failures += 1;
            // UDPHub broadcasts. Never duplicate a successful send to the rest of a group.
            if expected != 1 {
                c.dropped += 1;
                return;
            }
        }
        self.relay(data)
    }
    pub fn wake_worker(&self) {
        if let Some(t) = self.worker.get() {
            t.unpark()
        }
    }
    pub fn wake_proxy(&self) {
        if let Some(t) = self.proxy.get() {
            t.unpark()
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn idle_nat_mapping_is_renewed() {
        assert!(!refresh_due(true, false, Duration::from_secs(14)));
        assert!(refresh_due(true, false, Duration::from_secs(15)));
        assert!(!refresh_due(true, true, Duration::from_secs(30)));
        assert!(refresh_due(false, false, Duration::from_secs(3)));
    }
    #[test]
    fn failed_direct_send_uses_same_registered_socket_only_for_pair() {
        let hub = UdpSocket::bind("127.0.0.1:0").unwrap();
        hub.set_read_timeout(Some(Duration::from_secs(1))).unwrap();
        let sock = UdpSocket::bind("127.0.0.1:0").unwrap();
        sock.connect(hub.local_addr().unwrap()).unwrap();
        let flow = Traffic::default();
        flow.attach(&sock).unwrap();
        let data = [0x33; 33];
        flow.local(data.len());
        flow.direct(false, 1, &data);
        let mut buf = [0; 64];
        let (n, from) = hub.recv_from(&mut buf).unwrap();
        assert_eq!(from, sock.local_addr().unwrap());
        assert_eq!(buf[..n], data);
        let (prev, status) = flow.snapshot(2, false);
        assert_eq!(status.mode, "RELAY");
        assert_eq!(flow.snapshot(1, false).1.mode, "RELAY");
        assert_eq!((prev.direct_tx, prev.relay_tx, prev.dropped), (0, 1, 0));
        flow.topology(1, 1, true, true);
        flow.pong(25);
        flow.direct(true, 1, &data);
        flow.delivered(true, true);
        let (now, path) = flow.snapshot(2, true);
        assert_eq!(path.rtt, Some(25));
        assert_eq!(path.mode, "DIRECT P2P");
        assert!(now
            .report(prev, "10s", &path)
            .contains("direct TX/RX=1/1 relay TX/RX=0/0"));
        flow.direct(false, 2, &data);
        let (counts, group) = flow.snapshot(3, true);
        assert_eq!((counts.relay_tx, counts.dropped), (1, 1));
        assert_eq!(group.rtt, None);
        flow.topology(0, 1, true, false);
        assert_eq!(flow.snapshot(2, true).1.rtt, None);
        hub.set_nonblocking(true).unwrap();
        assert!(hub.recv(&mut buf).is_err());
    }
}
// Isolate burst handling from reliable modes that require ordered delivery.
use std::sync::mpsc;
pub enum DataSender<T> {
    Standard(mpsc::Sender<T>),
    Native(mpsc::SyncSender<T>),
}
impl<T> Clone for DataSender<T> {
    fn clone(&self) -> Self {
        match self {
            Self::Standard(s) => Self::Standard(s.clone()),
            Self::Native(s) => Self::Native(s.clone()),
        }
    }
}
impl<T> DataSender<T> {
    pub fn send(&self, value: T) -> Result<(), mpsc::TrySendError<T>> {
        match self {
            Self::Standard(s) => s
                .send(value)
                .map_err(|e| mpsc::TrySendError::Disconnected(e.0)),
            Self::Native(s) => s.try_send(value),
        }
    }
}
pub fn channel<T>(native: bool) -> (DataSender<T>, mpsc::Receiver<T>) {
    if native {
        let (tx, rx) = mpsc::sync_channel(128);
        (DataSender::Native(tx), rx)
    } else {
        let (tx, rx) = mpsc::channel();
        (DataSender::Standard(tx), rx)
    }
}
impl Traffic {
    pub fn overflow(&self) {
        self.state.lock().unwrap().counts.dropped += 1;
    }
}
#[test]
fn bursts_do_not_block_or_affect_reliable_modes() {
    for ipx in [true, false] {
        let (tx, _rx) = channel(ipx);
        for i in 0..128 {
            tx.send(i).unwrap();
        }
        assert_eq!(tx.send(128).is_err(), ipx);
    }
}
