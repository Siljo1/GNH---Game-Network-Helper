//! Retail Black & White + Ultimate: isolated, two-player native LAN adapter.
//! LHMultiplayerR.dll sends LAN discovery to UDP 2611 and uses TCP 2612/6014.
//! Both roles route their game sockets through private localhost proxies; native
//! TCP connections (including HOST callbacks) and UDP share one GNH TCP carrier.
//! Two-PC discovery, join and a short game session were confirmed with matching
//! native totals. Carrier traffic alone never proves a new session's admission.

use crate::games::{GameId, GamePolicy, GameSpec};
use std::collections::{HashMap, HashSet, VecDeque};
use std::io::{self, Read, Write};
use std::net::{Ipv4Addr, Shutdown, SocketAddr, SocketAddrV4, TcpListener, TcpStream, UdpSocket};
use std::sync::{Arc, atomic::{AtomicBool, Ordering}};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant};

pub const PROFILE: &str = "black_and_white_ultimate";
pub const NAME: &str = "Black & White: Ultimate";
pub const ROUTE_PORT: u16 = 2611;
pub const NATIVE_PORTS: &[u16] = &[2611, 2612, 6014];
pub const LOCAL_BASE: u16 = 40000;
pub const CARRIER_PORT: u16 = 41064;
pub const SPEC: GameSpec = GameSpec { id: GameId::BlackAndWhiteUltimate, profile: PROFILE, policy: GamePolicy::GENERIC };
const MAGIC: &[u8;8] = b"GNHBW1\r\n";
const OPEN: u8 = 1;
const DATA: u8 = 2;
const CLOSE: u8 = 3;
const UDP: u8 = 4;
const LIMIT: usize = 2 * 1024 * 1024;
type Reporter = Arc<dyn Fn(String) + Send + Sync>;

pub fn is_game_name(name: &str) -> bool { name.trim().eq_ignore_ascii_case(NAME) }
fn invalid(message: &str) -> io::Error { io::Error::new(io::ErrorKind::InvalidData,message) }
fn temporary(e: &io::Error) -> bool { matches!(e.kind(),io::ErrorKind::WouldBlock|io::ErrorKind::Interrupted) }
fn udp_unreachable(e: &io::Error) -> bool { matches!(e.kind(),io::ErrorKind::ConnectionReset|io::ErrorKind::ConnectionRefused) }
fn configure(socket: &TcpStream) -> io::Result<()> { socket.set_nodelay(true)?; socket.set_nonblocking(true) }

#[derive(Default)]
struct Pending(VecDeque<u8>);
impl Pending {
    fn append(&mut self, bytes: &[u8]) -> io::Result<()> {
        if bytes.len() > LIMIT-self.0.len() { return Err(invalid("B&W socket backlog exceeded 2 MiB.")); }
        self.0.extend(bytes); Ok(())
    }
    fn frame(&mut self, kind: u8, index: u8, id: u32, port: u16, bytes: &[u8]) -> io::Result<()> {
        if bytes.len()>65535 || self.0.len()+12+bytes.len()>LIMIT { return Err(invalid("B&W carrier backlog exceeded its limit.")); }
        self.append(&[kind,index])?; self.append(&id.to_be_bytes())?;
        self.append(&port.to_be_bytes())?; self.append(&(bytes.len() as u32).to_be_bytes())?;
        self.append(bytes)
    }
    fn flush(&mut self, stream: &mut TcpStream) -> io::Result<usize> {
        if self.0.is_empty() { return Ok(0); }
        match stream.write(self.0.as_slices().0) {
            Ok(0) => Err(io::ErrorKind::WriteZero.into()),
            Ok(n) => {self.0.drain(..n);Ok(n)}, Err(e) if temporary(&e)=>Ok(0),Err(e)=>Err(e),
        }
    }
}
struct Frame { kind: u8, index: usize, id: u32, port: u16, bytes: Vec<u8> }
fn take_frame(bytes: &mut Vec<u8>) -> io::Result<Option<Frame>> {
    if bytes.len()<12 { return Ok(None); }
    let kind=bytes[0]; let index=bytes[1] as usize;
    let id=u32::from_be_bytes(bytes[2..6].try_into().unwrap());
    let port=u16::from_be_bytes(bytes[6..8].try_into().unwrap());
    let length=u32::from_be_bytes(bytes[8..12].try_into().unwrap()) as usize;
    if !matches!(kind,OPEN|DATA|CLOSE|UDP) || index>=NATIVE_PORTS.len() || id==0 || port==0 || length>65535
        || (matches!(kind,OPEN|CLOSE) && length!=0) || (matches!(kind,DATA|UDP) && length==0)
        || (kind!=UDP && port!=NATIVE_PORTS[index]) {
        return Err(invalid("Invalid B&W carrier frame."));
    }
    if bytes.len()<12+length { return Ok(None); }
    let payload=bytes[12..12+length].to_vec(); bytes.drain(..12+length);
    Ok(Some(Frame{kind,index,id,port,bytes:payload}))
}
struct Connection { stream: TcpStream, pending: Pending, port: u16, index: u8, closing: bool }
struct DatagramRoute { socket: UdpSocket, local_ports: HashSet<u16>, remote_reply: Option<u16> }
#[derive(Default,Clone,PartialEq)]
struct Totals { tcp_tx:u64,tcp_rx:u64,udp_tx:u64,udp_rx:u64,udp_tx_bytes:u64,udp_rx_bytes:u64 }
impl Totals {
    fn report(&self,host:bool,final_report:bool,log:&Reporter) {
        log(format!("B&W NATIVE SOCKETS [{}{}]: TCP game->GNH={} bytes GNH->game socket-send={} bytes; UDP game->GNH={} packets/{} bytes GNH->game socket-send={} packets/{} bytes. Carrier/control traffic is excluded; verify visible lobby and gameplay.",
            if host{"HOST"}else{"JOIN"},if final_report{" FINAL"}else{""},self.tcp_tx,self.tcp_rx,self.udp_tx,self.udp_tx_bytes,self.udp_rx,self.udp_rx_bytes));
    }
}

