//! Ongoing timing of Longbow's established GNH TCP channel.
//!
//! These are helper control frames, never bytes written to the game. A peer
//! acknowledges a byte barrier only after that many native game bytes were
//! successfully written to its local game socket. This includes the carrier,
//! its queues and the remote socket-write delay, but not game-engine processing.
use std::collections::VecDeque;

pub const FRAME_KIND: u8 = 6;
pub const PORT: u16 = 26210;
const MAGIC: &[u8; 8] = b"LB2RTT01";
const INTERVAL: u64 = 5_000;
const TIMEOUT: u64 = 15_000;
const WINDOW: u64 = 10_000;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Control {
    reply: bool,
    nonce: u64,
    through_bytes: u64,
}
impl Control {
    pub fn encode(self) -> Vec<u8> {
        let mut bytes = Vec::with_capacity(28);
        bytes.extend_from_slice(MAGIC);
        bytes.extend_from_slice(&[if self.reply { 2 } else { 1 }, 0, 0, 0]);
        bytes.extend_from_slice(&self.nonce.to_be_bytes());
        bytes.extend_from_slice(&self.through_bytes.to_be_bytes());
        bytes
    }
    pub fn decode(bytes: &[u8]) -> Option<Self> {
        if bytes.len() != 28 || !bytes.starts_with(MAGIC)
            || !matches!(bytes[8], 1 | 2) || bytes[9..12] != [0, 0, 0]
        {
            return None;
        }
        let nonce = u64::from_be_bytes(bytes[12..20].try_into().ok()?);
        let through_bytes = u64::from_be_bytes(bytes[20..28].try_into().ok()?);
        (nonce != 0 && through_bytes != 0).then_some(Self {
            reply: bytes[8] == 2, nonce, through_bytes,
        })
    }
}

struct Pending { control: Control, started: u64 }
struct Sample { at: u64, ms: u64 }

