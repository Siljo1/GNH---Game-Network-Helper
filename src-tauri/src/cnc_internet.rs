// Two-player C&C. Only locally owned game sockets can enter the tunnel.
// Private peer addresses are RA3 metadata, never OS routes or send targets.
use super::*;

const LOBBY: u16 = 8086;
const RA_TAG:u8 = 0x33; // RA3 1.12
const COOP_TAG:u8 = 0x35; // RA3 1.9
const ZH_TAG:u8 = 0x37; // paired-address GNH LAN build
const HEADER:usize = 5;
const RA_HEADER:usize = HEADER + 4;

fn private_identity(ip:Ipv4Addr)->bool {
    ip.is_private() && !matches!(ip.octets()[3],0|255)
}

fn ra_identity(local:Ipv4Addr, peer:Ipv4Addr, host:bool)->Ipv4Addr {
    // Different sites may share a private address. Never present the game with itself.
    if private_identity(peer) && peer!=local { return peer; }
    Ipv4Addr::new(198,18,0,if host {2} else {1})
}

fn wire_header(ra:bool)->usize { if ra {RA_HEADER} else {HEADER} }

fn parse_frame(ra:bool, port:u16, data:&[u8])->Option<(u16,Ipv4Addr)> {
    if data.len()<=wire_header(ra) || data.len()>DIRECT_GAME_MAX_PAYLOAD
        || data[3..5]!=port.to_be_bytes() {return None}
    if (ra && !matches!(data[0],RA_TAG|COOP_TAG)) || (!ra && data[0]!=ZH_TAG) {return None}
    let src=u16::from_be_bytes([data[1],data[2]]);
    if !expected_pair(ra,src,port) {return None}
    let peer=if ra {Ipv4Addr::new(data[5],data[6],data[7],data[8])} else {Ipv4Addr::UNSPECIFIED};
    if !peer.is_unspecified() && !private_identity(peer) {return None}
    Some((src,peer))
}


const RA_PORTS: &[u16] = &[LOBBY, 8094, 8095];
const ZH_PORTS: &[u16] = &[LOBBY, 8088];

#[derive(Debug,PartialEq,Eq)]
enum ReadResult {
    Forward(usize),
    Local,
}

pub(super) struct Link {
    ra: bool,

    ra_coop:bool,
    ra_local:Ipv4Addr,
    ra_peer:Option<Ipv4Addr>,
    // Local SAGE player slots never share a socket with an Internet peer.
    ra_self:Vec<(u16,UdpSocket)>,
    ra_local_tx:[u64;2],
    ra_local_fail:u64,
    peers: Vec<(u16, UdpSocket)>,
    zh_invalid:bool,
    ra_repeats: Vec<UdpSocket>,
    zh_observed: Vec<SocketAddrV4>,
    zh_game:Option<Ipv4Addr>,

    direct: Vec<(u16,UdpSocket)>,

    endpoints: Vec<SocketAddrV4>,
    cursor: usize,
    last_advert: Option<(Instant,Vec<u8>)>,
    ignored:u64,
    last_ignored:Option<(SocketAddrV4,u16)>,
}

const BASE:u16=40000;

fn expected_pair(ra:bool,src:u16,dst:u16)->bool {
    matches!((ra,src,dst),(_,8086,8086)|(true,8094,8095)|(true,8095,8094)|(false,8088,8088))
}

// Measure new traffic on 8088 for this game socket. Lifetime totals from an
// earlier match, control messages and lobby advertisements are insufficient.
#[derive(Default)]
struct ZhMatch {
    start:Option<Instant>,
    before:[u64;2],
    seen:[Option<Instant>;2],
}
impl ZhMatch {
    fn sample(&mut self,active:bool,flow:[u64;4],now:Instant) {
        let current=[flow[2],flow[3]];
        if !active {
            *self=Self::default();
        } else if self.start.is_none() {
            self.start=Some(now);
        } else {
            for i in 0..2 {
                if current[i]>self.before[i] {self.seen[i]=Some(now)}
            }
        }
        self.before=current;
    }
    fn label(&self,now:Instant)->Option<&'static str>{
        let start=self.start?;
        let recent=self.seen.map(|t|t.is_some_and(|t|now.saturating_duration_since(t)<Duration::from_secs(8)));
        if recent==[true,true] {Some("GNH game traffic in both directions · UDP 8088")}
        else if now.saturating_duration_since(start)<Duration::from_secs(8) {None}
        else {Some("No two-way GNH game traffic · UDP 8088")}
    }
}

fn zh_label(local:u8,remote:Option<u8>,host:bool)->String {
    match (local,remote) {
        (2,_)=>"Unexpected game address on this PC".into(),
        (_,Some(2))=>"Unexpected game address on the other PC".into(),
        (1,Some(1)) if host=>"Network · Create a game".into(),
        (1,Some(1))=>"Network · Select the host in the LAN list".into(),
        (1,_)=>"Waiting for the other PC to open Network".into(),
        _=>"Open Network in ZHR".into(),
    }
}

fn proxy_addr(native:u16)->SocketAddrV4 {
    let offset=if native==LOBBY {0} else {1+native-8088};
    SocketAddrV4::new(Ipv4Addr::LOCALHOST,BASE+offset)
}

pub(super) fn open(ra: bool) -> Result<Link,String> {
    let mut peers=Vec::new();
    if ra {
        // Use the existing Generals profile's application-facing port map.
        // 8087-8093 discovery repeats are not separate player channels.
        for &port in RA_PORTS {
            peers.push((port,local_socket(proxy_addr(port))?));
        }
    }
    Ok(Link { ra, ra_coop:false, ra_local:Ipv4Addr::UNSPECIFIED, ra_peer:None, ra_self:Vec::new(), ra_local_tx:[0;2], ra_local_fail:0, peers, ra_repeats:Vec::new(), zh_observed:Vec::new(), zh_game:None, zh_invalid:false, direct:Vec::new(), endpoints:Vec::new(), cursor:0, last_advert:None, ignored:0, last_ignored:None })
}