fn session(host:bool, mut carrier:TcpStream, extra_listener:Option<&TcpListener>, native_ip:Ipv4Addr,
    listeners:&[TcpListener], udp:&mut [DatagramRoute], stop:&AtomicBool,log:&Reporter)->io::Result<()> {
    configure(&carrier)?;
    for route in udp.iter_mut() { route.local_ports.clear();route.remote_reply=None; }
    let mut output=Pending::default();output.append(MAGIC)?;
    let mut incoming=Vec::new();let mut verified=false;
    let mut pending_udp=VecDeque::<(usize,u16,Vec<u8>)>::new();
    let mut connections=HashMap::<u32,Connection>::new();
    let mut next_id=1u32;let local_bit=if host{0x80000000}else{0};
    let mut buffer=[0u8;65535];let mut totals=Totals::default();let mut previous=totals.clone();
    let mut last_report=Instant::now();
    let outcome=(||->io::Result<()> {
        while !stop.load(Ordering::SeqCst) {
            if let Some(listener)=extra_listener {
                if let Ok((extra,_))=listener.accept() {
                    drop(extra);log("B&W: this initial LAN adapter supports one HOST and one JOIN; an extra carrier was closed.".into());
                }
            }
            if output.0.len()<LIMIT/2 {
                for (index,listener) in listeners.iter().enumerate() {
                    match listener.accept() {
                        Ok((stream,source)) if source.ip().is_loopback() => {
                            if connections.len()>=32 {drop(stream);continue;}
                            configure(&stream)?;
                            let id=local_bit|next_id;next_id=next_id.checked_add(1).filter(|v|*v<0x80000000)
                                .ok_or_else(||invalid("B&W connection IDs exhausted."))?;
                            let port=NATIVE_PORTS[index];
                            connections.insert(id,Connection{stream,pending:Pending::default(),port,index:index as u8,closing:false});
                            output.frame(OPEN,index as u8,id,port,&[])?;
                            log(format!("B&W TCP NATIVE OPEN [{}]: local game {source} -> helper; remote game TCP {port}, channel {id}.",if host{"HOST"}else{"JOIN"}));
                        },Ok(_)=>{},Err(e)if temporary(&e)=>{},Err(e)=>return Err(e),
                    }
                }
                for (index,route) in udp.iter_mut().enumerate() {
                    match route.socket.recv_from(&mut buffer) {
                        Ok((n,SocketAddr::V4(source))) if n>0 && *source.ip()==native_ip
                            && !(LOCAL_BASE..LOCAL_BASE+NATIVE_PORTS.len() as u16).contains(&source.port())=> {
                            if route.local_ports.len()<16 {route.local_ports.insert(source.port());}
                            let destination=route.remote_reply.unwrap_or(NATIVE_PORTS[index]);
                            output.frame(UDP,index as u8,source.port() as u32,destination,&buffer[..n])?;
                            totals.udp_tx+=1;totals.udp_tx_bytes+=n as u64;
                        },Ok(_)=>{},Err(e)if temporary(&e)||udp_unreachable(&e)=>{},Err(e)=>return Err(e),
                    }
                }
            }
            if pending_udp.len()<128 && incoming.len()<LIMIT/2 {
                match carrier.read(&mut buffer) {
                    Ok(0)=>break,
                    Ok(n)=>{if incoming.len()+n>LIMIT{return Err(invalid("B&W incoming carrier backlog exceeded 2 MiB."));}incoming.extend_from_slice(&buffer[..n]);},
                    Err(e)if temporary(&e)=>{},Err(e)=>return Err(e),
                }
            }
            if !verified && incoming.len()>=MAGIC.len() {
                if &incoming[..MAGIC.len()]!=MAGIC{return Err(invalid("B&W adapter version mismatch. Use the same GNH version on both PCs."));}
                incoming.drain(..MAGIC.len());verified=true;
                log(format!("B&W HELPER CARRIER READY [{}]: native TCP/UDP will be counted separately; lobby admission remains unverified.",if host{"HOST"}else{"JOIN"}));
            }
            if verified {
                while pending_udp.len()<128 {
                    let Some(frame)=take_frame(&mut incoming)? else {break;};
                    match frame.kind {
                        OPEN=>{
                            if frame.id&0x80000000==local_bit || frame.port!=NATIVE_PORTS[frame.index]
                                || connections.contains_key(&frame.id) || connections.len()>=32 {
                                return Err(invalid("Invalid B&W remote TCP channel."));
                            }
                            let target=SocketAddrV4::new(native_ip,frame.port);
                            match TcpStream::connect_timeout(&SocketAddr::V4(target),Duration::from_millis(300)) {
                                Ok(stream)=>{
                                    configure(&stream)?;
                                    connections.insert(frame.id,Connection{stream,pending:Pending::default(),port:frame.port,index:frame.index as u8,closing:false});
                                    log(format!("B&W TCP NATIVE TARGET [{}]: channel {} -> local game {target}.",if host{"HOST"}else{"JOIN"},frame.id));
                                },Err(e)=>{output.frame(CLOSE,frame.index as u8,frame.id,frame.port,&[])?;
                                    log(format!("B&W local game TCP {target} is not accepting connections: {e}. Open the LAN menu on both games."));},
                            }
                        },
                        DATA|CLOSE=>{
                            if let Some(connection)=connections.get_mut(&frame.id) {
                                if connection.port!=frame.port || connection.index as usize!=frame.index{return Err(invalid("B&W TCP channel changed its native port."));}
                                if frame.kind==CLOSE {connection.closing=true;} else {connection.pending.append(&frame.bytes)?;}
                            }
                        },
                        UDP=>{
                            if frame.id>u16::MAX as u32{return Err(invalid("Invalid B&W native UDP return port."));}
                            let route=&mut udp[frame.index];
                            if frame.port!=NATIVE_PORTS[frame.index] && !route.local_ports.contains(&frame.port) {
                                return Err(invalid("B&W UDP target was not a declared game port or an observed local game sender."));
                            }
                            route.remote_reply=Some(frame.id as u16);
                            pending_udp.push_back((frame.index,frame.port,frame.bytes));
                        },_=>unreachable!(),
                    }
                }
            }
            while let Some((index,port,bytes))=pending_udp.front() {
                match udp[*index].socket.send_to(bytes,(native_ip,*port)) {
                    Ok(n)=>{totals.udp_rx+=1;totals.udp_rx_bytes+=n as u64;pending_udp.pop_front();},
                    Err(e)if temporary(&e)=>break,
                    // Before the other game opens its LAN menu, a valid probe
                    // can meet a closed local UDP port. Keep TCP sessions alive.
                    Err(e)if udp_unreachable(&e)=>{pending_udp.pop_front();},
                    Err(e)=>return Err(e),
                }
            }
            let mut remove=Vec::new();
            for (id,connection) in connections.iter_mut() {
                match connection.pending.flush(&mut connection.stream) {
                    Ok(n)=>totals.tcp_rx+=n as u64,Err(_)=>{remove.push(*id);continue;},
                }
                if connection.closing && connection.pending.0.is_empty(){remove.push(*id);continue;}
                if !connection.closing && output.0.len()<LIMIT/2 {
                    match connection.stream.read(&mut buffer[..16384]) {
                        Ok(0)=>{remove.push(*id);},
                        Ok(n)=>{output.frame(DATA,connection.index,*id,connection.port,&buffer[..n])?;totals.tcp_tx+=n as u64;},
                        Err(e)if temporary(&e)=>{},Err(_)=>{remove.push(*id);},
                    }
                }
            }
            for id in remove {
                if let Some(connection)=connections.remove(&id) {
                    if !connection.closing {output.frame(CLOSE,connection.index,id,connection.port,&[])?;}
                    let _=connection.stream.shutdown(Shutdown::Both);
                }
            }
            output.flush(&mut carrier)?;
            if last_report.elapsed()>=Duration::from_secs(10) {
                if totals!=previous{totals.report(host,false,log);previous=totals.clone();}
                last_report=Instant::now();
            }
            thread::sleep(Duration::from_millis(1));
        }
        Ok(())
    })();
    totals.report(host,true,log);
    let _=carrier.shutdown(Shutdown::Both);
    for (_,connection) in connections {let _=connection.stream.shutdown(Shutdown::Both);}
    outcome
}