pub struct ChannelPing {
    nonce: u64,
    tx_bytes: u64,
    rx_bytes: u64,
    probed_bytes: u64,
    next_probe: u64,
    pending: Option<Pending>,
    remote: Option<Pending>,
    remote_goal: u64,
    samples: VecDeque<Sample>,
    count: u64,
    total: u64,
    min: u64,
    max: u64,
    last: Option<Sample>,
    requests: u64,
    timeouts: u64,
}
impl ChannelPing {
    /// The caller supplies a new seed for each stream, including reused channel
    /// IDs. A late reply from a previous stream must not become a fresh sample.
    pub fn new(seed: u64) -> Self {
        Self { nonce: seed.max(1), tx_bytes: 0, rx_bytes: 0, probed_bytes: 0,
            next_probe: 0, pending: None, remote: None, remote_goal: 0,
            samples: VecDeque::new(), count: 0, total: 0, min: 0, max: 0,
            last: None, requests: 0, timeouts: 0 }
    }
    pub fn game_bytes(&mut self, outgoing: bool, size: usize) {
        if outgoing { self.tx_bytes = self.tx_bytes.saturating_add(size as u64); }
        else { self.rx_bytes = self.rx_bytes.saturating_add(size as u64); }
    }
    fn expire(&mut self, now: u64) {
        if self.pending.as_ref().is_some_and(|p| now.saturating_sub(p.started) >= TIMEOUT) {
            self.pending = None;
            self.timeouts += 1;
        }
        if self.remote.as_ref().is_some_and(|p| now.saturating_sub(p.started) >= TIMEOUT) {
            self.remote = None;
        }
        while self.samples.front().is_some_and(|s| now.saturating_sub(s.at) > WINDOW) {
            self.samples.pop_front();
        }
    }
    /// Poll on a timer throughout the stream. Require NEW game bytes before
    /// each request so an idle helper connection cannot look like fresh play.
    pub fn poll(&mut self, now: u64) -> Option<Control> {
        self.expire(now);
        if self.pending.is_some() || now < self.next_probe || self.tx_bytes <= self.probed_bytes {
            return None;
        }
        self.nonce = self.nonce.wrapping_add(1).max(1);
        let control = Control { reply: false, nonce: self.nonce, through_bytes: self.tx_bytes };
        self.probed_bytes = self.tx_bytes;
        self.next_probe = now.saturating_add(INTERVAL);
        self.pending = Some(Pending { control, started: now });
        self.requests += 1;
        Some(control)
    }
    pub fn receive(&mut self, control: Control, now: u64) -> Option<Control> {
        self.expire(now);
        if control.reply {
            let Some(pending) = self.pending.as_ref() else { return None; };
            if pending.control.nonce != control.nonce
                || pending.control.through_bytes != control.through_bytes { return None; }
            let ms = now.saturating_sub(pending.started);
            self.pending = None;
            self.min = if self.count == 0 { ms } else { self.min.min(ms) };
            self.max = self.max.max(ms);
            self.count += 1;
            self.total = self.total.saturating_add(ms);
            self.last = Some(Sample { at: now, ms });
            // At most one sample per five seconds; also bound memory if a
            // future caller changes the cadence or supplies a non-monotonic clock.
            if self.samples.len() == 16 { self.samples.pop_front(); }
            self.samples.push_back(Sample { at: now, ms });
            None
        } else {
            // Accept each increasing byte barrier once. No game writes, retries,
            // close commands or recursive replies are generated by this frame.
            if control.through_bytes <= self.remote_goal { return None; }
            self.remote_goal = control.through_bytes;
            self.remote = Some(Pending { control, started: now });
            self.reply_after_write(now)
        }
    }
    pub fn reply_after_write(&mut self, now: u64) -> Option<Control> {
        self.expire(now);
        if self.remote.as_ref().is_some_and(|p| self.rx_bytes >= p.control.through_bytes) {
            let mut reply = self.remote.take()?.control;
            reply.reply = true;
            Some(reply)
        } else { None }
    }
    pub fn text(&self, now: u64) -> String {
        let latest = self.last.as_ref().map(|s| {
            let age = now.saturating_sub(s.at);
            format!("{} ms age={} ms {}", s.ms, age, if age > WINDOW { "STALE" } else { "fresh" })
        }).unwrap_or_else(|| "not measured (both peers need GNH 0.7.123+; waiting for game data and a delivery acknowledgement)".into());
        let recent: Vec<_> = self.samples.iter().filter(|s| now.saturating_sub(s.at) <= WINDOW).collect();
        let window = if recent.is_empty() { "n=0 (no fresh samples)".into() } else {
            format!("n={} min={} ms avg={:.1} ms max={} ms", recent.len(),
                recent.iter().map(|s| s.ms).min().unwrap(),
                recent.iter().map(|s| s.ms).sum::<u64>() as f64 / recent.len() as f64,
                recent.iter().map(|s| s.ms).max().unwrap())
        };
        let total = if self.count == 0 { "n=0".into() } else {
            format!("n={} min={} ms avg={:.1} ms max={} ms", self.count, self.min,
                self.total as f64 / self.count as f64, self.max)
        };
        format!("latest=[{latest}]; last-10s=[{window}]; session=[{total}]; requests={} timeouts={}. ACK follows remote game socket write; excludes game-engine processing. Helper control frames never enter the game.", self.requests, self.timeouts)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn reply(mut c: Control) -> Control { c.reply = true; c }
    #[test]
    fn control_wire_format_rejects_malformed_or_zero_tokens() {
        let mut p = ChannelPing::new(1); p.game_bytes(true, 18);
        let c = p.poll(0).unwrap(); let wire = c.encode();
        assert_eq!(Control::decode(&wire), Some(c));
        assert_eq!(Control::decode(&reply(c).encode()), Some(reply(c)));
        for offset in [0, 8, 9] { let mut bad = wire.clone(); bad[offset] = 9; assert!(Control::decode(&bad).is_none()); }
        for field in [12..20, 20..28] { let mut bad = wire.clone(); bad[field].fill(0); assert!(Control::decode(&bad).is_none()); }
        assert!(Control::decode(&wire[..27]).is_none());
        let mut extra = wire; extra.push(0); assert!(Control::decode(&extra).is_none());
    }
    #[test]
    fn delivery_reply_waits_for_successfully_written_native_bytes() {
        let mut a = ChannelPing::new(1); let mut b = ChannelPing::new(2);
        a.game_bytes(true, 120); let request = a.poll(100).unwrap();
        assert!(b.receive(request, 110).is_none());
        b.game_bytes(false, 119); assert!(b.reply_after_write(125).is_none());
        b.game_bytes(false, 1); let ack = b.reply_after_write(140).unwrap();
        a.receive(ack, 153); assert_eq!(a.last.as_ref().unwrap().ms, 53);
        assert_eq!(b.rx_bytes, 120); assert_eq!(a.tx_bytes, 120);
        assert!(b.receive(request, 154).is_none()); assert!(b.reply_after_write(155).is_none());
    }
    #[test]
    fn new_samples_continue_for_minutes_after_initial_native_pings_stop() {
        let mut a = ChannelPing::new(17); let mut b = ChannelPing::new(29);
        for second in 0..=300 {
            let now = second * 1000;
            a.game_bytes(true, 60); b.game_bytes(false, 60);
            if let Some(request) = a.poll(now) {
                let ack = b.receive(request, now + 12).unwrap(); a.receive(ack, now + 29);
            }
        }
        assert_eq!(a.count, 61); assert_eq!(a.last.as_ref().unwrap().at, 300_029);
        assert!(a.text(301_000).contains("last-10s=[n=2 min=29 ms avg=29.0 ms max=29 ms]"));
        assert!(a.samples.len() <= 16); assert_eq!(a.timeouts, 0);
    }
    #[test]
    fn idle_game_and_old_peer_cannot_look_like_a_live_zero_ping() {
        let mut p = ChannelPing::new(1); assert!(p.poll(0).is_none());
        p.game_bytes(true, 8); p.poll(100).unwrap();
        assert!(p.poll(15_100).is_none()); assert_eq!(p.timeouts, 1);
        assert!(p.poll(120_000).is_none()); assert_eq!(p.count, 0);
        assert!(p.text(120_000).contains("not measured"));
        p.game_bytes(true, 1); let req = p.poll(121_000).unwrap();
        p.receive(reply(req), 121_030); assert_eq!(p.count, 1);
        assert!(p.text(141_000).contains("STALE"));
        assert!(p.text(141_000).contains("last-10s=[n=0 (no fresh samples)]"));
    }
    #[test]
    fn mismatched_duplicate_expired_and_previous_stream_replies_are_ignored() {
        let mut p = ChannelPing::new(1); p.game_bytes(true, 4); let request = p.poll(10).unwrap();
        let mut wrong = reply(request); wrong.nonce += 1; p.receive(wrong, 20);
        wrong = reply(request); wrong.through_bytes += 1; p.receive(wrong, 21); assert_eq!(p.count, 0);
        p.receive(reply(request), 40); p.receive(reply(request), 50); assert_eq!(p.count, 1);
        p.game_bytes(true, 4); let expired = p.poll(5_010).unwrap();
        p.receive(reply(expired), 20_010); assert_eq!(p.count, 1); assert_eq!(p.timeouts, 1);
        let mut reused = ChannelPing::new(999); reused.game_bytes(true, 4); reused.poll(10);
        reused.receive(reply(request), 40); assert_eq!(reused.count, 0);
    }
    #[test]
    fn rolling_window_separates_current_flight_from_initial_lobby_samples() {
        let mut p = ChannelPing::new(1);
        p.game_bytes(true, 4); let req = p.poll(0).unwrap(); p.receive(reply(req), 1_000);
        p.game_bytes(true, 4); let req = p.poll(60_000).unwrap(); p.receive(reply(req), 60_030);
        let log = p.text(61_000);
        assert!(log.contains("last-10s=[n=1 min=30 ms avg=30.0 ms max=30 ms]"));
        assert!(log.contains("session=[n=2 min=30 ms avg=515.0 ms max=1000 ms]"));
    }
    #[test]
    fn a_missing_socket_write_does_not_get_an_ack_even_after_request_expiry() {
        let mut a = ChannelPing::new(1); let mut b = ChannelPing::new(2);
        a.game_bytes(true, 4); let req = a.poll(0).unwrap(); assert!(b.receive(req, 10).is_none());
        b.game_bytes(false, 4); assert!(b.reply_after_write(15_010).is_none());
        assert!(a.receive(reply(req), 15_010).is_none()); assert_eq!(a.count, 0);
    }
}
