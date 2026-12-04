//! JOIN lobby/game socket isolation and scoped Winsock IAT stub builders.
use std::{collections::HashMap, net::SocketAddr, time::{Duration, Instant}};

struct Flow { source: SocketAddr, port: u16, seen: Instant }
pub struct JoinFlows { flows: HashMap<u32, Flow>, sources: HashMap<(SocketAddr, u16), u32>, next: u32, pruned: Instant }
impl JoinFlows {
    pub fn new(seed: u32) -> Self {
        Self { flows: HashMap::new(), sources: HashMap::new(), next: seed, pruned: Instant::now() }
    }
    pub fn channel(&mut self, source: SocketAddr, port: u16, now: Instant) -> Option<(u32, bool)> {
        if now.saturating_duration_since(self.pruned) >= Duration::from_secs(5) {
            self.flows.retain(|_, flow| now.saturating_duration_since(flow.seen) < Duration::from_secs(120));
            self.sources.retain(|_, channel| self.flows.contains_key(channel));
            self.pruned = now;
        }
        if let Some(&channel) = self.sources.get(&(source, port)) {
            self.flows.get_mut(&channel)?.seen = now;
            return Some((channel, false));
        }
        if self.flows.len() >= 512 || port == 0 { return None; }
        loop {
            self.next = self.next.wrapping_add(1);
            if self.next != 0 && !self.flows.contains_key(&self.next) { break; }
        }
        self.flows.insert(self.next, Flow { source, port, seen: now });
        self.sources.insert((source, port), self.next);
        Some((self.next, true))
    }
    pub fn accepts(&self, channel: u32, port: u16) -> bool {
        self.flows.get(&channel).map(|flow| flow.port == port).unwrap_or(false)
    }
    pub fn destination(&mut self, channel: u32, port: u16, now: Instant) -> Option<SocketAddr> {
        let flow = self.flows.get_mut(&channel)?;
        if flow.port != port { return None; }
        flow.seen = now;
        Some(flow.source)
    }
}

#[derive(Clone, Copy, Debug)]
pub enum Api { Connect, WsaConnect, SendTo, WsaSendTo, Bind }
impl Api {
    fn ptr32(self) -> u8 { match self { Self::Connect | Self::WsaConnect | Self::Bind => 8, Self::SendTo => 20, Self::WsaSendTo => 24 } }
    fn stack64(self) -> Option<u8> { match self { Self::Connect | Self::WsaConnect | Self::Bind => None, Self::SendTo => Some(40), Self::WsaSendTo => Some(48) } }
    fn cleanup32(self) -> u16 { match self { Self::Connect | Self::Bind => 12, Self::WsaConnect => 28, Self::SendTo => 24, Self::WsaSendTo => 36 } }
}
pub struct Stub {
    pub original: usize, pub proxy: usize, pub counters: usize, pub set_last_error: usize,
    pub native_port: u16, pub selected_port: u16,
    pub loopback_passthrough: bool,
}
struct Code { bytes: Vec<u8>, fixes: Vec<(usize, usize)> }
impl Code {
    fn new() -> Self { Self { bytes: Vec::new(), fixes: Vec::new() } }
    fn put(&mut self, b: &[u8]) { self.bytes.extend_from_slice(b); }
    fn imm32(&mut self, v: u32) { self.put(&v.to_le_bytes()); }
    fn imm64(&mut self, v: usize) { self.put(&(v as u64).to_le_bytes()); }
    fn jump(&mut self, condition: Option<u8>, label: usize) {
        if let Some(condition) = condition { self.put(&[0x0f, condition]); } else { self.put(&[0xe9]); }
        self.fixes.push((self.bytes.len(), label)); self.imm32(0);
    }
    fn finish(mut self, labels: &[usize]) -> Vec<u8> {
        for (at, label) in self.fixes {
            self.bytes[at..at+4].copy_from_slice(&((labels[label] as isize - (at+4) as isize) as i32).to_le_bytes());
        }
        self.bytes
    }
}