fn start_side(host:bool, helper_ip:Ipv4Addr, native_ip:Ipv4Addr, carrier_port:u16, carrier_target:SocketAddrV4,
    stop:Arc<AtomicBool>,log:Reporter)->io::Result<(SocketAddrV4,JoinHandle<()>)> {
    let mut listeners=Vec::new();let mut udp=Vec::new();
    for index in 0..NATIVE_PORTS.len() {
        let address=SocketAddrV4::new(helper_ip,LOCAL_BASE+index as u16);
        let listener=TcpListener::bind(address)?;listener.set_nonblocking(true)?;listeners.push(listener);
        let socket=UdpSocket::bind(address)?;socket.set_nonblocking(true)?;
        udp.push(DatagramRoute{socket,local_ports:HashSet::new(),remote_reply:None});
    }
    let carrier_listener=if host {
        let listener=TcpListener::bind((helper_ip,carrier_port))?;listener.set_nonblocking(true)?;Some(listener)
    }else{None};
    let address=if let Some(listener)=&carrier_listener {
        let SocketAddr::V4(address)=listener.local_addr()? else{unreachable!()};address
    }else{carrier_target};
    let handle=thread::spawn(move||{
        while !stop.load(Ordering::SeqCst) {
            let next=if let Some(listener)=&carrier_listener {
                match listener.accept(){Ok((socket,peer))if peer.ip().is_loopback()=>Ok(socket),Ok(_)=>Err(io::ErrorKind::WouldBlock.into()),Err(e)=>Err(e)}
            }else{TcpStream::connect_timeout(&SocketAddr::V4(carrier_target),Duration::from_millis(200))};
            match next {
                Ok(carrier)=>{
                    if let Err(e)=session(host,carrier,carrier_listener.as_ref(),native_ip,&listeners,&mut udp,&stop,&log) {
                        if !stop.load(Ordering::SeqCst){log(format!("B&W native adapter: {e}"));}
                    }
                },Err(e)if temporary(&e)=>{},Err(e)if host=>{log(format!("B&W carrier listener: {e}"));break;},Err(_)=>{},
            }
            thread::sleep(Duration::from_millis(50));
        }
    });
    Ok((address,handle))
}