fn local_socket(addr:SocketAddrV4)->Result<UdpSocket,String> {
    let socket=UdpSocket::bind(addr).map_err(|e|format!("C&C bind {addr}: {e}"))?;
    socket.set_nonblocking(true).map_err(|e|e.to_string())?;
    Ok(socket)
}

impl Link {
    // Separate the local input port from the source presented to the game.
    // The existing Generals transport decodes a different player on each PC.
    fn init_ra_local(&mut self, local:Ipv4Addr)->Result<(),String> {
        self.ra_local=if private_identity(local) {local} else {Ipv4Addr::UNSPECIFIED};
        // Native captures only show 8094 <-> 8095 between machines.
        // Match the source identity of a local player's own game slot when
        // the launcher sends same-port traffic to the loopback proxy.
        let local_id=if self.ra_local.is_unspecified() {Ipv4Addr::new(198,18,0,3)} else {self.ra_local};
        for port in [8094,8095] {
            let addr=cnc_generals_encoded_peer_source(local_id,port).ok_or("Unsupported RA3 local port")?;
            self.ra_self.push((port,local_socket(addr)?));
        }
        for port in 8088..=8093 {
            self.ra_repeats.push(local_socket(proxy_addr(port))?);
        }
        Ok(())
    }
    fn select_ra_peer(&mut self, peer:Ipv4Addr, host:bool)->Result<bool,String> {
        let remote=ra_identity(self.ra_local,peer,host);
        if self.ra_peer==Some(remote) {return Ok(false)}
        if self.ra_peer.is_some() {
            return Err("RA3 peer changed. Restart the private room before switching players.".into());
        }
        let mut sources=Vec::new();
        for &port in RA_PORTS {
            let addr=cnc_generals_encoded_peer_source(remote,port).ok_or("Unsupported RA3 peer port")?;
            sources.push((port,local_socket(addr)?));
        }
        self.direct=sources;
        self.cursor=0;
        self.ra_peer=Some(remote);
        Ok(true)
    }
    fn tag(&self)->u8 { if !self.ra { ZH_TAG } else if self.ra_coop { COOP_TAG } else { RA_TAG } }
    fn valid(&self, port:u16)->bool { self.peers.iter().any(|(p,_)|*p==port) }

    #[cfg(windows)]
    fn refresh(&mut self, exe:&std::path::Path, app:&AppHandle, c:&Arc<Mutex<BridgeCounters>>) -> Result<(),String> {
        let observed=games::local_udp_target::cnc_endpoints(self.ra,exe);
        if self.ra {
            // A physical address must never replace one of the three fixed
            // proxies or cause GNH to claim it carried a native LAN match.
            if let Some(ep)=observed.iter().find(|ep|*ep.ip()!=Ipv4Addr::LOCALHOST) {
                return Err(format!("RA3 route inactive: the selected game opened {ep} outside loopback. GNH stopped this tunnel. Close RA3 and launch both games from GNH."));
            }
            if self.endpoints!=observed {
                self.endpoints=observed;
                self.last_advert=None;
                emit_bridge(app,c,"status",format!("RA3 game sockets: {:?}. UDP 8086 -> 40000, 8094 -> 40007, 8095 -> 40008.",self.endpoints));
            }
            return Ok(());
        }
        if observed!=self.zh_observed {
            emit_bridge(app,c,"status",format!("ZHR process IPv4 UDP sockets: {observed:?}. Forwarding only 8086 and 8088."));
            self.zh_observed=observed.clone();
        }
        if self.set_zh_endpoints(observed) && self.zh_invalid {
            emit_bridge(app,c,"warning","ZHR 165 unexpected UDP address. Forwarding paused. Check the game build and HOST/JOIN roles.".into());
        }
        Ok(())
    }

    #[cfg(any(windows,test))]
    pub(super) fn init_zh_peer(&mut self,host:bool)->Result<(),String> {
        if self.ra {return Err("Expected ZHR profile.".into())}
        self.peers=crate::zhr_options::reserve(host)?;
        self.zh_game=Some(crate::zhr_options::addresses(host).0);
        Ok(())
    }

    fn set_zh_endpoints(&mut self,observed:Vec<SocketAddrV4>)->bool {
        let next:Vec<_>=observed.into_iter().filter(|ep|ZH_PORTS.contains(&ep.port())).collect();
        let invalid=next.iter().any(|ep|Some(*ep.ip())!=self.zh_game);
        if self.zh_invalid==invalid && (self.endpoints==next || invalid) {return false}
        self.zh_invalid=invalid;
        self.endpoints=if invalid {Vec::new()} else {next};
        self.cursor=0;
        self.last_advert=None;
        true
    }

    fn zh_state(&self)->u8 {
        if self.zh_invalid {2} else if self.endpoints.is_empty() {0} else {1}
    }

    fn destination(&self,port:u16)->Option<SocketAddrV4> {
        let mut matches=self.endpoints.iter().filter(|ep|ep.port()==port);
        let first=*matches.next()?;
        if matches.next().is_some() {None} else {Some(first)}
    }

