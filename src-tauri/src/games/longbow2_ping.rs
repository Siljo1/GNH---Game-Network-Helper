//! Passive observations of Longbow 2's native 42-byte 0x3D PING_PACKET.
//! TCP read boundaries are not packet boundaries: retain the last 41 bytes and
//! accept only bounded printable names, player 0..7, tick and reported RTT.
//! A timing sample additionally requires the same player/tick/names in the
//! reverse direction on this TCP channel. Payloads are never modified.
use std::{collections::VecDeque, time::Instant};
use super::longbow2_channel_ping::{ChannelPing, Control};

const SIZE:usize=42;
const TTL:u64=15_000;
#[derive(Clone,Debug,PartialEq,Eq)]
struct Key { player:u8, tick:u32, names:[u8;32] }
struct Ping { key:Key, reported:u32 }
fn parse(bytes:&[u8])->Option<Ping> {
    if bytes.len()!=SIZE || bytes[0]!=0x3d || bytes[1]>=8 { return None; }
    let mut names=[0;32];let mut nonempty=false;
    for (index,field) in [2..18,18..34].into_iter().enumerate() {
        let text=&bytes[field];let end=text.iter().position(|b|*b==0)?;
        if !text[..end].iter().all(|b|(32..=126).contains(b)) { return None; }
        nonempty|=end>0;names[index*16..index*16+end].copy_from_slice(&text[..end]);
    }
    let reported=u32::from_le_bytes(bytes[34..38].try_into().ok()?);
    let tick=u32::from_le_bytes(bytes[38..42].try_into().ok()?);
    if !nonempty || reported>60_000 || tick==0 { return None; }
    Some(Ping{key:Key{player:bytes[1],tick,names},reported})
}
#[derive(Default)]
struct Scanner { bytes:Vec<u8> }
impl Scanner {
    fn push(&mut self,chunk:&[u8])->Vec<Ping> {
        let mut found=Vec::new();
        // Production chunks are <=64 KiB. Bound individual inputs as well so
        // diagnostics cannot retain a large carrier/application message.
        for piece in chunk.chunks(65_536) {
            self.bytes.extend_from_slice(piece);let mut offset=0;
            while offset+SIZE<=self.bytes.len() {
                if let Some(ping)=parse(&self.bytes[offset..offset+SIZE]) { found.push(ping);offset+=SIZE; }
                else { offset+=1; }
            }
            self.bytes.drain(..offset);
        }
        found
    }
}
struct Pending { key:Key, outgoing:bool, observed:u64, complete:bool }
#[derive(Default)]
struct Timing { n:u64, total:u64, min:u64, max:u64, last:u64, updated_at:u64 }
impl Timing {
    fn note(&mut self,ms:u64,now:u64){if self.n==0{self.min=ms;}else{self.min=self.min.min(ms);}self.max=self.max.max(ms);self.last=ms;self.total+=ms;self.n+=1;self.updated_at=now;}
    fn text(&self,now:u64)->String {if self.n==0{"n=0 (no matched samples)".into()}else{let age=now.saturating_sub(self.updated_at);format!("n={} last={} ms min={} ms avg={:.1} ms max={} ms sample-age={} ms {}",self.n,self.last,self.min,self.total as f64/self.n as f64,self.max,age,if age>10_000{"STALE"}else{"fresh"})}}
}
pub struct Diagnostics {
    role:&'static str, channel:u32, started:Instant, outgoing:Scanner, incoming:Scanner,
    pending:VecDeque<Pending>, rtt:Timing, echo:Timing, reported:Option<(u32,u64)>, delivery:ChannelPing,
    tx_bytes:u64,rx_bytes:u64,tx_records:u64,rx_records:u64,duplicates:u64,expired:u64,
    last_report:u64,announced:bool,
}
impl Diagnostics {
    pub fn new(host:bool,channel:u32,seed:u64)->Self {Self{role:if host{"HOST"}else{"JOIN"},channel,started:Instant::now(),outgoing:Scanner::default(),incoming:Scanner::default(),pending:VecDeque::new(),rtt:Timing::default(),echo:Timing::default(),reported:None,delivery:ChannelPing::new(seed),tx_bytes:0,rx_bytes:0,tx_records:0,rx_records:0,duplicates:0,expired:0,last_report:0,announced:false}}
    fn feed(&mut self,outgoing:bool,bytes:&[u8],now:u64){
        if outgoing{self.tx_bytes+=bytes.len() as u64;}else{self.rx_bytes+=bytes.len() as u64;}
        self.delivery.game_bytes(outgoing,bytes.len());
        while self.pending.front().is_some_and(|p|now.saturating_sub(p.observed)>TTL){if !self.pending.pop_front().unwrap().complete{self.expired+=1;}}
        let pings=if outgoing{self.outgoing.push(bytes)}else{self.incoming.push(bytes)};
        for ping in pings {
            if outgoing{self.tx_records+=1;}else{self.rx_records+=1;}self.reported=Some((ping.reported,now));
            if let Some(p)=self.pending.iter_mut().find(|p|p.key==ping.key){
                if p.complete || p.outgoing==outgoing{self.duplicates+=1;continue;}
                let elapsed=now.saturating_sub(p.observed);
                if p.outgoing{self.rtt.note(elapsed,now);}else{self.echo.note(elapsed,now);}p.complete=true;
            }else{
                if self.pending.len()==64{if !self.pending.pop_front().unwrap().complete{self.expired+=1;}}
                self.pending.push_back(Pending{key:ping.key,outgoing,observed:now,complete:false});
            }
        }
    }
    fn report(&self,final_report:bool,now:u64)->Vec<String>{
        let suffix=if final_report{" FINAL"}else{""};
        let reported=self.reported.map(|(n,at)|format!("{n} ms field-age={} ms {} (packet field; may describe an earlier game sample)",now.saturating_sub(at),if now.saturating_sub(at)>10_000{"STALE"}else{"fresh"})).unwrap_or_else(||"not observed".into());
        vec![format!("GNH LONGBOW2 TCP FLOW [{} channel={}{}]: game->GNH={} bytes; GNH->game socket-send={} bytes.",self.role,self.channel,suffix,self.tx_bytes,self.rx_bytes),
            format!("GNH LONGBOW2 NATIVE PING [{} channel={}{}]: game-path RTT [{}]; local-game echo delay [{}]; game-reported={reported}; recognized TX/RX records={}/{} duplicates={} expired/unmatched={}. Passive matched native records; game payloads unchanged. Channel/socket delivery RTT is reported separately.",self.role,self.channel,suffix,self.rtt.text(now),self.echo.text(now),self.tx_records,self.rx_records,self.duplicates,self.expired),
            format!("GNH LONGBOW2 CHANNEL RTT [{} channel={}{}]: {}",self.role,self.channel,suffix,self.delivery.text(now))]
    }
    fn now(&self)->u64{self.started.elapsed().as_millis().min(u64::MAX as u128) as u64}
    pub fn receive_control(&mut self,control:Control)->Option<Control>{self.delivery.receive(control,self.now())}
    pub fn reply_after_write(&mut self)->Option<Control>{self.delivery.reply_after_write(self.now())}
    pub fn tick(&mut self)->(Option<Control>,Vec<String>){
        let now=self.now();let request=self.delivery.poll(now);
        let logs=if now.saturating_sub(self.last_report)>=10_000{self.last_report=now;self.report(false,now)}else{Vec::new()};
        (request,logs)
    }
    pub fn observe(&mut self,outgoing:bool,bytes:&[u8])->Vec<String>{
        let now=self.now();self.feed(outgoing,bytes,now);
        if !self.announced && self.rtt.n+self.echo.n>0{self.last_report=now;self.announced=true;self.report(false,now)}else{Vec::new()}
    }
    pub fn finish(&self)->Vec<String>{self.report(true,self.now())}
}