pub fn spawn(host:bool,stop:Arc<AtomicBool>,log:Reporter)->Result<JoinHandle<()>,String> {
    start_side(host,Ipv4Addr::LOCALHOST,Ipv4Addr::LOCALHOST,CARRIER_PORT,
        SocketAddrV4::new(Ipv4Addr::LOCALHOST,CARRIER_PORT),stop,log)
        .map(|(_,handle)|handle).map_err(|e|format!("B&W cannot reserve its local TCP/UDP adapter: {e}. Close the old game/helper instance."))
}

#[cfg(test)]
mod tests {
    use super::*;
    fn accept(listener:&TcpListener)->TcpStream {
        listener.set_nonblocking(true).unwrap();let deadline=Instant::now()+Duration::from_secs(3);
        loop {
            match listener.accept() {
                Ok((stream,_))=>return stream,
                Err(e)if temporary(&e)&&Instant::now()<deadline=>thread::sleep(Duration::from_millis(2)),
                Err(e)=>panic!("native game did not receive its TCP connection: {e}"),
            }
        }
    }
    #[test]
    fn carrier_frames_preserve_boundaries_and_reject_invalid_local_targets() {
        let mut pending=Pending::default();pending.frame(OPEN,1,1,2612,&[]).unwrap();
        pending.frame(UDP,0,53123,2611,b"discovery").unwrap();
        let wire:Vec<u8>=pending.0.into();let mut incoming=wire[..7].to_vec();
        assert!(take_frame(&mut incoming).unwrap().is_none());incoming.extend_from_slice(&wire[7..]);
        let open=take_frame(&mut incoming).unwrap().unwrap();assert_eq!((open.kind,open.id,open.port),(OPEN,1,2612));
        let udp=take_frame(&mut incoming).unwrap().unwrap();assert_eq!(udp.bytes,b"discovery");assert!(incoming.is_empty());
        for change in [0usize,1,7,11] {
            let mut bad=wire[..12].to_vec();bad[change]=255;assert!(take_frame(&mut bad).is_err());
        }
    }
    #[test]
    fn native_tcp_callbacks_and_udp_replies_work_in_both_directions() {
        let host_ip=Ipv4Addr::new(127,0,0,31);let join_ip=Ipv4Addr::new(127,0,0,32);
        let host_game_ip=Ipv4Addr::new(127,0,0,41);let join_game_ip=Ipv4Addr::new(127,0,0,42);
        let host_game=TcpListener::bind((host_game_ip,2612)).unwrap();
        let join_game=TcpListener::bind((join_game_ip,6014)).unwrap();
        let host_udp=UdpSocket::bind((host_game_ip,2611)).unwrap();host_udp.set_read_timeout(Some(Duration::from_secs(3))).unwrap();
        let join_udp=UdpSocket::bind((join_game_ip,53123)).unwrap();join_udp.set_read_timeout(Some(Duration::from_secs(3))).unwrap();
        let stop=Arc::new(AtomicBool::new(false));let log:Reporter=Arc::new(|_|{});
        let (carrier,host)=start_side(true,host_ip,host_game_ip,0,SocketAddrV4::new(host_ip,0),stop.clone(),log.clone()).unwrap();
        let (_,join)=start_side(false,join_ip,join_game_ip,0,carrier,stop.clone(),log).unwrap();
        let mut client=TcpStream::connect((join_ip,LOCAL_BASE+1)).unwrap();client.set_read_timeout(Some(Duration::from_secs(3))).unwrap();
        client.write_all(b"join lobby").unwrap();let mut server=accept(&host_game);server.set_read_timeout(Some(Duration::from_secs(3))).unwrap();
        let mut received=[0;10];server.read_exact(&mut received).unwrap();assert_eq!(&received,b"join lobby");
        server.write_all(b"accepted").unwrap();let mut response=[0;8];client.read_exact(&mut response).unwrap();assert_eq!(&response,b"accepted");
        let mut callback=TcpStream::connect((host_ip,LOCAL_BASE+2)).unwrap();callback.write_all(b"start").unwrap();
        let mut callback_game=accept(&join_game);callback_game.set_read_timeout(Some(Duration::from_secs(3))).unwrap();
        let mut data=[0;5];callback_game.read_exact(&mut data).unwrap();assert_eq!(&data,b"start");
        join_udp.send_to(b"discover",(join_ip,LOCAL_BASE)).unwrap();let mut packet=[0;128];
        let(n,source)=host_udp.recv_from(&mut packet).unwrap();assert_eq!(&packet[..n],b"discover");assert_eq!(source,SocketAddr::from((host_ip,LOCAL_BASE)));
        host_udp.send_to(b"host found",source).unwrap();let(n,source)=join_udp.recv_from(&mut packet).unwrap();
        assert_eq!(&packet[..n],b"host found");assert_eq!(source,SocketAddr::from((join_ip,LOCAL_BASE)));
        stop.store(true,Ordering::SeqCst);host.join().unwrap();join.join().unwrap();
    }
}