    fn read(&mut self, wire:&mut [u8])->Result<Option<ReadResult>,String> {
        if self.peers.is_empty() || self.endpoints.is_empty() {return Ok(None)}
        if self.ra {
            for socket in &self.ra_repeats {
                // Bounded work per pass, no forwarding of fan-out copies.
                for _ in 0..4 {
                    if socket.recv_from(wire).is_err() {break}
                }
            }
        }
        let count=self.peers.len()+self.direct.len();
        for _ in 0..count {
            let slot=self.cursor;
            self.cursor=(slot+1)%count;
            let (dst,socket)=if slot>=self.peers.len() {
                let (p,s)=&self.direct[slot-self.peers.len()];
                (*p,s)
            } else {
                let (p,s)=&self.peers[slot];
                (*p,s)
            };
            // Leave initial match packets queued in the OS until the game
            // socket table catches up to the lobby -> gameplay transition.
            let source_port=match dst {8094=>8095,8095=>8094,_=>dst};
            if self.destination(source_port).is_none() && !(self.ra && matches!(dst,8094|8095)
                && self.destination(dst).is_some()) {continue}
            let header=wire_header(self.ra);
            let (length,source)=match socket.recv_from(&mut wire[header..]) {
                Ok((length,SocketAddr::V4(addr)))=>(length,addr),
                Ok(_)=>continue,
                Err(e) if matches!(e.kind(),std::io::ErrorKind::WouldBlock | std::io::ErrorKind::ConnectionReset)=>continue,
                Err(e) if e.raw_os_error()==Some(10040)=>continue,
                Err(e)=>return Err(e.to_string()),
            };
            // Reject other LAN machines, unrelated listeners and our own
            // relayed traffic. No packet can select a target on the LAN.
            let owned=length>0
                && self.valid(source.port()) && self.destination(source.port())==Some(source);
            // Only a datagram from the verified local game on its ordinary
            // input proxy can be a self-send. Never reflect a network frame.
            if owned && self.ra && slot<self.peers.len() && source.ip().is_loopback()
                && matches!(dst,8094|8095) && source.port()==dst {
                let (_,sender)=self.ra_self.iter().find(|(port,_)|*port==dst)
                    .ok_or("RA3 local player endpoint missing")?;
                match sender.send_to(&wire[header..header+length],source) {
                    Ok(n) if n==length=>self.ra_local_tx[usize::from(dst==8095)]+=1,
                    _=>self.ra_local_fail+=1,
                }
                return Ok(Some(ReadResult::Local))
            }
            if !owned || length>DIRECT_GAME_MAX_PAYLOAD-header || !expected_pair(self.ra,source.port(),dst) {
                if source.ip().is_loopback() {
                    self.ignored+=1;
                    self.last_ignored=Some((source,dst));
                }
                continue
            }
            if source.port()==LOBBY && dst==LOBBY {
                let bytes=&wire[header..header+length];
                if self.last_advert.as_ref().is_some_and(|(time,old)|
                    time.elapsed()<Duration::from_millis(20) && old.as_slice()==bytes) {continue}
                self.last_advert=Some((Instant::now(),bytes.to_vec()));
            }
            wire[0]=self.tag();
            wire[1..3].copy_from_slice(&source.port().to_be_bytes());
            wire[3..5].copy_from_slice(&dst.to_be_bytes());
            if self.ra {wire[HEADER..RA_HEADER].copy_from_slice(&self.ra_local.octets());}
            return Ok(Some(ReadResult::Forward(header+length)));
        }
        Ok(None)
    }

    fn deliver(&self,wire:&[u8])->Result<(),String> {
        if wire.len()<=wire_header(self.ra) {return Err("short C&C frame".into())}
        let dst=u16::from_be_bytes([wire[3],wire[4]]);
        let (src,_)=parse_frame(self.ra,dst,wire).ok_or("invalid C&C game frame")?;
        if wire[0]!=self.tag() {return Err("mismatched C&C game build".into())}
        if self.peers.is_empty() {return Err("waiting for local game sockets".into())}
        if !self.valid(dst) || !expected_pair(self.ra,src,dst) {return Err("unexpected C&C port pair".into())}
        let target=self.destination(dst).ok_or_else(||format!("no unique local game listener on UDP {dst}"))?;
        let sources=if self.ra {&self.direct} else {&self.peers};
        let (_,sender)=sources.iter().find(|(p,_)|*p==src).ok_or("unexpected source port")?;
        let sent=if self.ra {sender.send_to(&wire[wire_header(self.ra)..],target)}
            else if sender.peer_addr().ok()==Some(SocketAddr::V4(target)) {sender.send(&wire[HEADER..])}
            else {return Err("ZHR game endpoint changed".into())};
        let n=sent.map_err(|e|format!("local peer UDP {src} -> {target}: {e}"))?;
        if n!=wire.len()-wire_header(self.ra) {return Err("short local UDP send".into())}
        Ok(())
    }
}
#[cfg(windows)]
pub(super) fn start(link:Link,app:AppHandle,c:Arc<Mutex<BridgeCounters>>,stop:Arc<AtomicBool>,
    cfg:AppConfig,lane:Option<GnhP2pLane>)->JoinHandle<()>{
    std::thread::spawn(move || {
        let result=run(link,&app,&c,&stop,&cfg,lane.as_ref());
        if let Err(e)=result {
            stop.store(true,Ordering::SeqCst);
            emit_bridge(&app,&c,"error",format!("C&C Internet: {e}"));
        }
    })
}
#[cfg(not(windows))]
pub(super) fn start(_:Link,_:AppHandle,_:Arc<Mutex<BridgeCounters>>,_:Arc<AtomicBool>,
    _:AppConfig,_:Option<GnhP2pLane>)->JoinHandle<()>{unreachable!()}