#[cfg(test)]
mod tests {
    use super::*;
    fn ping(tick:u32)->[u8;SIZE]{let mut b=[0;SIZE];b[0]=0x3d;b[1]=1;b[2..6].copy_from_slice(b"Host");b[18..22].copy_from_slice(b"Join");b[34..38].copy_from_slice(&123_u32.to_le_bytes());b[38..42].copy_from_slice(&tick.to_le_bytes());b}
    #[test]fn every_tcp_split_and_coalesced_records_retain_native_tokens(){
        for split in 0..=SIZE{let b=ping(99);let mut scan=Scanner::default();let mut result=scan.push(&b[..split]);result.extend(scan.push(&b[split..]));assert_eq!(result.len(),1);assert_eq!(result[0].key.tick,99);assert!(scan.bytes.len()<SIZE);}
        let mut scan=Scanner::default();let mut b=vec![5,7,0,9];b.extend(ping(1));b.extend(ping(2));b.extend([5,2,1]);assert_eq!(scan.push(&b).len(),2);
    }
    #[test]fn native_round_trip_and_local_echo_are_distinct_measurements(){
        let mut d=Diagnostics::new(true,7,1234);d.feed(true,&ping(1),100);d.feed(false,&ping(1),157);
        d.feed(false,&ping(2),200);d.feed(true,&ping(2),211);
        assert_eq!(d.rtt.n,1);assert_eq!(d.rtt.last,57);assert_eq!(d.echo.n,1);assert_eq!(d.echo.last,11);assert_eq!(d.reported,Some((123,211)));
        let logs=d.finish().join("\n");assert!(logs.contains("last=57 ms"));assert!(logs.contains("last=11 ms"));assert!(logs.contains("earlier game sample"));
    }
    #[test]fn duplicates_and_different_players_ticks_names_do_not_create_false_pairs(){
        let mut d=Diagnostics::new(false,9,1234);d.feed(true,&ping(1),10);d.feed(true,&ping(1),20);d.feed(false,&ping(2),30);
        let mut other=ping(1);other[1]=2;d.feed(false,&other,40);other=ping(1);other[2]=b'X';d.feed(false,&other,50);
        assert_eq!(d.rtt.n+d.echo.n,0);d.feed(false,&ping(1),60);d.feed(false,&ping(1),70);assert_eq!(d.rtt.n,1);assert_eq!(d.rtt.last,50);
    }
    #[test]fn invalid_records_and_unmatched_expired_tokens_never_report_zero_ping(){
        let mut scan=Scanner::default();for offset in [0,1,2,34]{let mut b=ping(1);if offset==34{b[34..38].fill(255);}else{b[offset]=255;}assert!(scan.push(&b).is_empty());scan=Scanner::default();}
        let mut d=Diagnostics::new(true,1,1234);d.feed(true,&ping(1),1);d.feed(false,&ping(1),TTL+2);assert_eq!(d.rtt.n,0);assert_eq!(d.expired,1);assert!(d.finish()[1].contains("n=0 (no matched samples)"));
    }
    #[test]fn stale_native_values_are_explicit_and_never_renewed_by_flight_payloads(){
        let mut d=Diagnostics::new(true,7,1234);d.feed(true,&ping(1),100);d.feed(false,&ping(1),130);
        d.feed(true,&[1,2,3,4],65_000);let logs=d.report(false,65_010).join("\n");
        assert_eq!(d.rtt.n,1);assert!(logs.contains("sample-age=64880 ms STALE"));
        assert!(logs.contains("field-age=64880 ms STALE"));assert!(logs.contains("last-10s=[n=0 (no fresh samples)]"));
    }
    #[test]fn diagnostics_keep_memory_bounded_and_do_not_change_supplied_payloads(){
        let input=vec![0x3d;200_000];let original=input.clone();let mut d=Diagnostics::new(true,1,1234);d.feed(true,&input,0);assert_eq!(input,original);assert!(d.outgoing.bytes.len()<SIZE);
        for tick in 1..100{d.feed(true,&ping(tick),tick as u64);}assert_eq!(d.pending.len(),64);
    }
}
