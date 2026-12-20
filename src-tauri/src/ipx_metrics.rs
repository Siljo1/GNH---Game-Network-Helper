//! Two-player IPXWrapper helper probes. Never forwarded to the game.
use std::{
    collections::VecDeque,
    time::{Duration, Instant},
};
const PING: &[u8; 8] = b"G141PING";
const PONG: &[u8; 8] = b"G141PONG";
pub const PERIOD: Duration = Duration::from_secs(1);
#[derive(Default)]
pub struct Meter {
    seq: u64,
    pending: Option<([u8; 24], Instant)>,
    reply: Option<Instant>,
    samples: VecDeque<(Instant, u64)>,
    pub expired: u64,
}
impl Meter {
    pub fn request(&mut self, id: u64, now: Instant) -> [u8; 24] {
        if self.pending.is_some() {
            self.expired += 1;
        }
        self.seq = self.seq.wrapping_add(1);
        let mut b = [0; 24];
        b[..8].copy_from_slice(PING);
        b[8..16].copy_from_slice(&id.to_be_bytes());
        b[16..].copy_from_slice(&self.seq.to_be_bytes());
        self.pending = Some((b, now));
        b
    }
    pub fn control(b: &[u8]) -> bool {
        b.starts_with(PING) || b.starts_with(PONG)
    }
    pub fn receive(&mut self, b: &[u8], id: u64, now: Instant) -> Option<[u8; 24]> {
        let mut msg: [u8; 24] = b.try_into().ok()?;
        if msg.starts_with(PING)
            && msg[8..16] != id.to_be_bytes()
            && self
                .reply
                .is_none_or(|t| now.saturating_duration_since(t) >= Duration::from_millis(400))
        {
            self.reply = Some(now);
            msg[..8].copy_from_slice(PONG);
            return Some(msg);
        }
        if msg.starts_with(PONG) {
            let (request, start) = self.pending?;
            let age = now.saturating_duration_since(start);
            if msg[8..] == request[8..] && age <= PERIOD {
                self.pending = None;
                if self.samples.len() >= 12 {
                    self.samples.pop_front();
                }
                self.samples
                    .push_back((now, (age.as_millis() as u64).max(1)));
            }
        }
        None
    }
    pub fn reset(&mut self) {
        self.pending = None;
        self.samples.clear();
        self.expired = 0;
    }
    pub fn latest(&self, now: Instant) -> Option<u64> {
        self.samples
            .back()
            .filter(|(t, _)| now.saturating_duration_since(*t) < Duration::from_secs(3))
            .map(|(_, v)| *v)
    }
    pub fn report(&self, now: Instant) -> String {
        let v: Vec<_> = self
            .samples
            .iter()
            .filter(|(t, _)| now.saturating_duration_since(*t) < Duration::from_secs(12))
            .map(|(_, v)| *v)
            .collect();
        let jitter = if v.len() > 1 {
            format!(
                "{:.1} ms",
                v.windows(2).map(|p| p[0].abs_diff(p[1])).sum::<u64>() as f64
                    / (v.len() - 1) as f64
            )
        } else {
            "n/a".into()
        };
        format!("IPXWRAPPER RELAY RTT latest={} jitter={} samples={} window=12s expired={} (helper round trip)",self.latest(now).map(|v|format!("{v} ms")).unwrap_or("n/a".into()),jitter,v.len(),self.expired)
    }
}

// Limit the higher Windows timer resolution to a running IPXWrapper session.
pub struct Resolution(bool);
#[cfg(windows)]
#[link(name = "winmm")]
extern "system" {
    fn timeBeginPeriod(ms: u32) -> u32;
    fn timeEndPeriod(ms: u32) -> u32;
}
impl Resolution {
    pub fn start() -> Self {
        #[cfg(windows)]
        {
            Self(unsafe { timeBeginPeriod(1) } == 0)
        }
        #[cfg(not(windows))]
        {
            Self(false)
        }
    }
}
impl Drop for Resolution {
    fn drop(&mut self) {
        if self.0 {
            #[cfg(windows)]
            unsafe {
                timeEndPeriod(1);
            }
        }
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn pair() {
        let mut a = Meter::default();
        let mut b = Meter::default();
        let start = Instant::now();
        for (i, ms) in [30, 40, 25].into_iter().enumerate() {
            let t = start + PERIOD * i as u32;
            let p = a.request(1, t);
            assert!(a.receive(&p, 1, t).is_none());
            let r = b.receive(&p, 2, t).unwrap();
            assert!(b.receive(&p, 2, t).is_none());
            let mut bad = r;
            bad[12] ^= 1;
            a.receive(&bad, 1, t);
            assert!(a.pending.is_some());
            a.receive(&r, 1, t + Duration::from_millis(ms));
            a.receive(&r, 1, t + Duration::from_millis(ms + 1));
        }
        assert_eq!(a.samples.len(), 3);
        assert!(a.report(start + 3 * PERIOD).contains("jitter=12.5 ms"));
        assert_eq!(a.latest(start + 6 * PERIOD), None);
        a.reset();
        assert!(a.samples.is_empty());
    }
    #[test]
    fn stale() {
        let mut a = Meter::default();
        let t = Instant::now();
        let mut p = a.request(5, t);
        p[..8].copy_from_slice(PONG);
        a.request(5, t + PERIOD);
        a.receive(&p, 5, t + PERIOD);
        assert_eq!(a.expired, 1);
        assert!(a.samples.is_empty());
        assert!(!Meter::control(b"GNH-IPX"));
    }
}