#[cfg(windows)]
fn run(mut link:Link,app:&AppHandle,c:&Arc<Mutex<BridgeCounters>>,stop:&AtomicBool,
    cfg:&AppConfig,lane:Option<&GnhP2pLane>)->Result<(),String>{
    let host=cfg.direct_role.trim().eq_ignore_ascii_case("host");
    let exe=PathBuf::from(cfg.direct_game_executables.get(&cfg.direct_profile).map(String::as_str).unwrap_or(""));
    let mut refresh=Instant::now()-Duration::from_secs(2);
    let mut warning=Instant::now();
    let mode=if host {"direct-udp-host"} else {"direct-udp-join"};
    let (tx,rx)=if host {(DIRECT_GAME_HOST_TO_CLIENT,DIRECT_GAME_CLIENT_TO_HOST)}
        else {(DIRECT_GAME_CLIENT_TO_HOST,DIRECT_GAME_HOST_TO_CLIENT)};
    let target=resolve_udp_target(&cfg.udp_relay_host,cfg.udp_relay_port)?;
    let socket=UdpSocket::bind("0.0.0.0:0").map_err(|e|e.to_string())?;
    socket.connect(target).map_err(|e|e.to_string())?;
    socket.set_nonblocking(true).map_err(|e|e.to_string())?;
    if link.ra {
        let local=match socket.local_addr().map_err(|e|e.to_string())?.ip() {
            std::net::IpAddr::V4(ip)=>ip,
            _=>Ipv4Addr::UNSPECIFIED,
        };
        let (_,_,coop)=games::profiles::red_alert3::files(&exe)?;
        link.ra_coop=coop;
        link.init_ra_local(local)?;
        emit_bridge(app,c,"status",format!("RA3 165 local identity {}. Waiting for the other player's lobby address. Both PCs require 0.7.165.",link.ra_local));
    }
    let client=make_udp_client_id();
    let control=|kind:&str|udp_control_message(kind,&cfg.room_code,&cfg.game_name,&client,mode);
    let mut channel=make_direct_channel_id();
    // Only local RA3 traffic may use the full UDP payload size. Keep the
    // existing frame size limit on every cross-machine path.
    let mut wire=vec![0u8;65536];
    let mut buf=vec![0u8;65536];
    let mut registered=false;
    let mut last=Instant::now()-Duration::from_secs(5);
    let mut flow=[0u64;4];
    let mut report=Instant::now();
    let mut ack=Instant::now();
    let mut last_peers=0;
    let mut failures=HashSet::new();
    let mut relay_game=[0u64;2];
    let mut rejected=0u64;
    let mut first_local=false;
    let mut first_game=[false;2];
    let mut match_started:Option<Instant>=None;
    let mut last_state="";
    let mut zh_remote:Option<(u8,Instant)>=None;
    let mut zh_sent=None;
    let mut zh_next=Instant::now();
    let mut zh_display=String::new();
    let mut zh_match=ZhMatch::default();
    if !link.ra {
        let (game,peer)=crate::zhr_options::addresses(host);
        emit_bridge(app,c,"status",format!("ZHR 165 expecting GNH-LAN64.exe on {game}. Local GNH peer {peer} UDP 8086/8088. Two players only."));
    }
    let mut zh_check=Instant::now();
    let mut expired_after_close=0u64;
    let mut ignored=0;
    let mut last_local=([0u64;2],0u64);
    // The supplied LAN captures declare 476 bytes for RA3 discovery and 477
    // for ZHR. Record lengths only. Never reject a different build's payload.
    let advert_size=if link.ra {476}else{477};
    let mut other_lobby=[0u64;2];
    let mut last_other=[0usize;2];
    let mut pending_game:std::collections::VecDeque<(Instant,u32,Vec<u8>)>=std::collections::VecDeque::new();
    let mut pending_lobby:Option<(Instant,u32,Vec<u8>)>=None;
    emit_bridge(app,c,"status","C&C transport ready. Waiting for the selected game. P2P first, relay on standby.".into());
    while !stop.load(Ordering::SeqCst){
        if ack.elapsed()>Duration::from_secs(24){ last=Instant::now(); ack=last; let _=socket.send(&control("register")); }
        if last.elapsed()>=Duration::from_secs(if registered {3}else{2}){
            let _=socket.send(&control(if registered {"keepalive"} else {"register"}));
            last=Instant::now();
        }
        let poll_ms=if !pending_game.is_empty() || (link.destination(LOBBY).is_some() && match_started.is_none()) {100} else {350};
        if refresh.elapsed()>=Duration::from_millis(poll_ms) {
            if let Err(problem)=link.refresh(&exe,app,c) {
                let _=socket.send(&control("unregister"));
                return Err(problem);
            }
            if !link.ra {
                if link.destination(8088).is_none() && match_started.take().is_some() {
                    last_state="";
                    pending_game.clear();
                    first_game=[false;2];
                    zh_match=ZhMatch::default();
                }
                if link.zh_invalid {
                    pending_game.clear();
                    pending_lobby=None;
                }
            }
            if match_started.is_none() && link.endpoints.iter().any(|ep|ep.port()!=LOBBY) {
                match_started=Some(Instant::now());
            }
            if link.destination(LOBBY).is_some() {
                if let Some((at,ch,packet))=pending_lobby.take() {
                    if at.elapsed()<Duration::from_secs(3) && link.deliver(&packet).is_ok() {
                        if host {channel=ch;}
                        flow[1]+=1;
                        bump(c,|b|{b.relay_rx+=1;b.injected+=1;});
                    }
                }
            }
            // Drain in order; an expired frame must not cross into a later match.
            for _ in 0..pending_game.len() {
                let Some((at,ch,packet))=pending_game.pop_front() else { break };
                let dst=u16::from_be_bytes([packet[3],packet[4]]);
                if at.elapsed()>=Duration::from_secs(2) {
                    if link.ra && match_started.is_some() && link.destination(dst).is_none() {
                        expired_after_close+=1;
                    }
                    rejected+=1;
                    bump(c,|b|b.dropped+=1);
                } else if link.destination(dst).is_none() {
                    pending_game.push_back((at,ch,packet));
                } else if link.deliver(&packet).is_ok() {
                    if host {channel=ch;}
                    flow[3]+=1;
                    bump(c,|b|{b.relay_rx+=1;b.injected+=1;});
                } else {
                    rejected+=1;
                    bump(c,|b|b.dropped+=1);
                }
            }
            refresh=Instant::now();
        }
        // The other helper only announces route readiness. Never accept its
        // address as the local Direct IP, and never deliver control to the game.
        if !link.ra && registered && Instant::now()>=zh_check {
            zh_check=Instant::now()+Duration::from_millis(100);
            let state=link.zh_state();
            if last_peers==2 {
                if zh_sent!=Some(state) || Instant::now()>=zh_next {
                    let msg=encode_direct_game_datagram(tx,channel,LOBBY,&[0x36,2,state]);
                    if !lane.is_some_and(|p|p.send_direct_game_unreliable(&msg)) {let _=socket.send(&msg);}
                    zh_sent=Some(state);
                    zh_next=Instant::now()+Duration::from_secs(2);
                }
            } else {
                zh_sent=None;
                zh_remote=None;
            }
            let other=zh_remote.filter(|(_,when)|when.elapsed()<Duration::from_secs(8)).map(|(s,_)|s);
            let now=Instant::now();
            zh_match.sample(link.destination(8088).is_some() && other==Some(1),flow,now);
            let display=zh_match.label(now).map(str::to_owned).unwrap_or_else(||zh_label(state,other,host));
            if display!=zh_display {
                emit_bridge(app,c,"zhr-path",format!("{}|{display}",cfg.room_code));
                zh_display=display;
            }
        }
        if warning.elapsed()>=Duration::from_secs(20) && flow[0]==0 && (link.ra || link.zh_state()!=2) {
            let text=if link.destination(LOBBY).is_none() {
                "Waiting for the game on UDP 8086. Open Multiplayer > Network."
            } else {
                if !link.ra {"ZHR received no game datagrams on the GNH loopback address. Check the patch and roles on both PCs."}
                else {"No local C&C broadcast received. Check that the LAN browser is open and both programs use the same Windows account."}
            };
            emit_bridge(app,c,"status",text.into());
            warning=Instant::now();
        }
        let mut busy=false;
        for _ in 0..64 {
            let Some(result)=link.read(&mut wire)? else {break};
            busy=true;
            let ReadResult::Forward(n)=result else {continue};
            let port=u16::from_be_bytes([wire[3],wire[4]]);
            if port==LOBBY && n-wire_header(link.ra)!=advert_size {
                other_lobby[0]+=1;
                last_other[0]=n-wire_header(link.ra);
            }
            let data=encode_direct_game_datagram(tx,channel,port,&wire[..n]);
            bump(c,|b|{b.cap_packets+=1;b.cap_bytes+=n as u64;});
            let direct=lane.is_some_and(|p|p.send_direct_game_unreliable(&data));
            if direct || socket.send(&data).is_ok(){
                if !direct && port!=LOBBY {relay_game[0]+=1;}
                bump(c,|b|b.relay_tx+=1);
                if port!=LOBBY && !first_game[0] {
                    first_game[0]=true;
                    emit_bridge(app,c,"status",format!("C&C 165 first game TX UDP {} -> {port} via {}",u16::from_be_bytes([wire[1],wire[2]]),if direct {"P2P"}else{"backup relay"}));
                }
                flow[if wire[1..3]==8086u16.to_be_bytes(){0}else{2}]+=1;
            }else{bump(c,|b|b.dropped+=1);}
        }
        for _ in 0..128 {
            let frame=lane.and_then(|p|p.try_recv());
            let backup=frame.is_none();
            let received=if let Some(packet)=frame {
                if packet.len()>buf.len() {continue}
                buf[..packet.len()].copy_from_slice(&packet);
                Ok(packet.len())
            } else {socket.recv(&mut buf)};
            let n=match received {
                Ok(n)=>n,
                Err(e) if e.kind()==std::io::ErrorKind::WouldBlock=>break,
                Err(e) if e.kind()==std::io::ErrorKind::ConnectionReset=>break,
                Err(e)=>return Err(e.to_string()),
            };
            busy=true;
            if let Some((kind,remote_channel,port,_,body))=decode_direct_game_datagram(&buf[..n]){
                if kind!=rx {continue}
                if !link.ra && port==LOBBY && body.len()==3 && body[..2]==[0x36,1] && body[2]<=2 {
                    if host {channel=remote_channel;}
                    zh_remote=Some((body[2],Instant::now()));
                    continue;
                }
                let Some((_,remote))=parse_frame(link.ra,port,body) else {
                    if failures.insert("frame-version".to_string()) {
                        emit_bridge(app,c,"warning","Unexpected C&C frame. Check that both players use GNH 0.7.165 and the same game.".into());
                    }
                    continue;
                };
                if link.ra && body[0]!=link.tag() {
                    let _=socket.send(&control("unregister"));
                    return Err("RA3 version mismatch. Select RA3Coop.exe (1.9) on both PCs or RA3.exe (1.12) on both PCs.".into())
                }
                if !link.ra && link.zh_state()==2 {continue}
                if link.ra && link.select_ra_peer(remote,host)? {
                    emit_bridge(app,c,"status",format!("RA3 165 peer {} on UDP 8086, 8094 and 8095. Local delivery stays on loopback.",link.ra_peer.unwrap()));
                }
                if port==LOBBY && body.len()-wire_header(link.ra)!=advert_size {
                    other_lobby[1]+=1;
                    last_other[1]=body.len()-wire_header(link.ra);
                }
                if backup && port!=LOBBY {relay_game[1]+=1;}
                if port!=LOBBY && !first_game[1] {
                    first_game[1]=true;
                    emit_bridge(app,c,"status",format!("C&C 165 first game RX UDP {} -> {port} via {}",u16::from_be_bytes([body[1],body[2]]),if backup {"backup relay"}else{"P2P"}));
                }
                // Keep only the newest short-lived advertisement while the game starts.
                if port==LOBBY && link.destination(LOBBY).is_none() {
                    pending_lobby=Some((Instant::now(),remote_channel,body.to_vec()));
                    continue;
                }
                if port!=LOBBY && link.destination(port).is_none() {
                    if pending_game.len()>=128 {
                        pending_game.pop_front();
                        rejected+=1;
                        bump(c,|b|b.dropped+=1);
                    }
                    pending_game.push_back((Instant::now(),remote_channel,body.to_vec()));
                    continue;
                }
                if let Err(problem)=link.deliver(body) {
                    rejected+=1;
                    if failures.insert(problem.clone()) {
                        emit_bridge(app,c,"status",format!("C&C received UDP {port}, local delivery failed: {problem}"));
                    }
                    bump(c,|b|b.dropped+=1);
                } else {
                    if !first_local {
                        emit_bridge(app,c,"status","C&C first local UDP send succeeded. Verify gameplay in C&C P2P before confirming the match.".into());
                        first_local=true;
                    }
                    if host { channel=remote_channel; }
                    bump(c,|b|{b.relay_rx+=1;b.injected+=1;});
                    flow[if body[1..3]==8086u16.to_be_bytes(){1}else{3}]+=1;
                }
            }else if let Ok(msg)=serde_json::from_slice::<Value>(&buf[..n]){
                match msg["type"].as_str().unwrap_or("") {
                    "registered"|"udp-room-info"=>{
                        ack=Instant::now();
                        if let Some(peers)=msg["peers"].as_u64(){
                            if peers>2 {let _=socket.send(&control("unregister"));return Err("Use a private room with one HOST and one JOIN.".into())}
                            if last_peers!=peers {
                                emit_bridge(app,c,"status",format!("Direct UDP data peers={peers}."));
                                last_peers=peers;
                            }
                            bump(c,|b|b.peers=peers);
                        }
                        if !registered && msg["type"]=="registered" {
                            registered=true;
                            let message=if link.ra {"Direct IP UDP tunnel registered. C&C Internet LAN ready for two players."}
                                else {"Direct IP UDP tunnel registered. Waiting for GNH-LAN64 game sockets."};
                            emit_bridge(app,c,"connected",message.into());
                        }
                    }
                    "error"=>{
                        let reason=msg["message"].as_str().unwrap_or("relay error");
                        if reason=="not-registered"{registered=false;last_peers=0;bump(c,|b|b.peers=0);}else{return Err(reason.into())}
                    }
                    _=>{}
                }
            }
        }
        if report.elapsed()>=Duration::from_secs(10){
            if flow[0]>0 && flow[1]>0 && flow[2]==0 && flow[3]==0 {
                emit_bridge(app,c,"status",format!("C&C lobby only. UDP 8086 frames other than {advert_size} bytes TX/RX {}/{} (last sizes {}/{}). Game sockets {:?}",other_lobby[0],other_lobby[1],last_other[0],last_other[1],link.endpoints));
            }
            if link.ra && last_local!=(link.ra_local_tx,link.ra_local_fail) {
                last_local=(link.ra_local_tx,link.ra_local_fail);
                emit_bridge(app,c,"status",format!("RA3 LOCAL 8094={} 8095={} failed={} (excluded from P2P/relay totals)",link.ra_local_tx[0],link.ra_local_tx[1],link.ra_local_fail));
            }
            if ignored!=link.ignored {
                ignored=link.ignored;
                emit_bridge(app,c,"status",format!("C&C ignored local datagrams {ignored}, last source and destination port {:?}. Check game listener ownership.",link.last_ignored));
            }
            emit_bridge(app,c,"status",format!("C&C FLOW lobby TX/RX {}/{} gameplay TX/RX {}/{} | backup relay gameplay TX/RX {}/{} | local delivery failures {rejected}",flow[0],flow[1],flow[2],flow[3],relay_game[0],relay_game[1]));
            if match_started.is_some_and(|at|at.elapsed()>=Duration::from_secs(8)) {
                let state=if !link.ra {
                    zh_match.label(Instant::now()).unwrap_or("Waiting for ZHR game traffic.")
                } else if flow[2]==0 || flow[3]==0 {"C&C gameplay unconfirmed: missing traffic in at least one direction. Check for native LAN bypass."}
                    else if relay_game==[0,0] {"C&C gameplay observed in both directions via direct P2P. Check endpoint type for WAN."}
                    else {"C&C gameplay observed in both directions. Backup relay used during this session."};
                if state!=last_state { emit_bridge(app,c,"status",state.into()); last_state=state; }
            }
            report=Instant::now();
        }
        if !busy {std::thread::sleep(Duration::from_millis(1));}
    }
    let title=if link.ra {"RA3"}else{"ZHR"};
    if link.ra {
        emit_bridge(app,c,"status",format!("RA3 LOCAL FINAL 8094={} 8095={} failed={} | remote frames expired without game listener={expired_after_close}",link.ra_local_tx[0],link.ra_local_tx[1],link.ra_local_fail));
    }
    if link.ignored!=0 {
        emit_bridge(app,c,"status",format!("{title} ignored {} local datagrams. Last source and destination port {:?}.",link.ignored,link.last_ignored));
    }
    emit_bridge(app,c,"status",format!("{title} gameplay FINAL TX/RX {}/{} | relay TX/RX {}/{} | delivery failures {rejected}",flow[2],flow[3],relay_game[0],relay_game[1]));
    let _=socket.send(&control("unregister"));
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn zhr_164_match_counts_are_per_socket() {
        let now=Instant::now();
        let mut m=ZhMatch::default();
        m.sample(true,[2,3,200,100],now);
        assert!(m.label(now).is_none());
        let next=now+Duration::from_secs(9);
        m.sample(true,[7,10,201,100],next);
        assert!(m.label(next).unwrap().starts_with("No two-way"));
        m.sample(true,[7,10,201,101],next);
        assert!(m.label(next).unwrap().starts_with("GNH game"));
        assert!(m.label(next+Duration::from_secs(9)).unwrap().starts_with("No two-way"));
        m.sample(false,[7,10,201,101],next);
        assert_eq!(m.label(next),None);
        m.sample(true,[7,10,201,101],next);
        assert_eq!(m.label(next),None);
    }

    #[test]
    fn only_advertise_when_both_routes_exist() {
        for local in 0..=2 {
            for remote in [None,Some(0),Some(1),Some(2)] {
                for host in [true,false] {
                    assert_eq!(zh_label(local,remote,host).starts_with("Network ·"),local==1 && remote==Some(1));
                }
            }
        }
        assert!(parse_frame(false,LOBBY,&[0x36,2,1]).is_none());
        assert!(parse_frame(false,LOBBY,&[0x34,31,150,31,150,0]).is_none());
    }

    #[test]
    fn zhr_rejects_unexpected_or_mixed_binds() {
        let mut link=open(false).unwrap();
        link.zh_game=Some(Ipv4Addr::LOCALHOST);
        let lobby=SocketAddrV4::new(Ipv4Addr::LOCALHOST,LOBBY);
        let physical=SocketAddrV4::new(Ipv4Addr::new(192,168,1,55),8088);
        for bad in [vec![physical],vec![lobby,physical],vec![SocketAddrV4::new(Ipv4Addr::UNSPECIFIED,LOBBY)]] {
            link.set_zh_endpoints(bad);
            assert!(link.endpoints.is_empty());
            assert_eq!(link.zh_state(),2);
        }
        link.set_zh_endpoints(vec![lobby]);
        assert_eq!(link.zh_state(),1);
        link.set_zh_endpoints(Vec::new());
        assert_eq!(link.zh_state(),0);
    }

    #[test]
    fn lobby_sizes_and_profile_isolation() {
        for (tag,ra,size) in [(RA_TAG,true,476),(COOP_TAG,true,476),(ZH_TAG,false,477)] {
            let mut frame=vec![tag];
            frame.extend(LOBBY.to_be_bytes());
            frame.extend(LOBBY.to_be_bytes());
            if ra {frame.extend([192,168,1,57]);}
            let payload=vec![0xab;size];
            frame.extend_from_slice(&payload);
            assert!(parse_frame(ra,LOBBY,&frame).is_some());
            assert!(parse_frame(!ra,LOBBY,&frame).is_none());
            assert!(parse_frame(ra,8088,&frame).is_none());
            assert_eq!(&frame[wire_header(ra)..],payload.as_slice());
        }
    }

    #[test]
    fn ra_identity_and_header() {
        let local=Ipv4Addr::new(192,168,1,9);
        let remote=Ipv4Addr::new(192,168,1,57);
        assert_eq!(ra_identity(local,remote,true),remote);
        assert_eq!(ra_identity(local,local,true),Ipv4Addr::new(198,18,0,2));
        assert_eq!(ra_identity(local,local,false),Ipv4Addr::new(198,18,0,1));
        let mut f=vec![RA_TAG];
        f.extend(LOBBY.to_be_bytes());
        f.extend(LOBBY.to_be_bytes());
        f.extend(remote.octets());
        assert!(parse_frame(true,LOBBY,&f).is_none());
        f.push(42);
        assert_eq!(parse_frame(true,LOBBY,&f),Some((LOBBY,remote)));
        assert!(parse_frame(false,LOBBY,&f).is_none());
        f[0]=COOP_TAG;
        assert_eq!(parse_frame(true,LOBBY,&f),Some((LOBBY,remote)));
        f[5]=127;
        assert!(parse_frame(true,LOBBY,&f).is_none());
    }

    #[test]
    fn cnc156_socket_round_trip() {
        for ra in [false,true] {
            let mut link=open(ra).unwrap();
            let ip=Ipv4Addr::new(127,0,0,1);
            let (src,dst)=if ra {(8095,8094)} else {(8088,8088)};
            let game=UdpSocket::bind((ip,src)).unwrap();
            game.set_read_timeout(Some(Duration::from_secs(2))).unwrap();
            if ra {
                link.init_ra_local(Ipv4Addr::new(192,168,1,9)).unwrap();
                link.select_ra_peer(Ipv4Addr::new(192,168,1,57),true).unwrap();
            }
            else {link.endpoints.push(SocketAddrV4::new(ip,src));}
            if !ra {
                link.init_zh_peer(true).unwrap();
            }
            if ra {
                for port in [8094,8095] {
                    let second=if port!=src {Some(UdpSocket::bind((ip,port)).unwrap())}else{None};
                    let local=second.as_ref().unwrap_or(&game);
                    local.set_read_timeout(Some(Duration::from_secs(2))).unwrap();
                    link.endpoints=vec![SocketAddrV4::new(ip,port)];
                    local.send_to(b"self",proxy_addr(port)).unwrap();
                    let mut buf=[0u8;DIRECT_GAME_MAX_PAYLOAD+1];
                    let deadline=Instant::now()+Duration::from_secs(2);
                    loop {
                        if let Some(result)=link.read(&mut buf).unwrap() {
                            assert_eq!(result,ReadResult::Local);
                            break
                        }
                        assert!(Instant::now()<deadline);
                        std::thread::sleep(Duration::from_millis(1));
                    }
                    let (size,from)=local.recv_from(&mut buf).unwrap();
                    assert_eq!(&buf[..size],b"self");
                    assert_eq!(from,SocketAddr::V4(cnc_generals_encoded_peer_source(link.ra_local,port).unwrap()));
                    assert!(link.read(&mut buf).unwrap().is_none());
                    assert!(!expected_pair(true,port,port));
                }
                assert_eq!(link.ra_local_tx,[1,1]);
                assert_eq!((link.ra_local_fail,link.ignored),(0,0));
                link.endpoints.clear();
            }
            let peer_addr=link.peers.iter().find(|(p,_)|*p==dst).unwrap().1.local_addr().unwrap();
            assert_eq!(peer_addr,(if ra {"127.0.0.1:40007"} else {"127.0.0.2:8088"}).parse::<SocketAddr>().unwrap());
            game.send_to(b"game",peer_addr).unwrap();
            let mut data=[0u8;DIRECT_GAME_MAX_PAYLOAD+1];
            if ra {
                link.endpoints.push(SocketAddrV4::new(ip,LOBBY));
                assert!(link.read(&mut data).unwrap().is_none());
                link.endpoints.push(SocketAddrV4::new(ip,src));
            }
            let start=Instant::now();
            let n=loop {
                if let Some(ReadResult::Forward(n))=link.read(&mut data).unwrap(){break n;}
                assert!(start.elapsed()<Duration::from_secs(2));
                std::thread::sleep(Duration::from_millis(1));
            };
            assert_eq!(n,wire_header(ra)+4);
            assert_eq!(&data[wire_header(ra)..n],b"game");
            if ra {
                assert_eq!(&data[5..9],&[192,168,1,9]);
                data[5..9].copy_from_slice(&[192,168,1,57]);
            }
            assert_eq!(data[1..3],src.to_be_bytes());
            assert_eq!(data[3..5],dst.to_be_bytes());
            data[1..3].copy_from_slice(&dst.to_be_bytes());
            data[3..5].copy_from_slice(&src.to_be_bytes());
            assert!(link.deliver(&data[..n]).is_ok());
            let mut reply=[0;32];
            let (length,peer)=game.recv_from(&mut reply).unwrap();
            assert_eq!(&reply[..length],b"game");
            if ra {
                assert_eq!(peer,SocketAddr::V4(cnc_generals_encoded_peer_source(Ipv4Addr::new(192,168,1,57),dst).unwrap()));
            } else {assert_eq!(peer,peer_addr);}
            data[0]^=1;
            assert!(link.deliver(&data[..n]).is_err());
            data[0]^=1;
            data[3..5].copy_from_slice(&53u16.to_be_bytes());
            assert!(link.deliver(&data[..n]).is_err());
            assert!(link.deliver(&data[..4]).is_err());
        }
    }
}