pub fn build64(api: Api, s: &Stub) -> Vec<u8> {
    // Labels: 0 original, 1 family check, 2 IPv4 route, 3 reject native IPv6.
    let mut c = Code::new(); let mut labels = [0; 4];
    if let Some(offset) = api.stack64() {
        c.put(&[0x83,0x7c,0x24,offset+8,4]); // namelen >= family + port
        c.jump(Some(0x8c),0); // jl original
        c.put(&[0x48,0x8b,0x44,0x24,offset]);
    } else {
        c.put(&[0x41,0x83,0xf8,4]); c.jump(Some(0x8c),0);
        c.put(&[0x48,0x89,0xd0]);
    }
    c.put(&[0x48,0x85,0xc0]); c.jump(Some(0x84),0);
    c.put(&[0x66,0x81,0x78,2]); c.put(&s.native_port.to_be_bytes()); c.jump(Some(0x84),1);
    c.put(&[0x66,0x81,0x78,2]); c.put(&s.selected_port.to_be_bytes()); c.jump(Some(0x85),0);
    labels[1]=c.bytes.len();
    c.put(&[0x66,0x83,0x38,2]); c.jump(Some(0x84),2);
    c.put(&[0x66,0x83,0x38,23]); c.jump(Some(0x84),3); c.jump(None,0);
    labels[2]=c.bytes.len();
    if s.loopback_passthrough { c.put(&[0x80,0x78,4,127]); c.jump(Some(0x84),0); }
    c.put(&[0x49,0xba]); c.imm64(s.counters); c.put(&[0xf0,0x41,0xff,2]);
    if let Some(offset) = api.stack64() {
        c.put(&[0x49,0xba]); c.imm64(s.proxy); c.put(&[0x4c,0x89,0x54,0x24,offset]);
        c.put(&[0xc7,0x44,0x24,offset+8]); c.imm32(16);
    } else {
        c.put(&[0x48,0xba]); c.imm64(s.proxy); c.put(&[0x41,0xb8]); c.imm32(16);
    }
    c.jump(None,0);
    labels[3]=c.bytes.len();
    c.put(&[0x49,0xba]); c.imm64(s.counters+4); c.put(&[0xf0,0x41,0xff,2]);
    // Return a genuine Winsock failure. Never fake completion of overlapped I/O.
    c.put(&[0x48,0x83,0xec,0x28,0xb9]); c.imm32(10051);
    c.put(&[0x48,0xb8]); c.imm64(s.set_last_error); c.put(&[0xff,0xd0,0x48,0x83,0xc4,0x28,0xb8]);
    c.imm32(u32::MAX); c.put(&[0xc3]);
    labels[0]=c.bytes.len(); c.put(&[0x48,0xb8]); c.imm64(s.original); c.put(&[0xff,0xe0]);
    c.finish(&labels)
}

pub fn build32(api: Api, s: &Stub) -> Result<Vec<u8>, String> {
    for address in [s.original,s.proxy,s.counters,s.counters+4,s.set_last_error] {
        if address > u32::MAX as usize { return Err("Lobby x86 hook address exceeds 32-bit address space.".into()); }
    }
    let mut c=Code::new(); let mut labels=[0;4]; let offset=api.ptr32();
    c.put(&[0x83,0x7c,0x24,offset+4,4]); c.jump(Some(0x8c),0);
    c.put(&[0x8b,0x44,0x24,offset,0x85,0xc0]); c.jump(Some(0x84),0);
    c.put(&[0x66,0x81,0x78,2]); c.put(&s.native_port.to_be_bytes()); c.jump(Some(0x84),1);
    c.put(&[0x66,0x81,0x78,2]); c.put(&s.selected_port.to_be_bytes()); c.jump(Some(0x85),0);
    labels[1]=c.bytes.len();
    c.put(&[0x66,0x83,0x38,2]); c.jump(Some(0x84),2);
    c.put(&[0x66,0x83,0x38,23]); c.jump(Some(0x84),3); c.jump(None,0);
    labels[2]=c.bytes.len();
    if s.loopback_passthrough { c.put(&[0x80,0x78,4,127]); c.jump(Some(0x84),0); }
    c.put(&[0xf0,0xff,5]); c.imm32(s.counters as u32);
    c.put(&[0xc7,0x44,0x24,offset]); c.imm32(s.proxy as u32);
    c.put(&[0xc7,0x44,0x24,offset+4]); c.imm32(16); c.jump(None,0);
    labels[3]=c.bytes.len(); c.put(&[0xf0,0xff,5]); c.imm32((s.counters+4) as u32);
    c.put(&[0x68]); c.imm32(10051); c.put(&[0xb8]); c.imm32(s.set_last_error as u32);
    c.put(&[0xff,0xd0,0xb8]); c.imm32(u32::MAX); c.put(&[0xc2]); c.put(&api.cleanup32().to_le_bytes());
    labels[0]=c.bytes.len(); c.put(&[0xb8]); c.imm32(s.original as u32); c.put(&[0xff,0xe0]);
    Ok(c.finish(&labels))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn lobby_and_game_replies_keep_their_own_socket_and_port() {
        let now=Instant::now(); let mut flows=JoinFlows::new(u32::MAX);
        let lobby="127.0.0.1:51818".parse().unwrap(); let game="127.0.0.1:51820".parse().unwrap();
        let (a,_)=flows.channel(lobby,5069,now).unwrap(); let (b,_)=flows.channel(game,5069,now).unwrap();
        assert_ne!(a,0); assert_ne!(a,b);
        assert_eq!(flows.destination(b,5069,now),Some(game));
        assert_eq!(flows.destination(a,5069,now),Some(lobby));
        assert_eq!(flows.channel(lobby,5069,now),Some((a,false)));
        assert_eq!(flows.destination(a,27015,now),None); assert!(!flows.accepts(42,5069));
        assert_eq!(flows.channel(lobby,27015,now).unwrap().1,true);
    }
    #[test] fn expired_browser_routes_do_not_steal_a_new_game_reply() {
        let now=Instant::now(); let mut flows=JoinFlows::new(7); let source="127.0.0.1:22441".parse().unwrap();
        let (old,_)=flows.channel(source,27015,now).unwrap();
        let (new,_)=flows.channel(source,27015,now+Duration::from_secs(121)).unwrap();
        assert_ne!(old,new); assert_eq!(flows.destination(old,27015,now),None);
    }
}