// Called only at the P2P UDP socket, after a complete send or verified
// reassembly. Exclude signaling, standby relay, discovery and control traffic.
pub(super) struct PathStats {
    ra: bool,
    counts:[[u64;4];2],
    last:Instant,
}
impl PathStats {
    pub(super) fn new(namespace:&str)->Option<Self>{
        let ra=match namespace {
            "DIRECT-UDP-red_alert3"=>true,
            "DIRECT-UDP-cnc_generals_zero_hour_remastered"=>false,
            _=>return None,
        };
        Some(Self {ra,counts:[[0;4];2],last:Instant::now()})
    }
    pub(super) fn record(&mut self,addr:SocketAddr,packet:&[u8],received:bool){
        let Some((kind,_,port,_,body))=decode_direct_game_datagram(packet) else {return};
        if !matches!(kind,DIRECT_GAME_CLIENT_TO_HOST|DIRECT_GAME_HOST_TO_CLIENT) {return}
        let Some((src,_))=parse_frame(self.ra,port,body) else {return};
        let offset=match (self.ra,src,port) {
            (_,8086,8086)=>0,
            (true,8094,8095)|(true,8095,8094)|(false,8088,8088)=>2,
            _=>return,
        };
        let SocketAddr::V4(peer)=addr else {return};
        let ip=peer.ip();
        let private=ip.is_private() || ip.is_link_local() || ip.is_loopback()
            || matches!(ip.octets(),[100,64..=127,_,_] | [198,18..=19,_,_]);
        self.counts[usize::from(!private)][offset+usize::from(received)]+=1;
    }
    pub(super) fn report(&mut self,app:&AppHandle,done:bool){
        if !done && self.last.elapsed()<Duration::from_secs(10) {return}
        self.last=Instant::now();
        let [a,b]=self.counts;
        let phase=if done {" FINAL"} else {""};
        emit_bridge_simple(app,"status",format!("C&C P2P{phase} private endpoint lobby TX/RX {}/{} gameplay TX/RX {}/{} | public endpoint lobby TX/RX {}/{} gameplay TX/RX {}/{}",a[0],a[1],a[2],a[3],b[0],b[1],b[2],b[3]));
    }
}
#[cfg(test)]
mod path_tests {
    use super::*;
    #[test]
    fn cnc154_lobby_and_private_peers_do_not_count_as_public_gameplay(){
        let mut stats=PathStats::new("DIRECT-UDP-red_alert3").unwrap();
        let frame=|src:u16,dst:u16| {
            let mut body=vec![RA_TAG];
            body.extend(src.to_be_bytes());body.extend(dst.to_be_bytes());body.extend([192,168,1,9,1]);
            encode_direct_game_datagram(DIRECT_GAME_HOST_TO_CLIENT,1,dst,&body)
        };
        let private="192.168.1.9:50000".parse().unwrap();
        let public="8.8.8.8:50000".parse().unwrap();
        stats.record(private,&frame(8095,8094),false);
        stats.record(public,&frame(8086,8086),true);
        stats.record(public,&frame(8086,8094),true);
        stats.record(public,b"control",true);
        assert_eq!(stats.counts,[[0,0,1,0],[0,1,0,0]]);
        stats.record(public,&frame(8095,8094),false);
        stats.record(public,&frame(8094,8095),true);
        assert_eq!(stats.counts[1],[0,1,1,1]);
    }
}
