//! Local compatibility endpoint for Crysis Coop's documented binary protocol 2.
//! HOST registration stays local; JOIN WebSockets enter through GNH TCP only.
//! Native DATAGRAM messages remain byte-identical. No player keys, savegames,
//! cloud data, native P2P candidates, or game payloads are written to disk/logs.
use std::{collections::HashMap, io, net::{Ipv4Addr, SocketAddrV4}, sync::{Arc, Mutex, atomic::{AtomicBool, AtomicU64, Ordering}}, time::{Duration, Instant}};
use futures_util::{SinkExt, StreamExt};
use sha2::{Digest, Sha256};
use tokio::{net::{TcpListener, TcpStream}, sync::{mpsc, Semaphore}, task::JoinSet};
use tokio_tungstenite::{accept_async_with_config, tungstenite::{Message, protocol::WebSocketConfig}};

pub const HOST_PORT: u16 = 64287;
pub const TUNNEL_PORT: u16 = 64288;
pub const JOIN_PORT: u16 = 64289;
const MAX_CLIENTS: usize = 8;
const MAX_DATAGRAM: usize = 1500;
const CLIENT_RESUME: Duration = Duration::from_secs(20);
type Log = Arc<dyn Fn(String) + Send + Sync>;
type Tx = mpsc::Sender<Vec<u8>>;
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Role { None, Host, Friend(u16), Cloud }
struct Host { connection: u64, tx: Tx }
struct Friend { connection: u64, identity: [u8;8], token: [u8;8], tx: Option<Tx>, seen: Instant }
#[derive(Default)]
struct Room {
    host: Option<Host>, owner: Option<[u8;8]>, code: u32, state: u8,
    friends: HashMap<u16,Friend>, next_id: u16,
    received: u64, received_bytes: u64, sent: u64, sent_bytes: u64, dropped: u64,
}
fn identity(key: &[u8]) -> [u8;8] { Sha256::digest(key)[..8].try_into().unwrap() }
fn send(tx: &Tx, data: Vec<u8>) -> bool { tx.try_send(data).is_ok() }
fn frame(op: u8, id: u16, body: &[u8]) -> Vec<u8> { let mut out=vec![op];out.extend_from_slice(&id.to_le_bytes());out.extend_from_slice(body);out }
fn error(tx: &Tx, code: u8) { send(tx,vec![7,code]); }
impl Room {
    fn owns(&self, role: Role, connection: u64) -> bool {
        match role {
            Role::Host => self.host.as_ref().is_some_and(|host|host.connection==connection),
            Role::Friend(id) => self.friends.get(&id).is_some_and(|f|f.connection==connection && f.tx.is_some()),
            _ => true,
        }
    }
    fn host_state(&mut self, state:u8) {
        self.state=state;
        for friend in self.friends.values() { if let Some(tx)=&friend.tx { send(tx,vec![16,state]); } }
    }
    fn receive(&mut self, role: &mut Role, connection:u64, host_socket:bool, tx:&Tx, msg:&[u8], now:Instant) -> bool {
        if msg.is_empty() || !self.owns(*role,connection) { return false; }
        if msg[0]==3 { // Preserve the mod's timestamp and native RTT calculation.
            send(tx,msg[..msg.len().min(16)].to_vec());
            if let Role::Friend(id)=role { if let Some(f)=self.friends.get_mut(id) {f.seen=now;} }
            return true;
        }
        match (*role,msg[0]) {
            (Role::None,1) if host_socket => {
                if msg.len()!=18 || msg[1]!=2 {error(tx,2);return false;}
                let player=identity(&msg[2..18]);
                if self.owner.is_some_and(|owner|owner!=player) {error(tx,1);return false;}
                self.owner=Some(player);
                self.code=100000+(u32::from_le_bytes(player[..4].try_into().unwrap())%900000);
                self.host=Some(Host{connection,tx:tx.clone()});
                *role=Role::Host;self.host_state(2);
                let mut registered=vec![2];registered.extend_from_slice(&self.code.to_le_bytes());registered.extend_from_slice(&player);send(tx,registered);
                for (&id,friend) in &self.friends {send(tx,frame(17,id,&friend.identity));}
            }
            (Role::None,8) if !host_socket => {
                // Internal GNH request carries the public identity, never the mod account key.
                if msg.len()!=22 || msg[1]!=3 {error(tx,2);return false;}
                let code=u32::from_le_bytes(msg[2..6].try_into().unwrap());
                if self.owner.is_none() || code!=self.code {error(tx,3);return false;}
                let token:[u8;8]=msg[6..14].try_into().unwrap();let player:[u8;8]=msg[14..22].try_into().unwrap();
                let existing=self.friends.iter().find(|(_,f)|f.token==token && f.identity==player).map(|(&id,_)|id);
                let id=if let Some(id)=existing {id} else {
                    if self.friends.len()>=MAX_CLIENTS {error(tx,4);return false;}
                    loop {
                        self.next_id=self.next_id.wrapping_add(1).max(1);
                        if !self.friends.contains_key(&self.next_id) {break self.next_id;}
                    }
                };
                self.friends.insert(id,Friend{connection,identity:player,token,tx:Some(tx.clone()),seen:now});
                *role=Role::Friend(id);
                if let Some(host)=&self.host {send(&host.tx,frame(17,id,&player));}
                send(tx,vec![9,if self.host.is_some(){self.state}else{3}]);
            }
            (Role::Host,5) if msg.len()>=4 => {
                let id=u16::from_le_bytes([msg[1],msg[2]]);let payload=&msg[3..];
                if payload.len()>MAX_DATAGRAM {self.dropped+=1;return true;}
                if let Some(tx)=self.friends.get(&id).and_then(|f|f.tx.as_ref()) {
                    let mut data=vec![11];data.extend_from_slice(payload);
                    if send(tx,data) {self.sent+=1;self.sent_bytes+=payload.len()as u64;} else {self.dropped+=1;}
                }
            }
            (Role::Friend(id),10) if msg.len()>=2 => {
                let payload=&msg[1..];if payload.len()>MAX_DATAGRAM {self.dropped+=1;return true;}
                if let Some(f)=self.friends.get_mut(&id) {f.seen=now;}
                if let Some(host)=&self.host {
                    if send(&host.tx,frame(4,id,payload)) {self.received+=1;self.received_bytes+=payload.len()as u64;}else{self.dropped+=1;}
                }
            }
            (Role::Host,16) if msg.len()==2 && matches!(msg[1],1|2) => self.host_state(msg[1]),
            // Deliberately do not forward native direct-P2P/STUN candidates:
            // the only cross-PC payload carrier is the existing GNH session.
            (Role::Host,14) | (Role::Friend(_),12) => {},
            (Role::None,20) if (host_socket && msg.len()==18 && msg[1]==2) || (!host_socket && msg.len()==10 && msg[1]==3) => {
                let player=if host_socket{identity(&msg[2..])}else{msg[2..].try_into().unwrap()};
                let mut welcome=vec![21];welcome.extend_from_slice(&player);send(tx,welcome);*role=Role::Cloud;
            }
            (Role::Cloud,27) => {send(tx,vec![28]);}, // Local saves remain in the game folder.
            (Role::Cloud,_) => {error(tx,8);}, // No uploads/downloads or filesystem service.
            _ => {error(tx,8);return false;},
        }
        true
    }
    fn disconnected(&mut self,role:Role,connection:u64,now:Instant) {
        if !self.owns(role,connection) {return;}
        match role {
            Role::Host => {self.host=None;self.host_state(3);},
            Role::Friend(id) => {if let Some(f)=self.friends.get_mut(&id){f.tx=None;f.seen=now;}},
            _ => {},
        }
    }
    fn prune(&mut self,now:Instant) {
        let expired:Vec<_>=self.friends.iter().filter(|(_,f)|now.saturating_duration_since(f.seen)>=if f.tx.is_some(){Duration::from_secs(60)}else{CLIENT_RESUME}).map(|(&id,_)|id).collect();
        for id in expired {self.friends.remove(&id);if let Some(host)=&self.host{send(&host.tx,frame(6,id,&[]));}}
    }
}

pub struct Server { host: TcpListener, guests: TcpListener, room: Arc<Mutex<Room>>, log: Log }
impl Server {
    pub async fn bind(log:Log) -> io::Result<Self> { Self::bind_at(HOST_PORT,TUNNEL_PORT,log).await }
    async fn bind_at(host:u16,guest:u16,log:Log) -> io::Result<Self> {
        let host=TcpListener::bind(SocketAddrV4::new(Ipv4Addr::LOCALHOST,host)).await?;
        let guests=TcpListener::bind(SocketAddrV4::new(Ipv4Addr::LOCALHOST,guest)).await?;
        Ok(Self{host,guests,room:Arc::new(Mutex::new(Room::default())),log})
    }
    pub async fn run(self,stop:Arc<AtomicBool>) {
        (self.log)(format!("CRYSIS COOP local code endpoint ready: HOST 127.0.0.1:{HOST_PORT}; JOIN carrier TCP {TUNNEL_PORT} through GNH. Native direct-P2P candidates are disabled; local campaign saves stay in Crysis."));
        let ids=AtomicU64::new(1);let limit=Arc::new(Semaphore::new(32));let mut tasks=JoinSet::new();
        let mut tick=tokio::time::interval(Duration::from_millis(200));let mut report=Instant::now();let mut observed=false;
        loop {
            if stop.load(Ordering::SeqCst){break;}
            tokio::select! {
                value=self.host.accept()=>if let Ok((stream,_))=value {if let Ok(permit)=limit.clone().try_acquire_owned(){let room=self.room.clone();let id=ids.fetch_add(1,Ordering::Relaxed);tasks.spawn(async move{let _permit=permit;serve(stream,true,id,room).await;});}},
                value=self.guests.accept()=>if let Ok((stream,_))=value {if let Ok(permit)=limit.clone().try_acquire_owned(){let room=self.room.clone();let id=ids.fetch_add(1,Ordering::Relaxed);tasks.spawn(async move{let _permit=permit;serve(stream,false,id,room).await;});}},
                _=tick.tick()=>{
                    let now=Instant::now();let mut room=self.room.lock().unwrap();room.prune(now);
                    if !observed && room.received>0 && room.sent>0 {observed=true;(self.log)("GNH CRYSIS COOP BIDIRECTIONAL NATIVE DATA OBSERVED: real co-op datagrams crossed the GNH carrier in both directions; confirm visible campaign admission in the game.".into());}
                    if now.duration_since(report)>=Duration::from_secs(10) && (room.received>0 || room.sent>0){
                        (self.log)(format!("GNH CRYSIS COOP FLOW: JOIN->HOST packets={} bytes={}; HOST->JOIN packets={} bytes={}; dropped={}; active game friends={}. These are native datagrams, excluding code registration and keepalive.",room.received,room.received_bytes,room.sent,room.sent_bytes,room.dropped,room.friends.values().filter(|f|f.tx.is_some()).count()));report=now;
                    }
                },
                _=tasks.join_next(),if !tasks.is_empty()=>{},
            }
        }
        tasks.abort_all();while tasks.join_next().await.is_some(){}
        (self.log)("CRYSIS COOP local code endpoint stopped; session sockets and native friend identities cleared.".into());
    }
}
async fn serve(stream:TcpStream,host_socket:bool,connection:u64,room:Arc<Mutex<Room>>) {
    let config=WebSocketConfig::default().max_message_size(Some(65552)).max_frame_size(Some(65552));
    let ws=match tokio::time::timeout(Duration::from_secs(5),accept_async_with_config(stream,Some(config))).await {Ok(Ok(ws))=>ws,_=>return};
    let (mut write,mut read)=ws.split();let(tx,mut rx)=mpsc::channel(128);let mut role=Role::None;
    let mut idle=tokio::time::interval(Duration::from_secs(1));let mut seen=Instant::now();
    loop {
        tokio::select!{
            value=read.next()=>match value{
                Some(Ok(Message::Binary(data)))=>{seen=Instant::now();let keep=room.lock().unwrap().receive(&mut role,connection,host_socket,&tx,&data,seen);if !keep{while let Ok(data)=rx.try_recv(){let _=write.send(Message::Binary(data.into())).await;}break;}},
                Some(Ok(Message::Ping(data)))=>if write.send(Message::Pong(data)).await.is_err(){break;},
                Some(Ok(Message::Pong(_)))=>{},
                _=>break,
            },
            data=rx.recv()=>match data {Some(data)=>if write.send(Message::Binary(data.into())).await.is_err(){break;},None=>break},
            _=idle.tick()=>if !room.lock().unwrap().owns(role,connection) || seen.elapsed()>=Duration::from_secs(60){break;},
        }
    }
    room.lock().unwrap().disconnected(role,connection,Instant::now());
}

/// Remove private mod-account keys before any request reaches the GNH carrier.
/// The mod's public player id is SHA-256(key)[0..8], identical on both ends.
fn public_request(msg:&[u8]) -> Result<Option<Vec<u8>>,()> {
    match msg.first().copied() {
        Some(8) if msg.len()==30 && msg[1]==2 => {let mut out=msg[..14].to_vec();out[1]=3;out.extend_from_slice(&identity(&msg[14..]));Ok(Some(out))},
        Some(20) if msg.len()==18 && msg[1]==2 => {let mut out=vec![20,3];out.extend_from_slice(&identity(&msg[2..]));Ok(Some(out))},
        Some(3) if msg.len()<=16 => Ok(Some(msg.to_vec())),
        Some(10) if (2..=MAX_DATAGRAM+1).contains(&msg.len()) => Ok(Some(msg.to_vec())),
        Some(12) => Ok(None), // No native peer candidates or second P2P path.
        Some(27) if msg.len()==1 => Ok(Some(msg.to_vec())),
        _ => Err(()),
    }
}
pub struct Gateway { listener:TcpListener, target:u16, log:Log }
impl Gateway {
    pub async fn bind(log:Log)->io::Result<Self>{Self::bind_at(JOIN_PORT,TUNNEL_PORT,log).await}
    async fn bind_at(port:u16,target:u16,log:Log)->io::Result<Self>{Ok(Self{listener:TcpListener::bind(SocketAddrV4::new(Ipv4Addr::LOCALHOST,port)).await?,target,log})}
    pub async fn run(self,stop:Arc<AtomicBool>){
        (self.log)(format!("CRYSIS COOP JOIN endpoint ready on 127.0.0.1:{JOIN_PORT}; public player identities and native datagrams use GNH TCP {}. Private mod-account keys stay on this PC.",self.target));
        let mut tick=tokio::time::interval(Duration::from_millis(200));let mut tasks=JoinSet::new();let limit=Arc::new(Semaphore::new(16));
        loop{
            if stop.load(Ordering::SeqCst){break;}
            tokio::select!{
                value=self.listener.accept()=>if let Ok((stream,_))=value{if let Ok(permit)=limit.clone().try_acquire_owned(){let target=self.target;tasks.spawn(async move{let _permit=permit;gateway_connection(stream,target).await;});}},
                _=tick.tick()=>{},
                _=tasks.join_next(),if !tasks.is_empty()=>{},
            }
        }
        tasks.abort_all();while tasks.join_next().await.is_some(){}
        (self.log)("CRYSIS COOP JOIN endpoint stopped; local sockets cleared.".into());
    }
}
async fn gateway_connection(stream:TcpStream,target:u16){
    let config=WebSocketConfig::default().max_message_size(Some(65552)).max_frame_size(Some(65552));
    let mut local=match tokio::time::timeout(Duration::from_secs(5),accept_async_with_config(stream,Some(config))).await{Ok(Ok(ws))=>ws,_=>return};
    let mut remote=match tokio::time::timeout(Duration::from_secs(5),tokio_tungstenite::connect_async_with_config(format!("ws://127.0.0.1:{target}/"),Some(WebSocketConfig::default().max_message_size(Some(65552)).max_frame_size(Some(65552))),true)).await{
        Ok(Ok((ws,_)))=>ws,_=>{let _=local.send(Message::Binary(vec![7,3].into())).await;return;},
    };
    loop{
        tokio::select!{
            msg=local.next()=>match msg{
                Some(Ok(Message::Binary(data)))=>match public_request(&data){
                    Ok(Some(data))=>if remote.send(Message::Binary(data.into())).await.is_err(){break;},
                    Ok(None)=>{},
                    Err(())=>{let _=local.send(Message::Binary(vec![7,8].into())).await;},
                },
                Some(Ok(Message::Ping(data)))=>if local.send(Message::Pong(data)).await.is_err(){break;},
                Some(Ok(Message::Pong(_)))=>{},
                _=>break,
            },
            msg=remote.next()=>match msg{
                Some(Ok(Message::Binary(data)))=>if local.send(Message::Binary(data)).await.is_err(){break;},
                Some(Ok(Message::Ping(data)))=>if remote.send(Message::Pong(data)).await.is_err(){break;},
                Some(Ok(Message::Pong(_)))=>{},
                _=>break,
            },
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn channel()->(Tx,mpsc::Receiver<Vec<u8>>){mpsc::channel(128)}
    fn register(room:&mut Room,tx:&Tx,connection:u64,key:u8)->Role{let mut role=Role::None;let mut msg=vec![1,2];msg.extend_from_slice(&[key;16]);assert!(room.receive(&mut role,connection,true,tx,&msg,Instant::now()));role}
    fn request(code:u32,token:u8,key:u8)->Vec<u8>{let mut msg=vec![8,2];msg.extend_from_slice(&code.to_le_bytes());msg.extend_from_slice(&[token;8]);msg.extend_from_slice(&[key;16]);msg}
    fn join(room:&mut Room,tx:&Tx,connection:u64,token:u8,key:u8)->Role{let mut role=Role::None;let msg=public_request(&request(room.code,token,key)).unwrap().unwrap();assert!(room.receive(&mut role,connection,false,tx,&msg,Instant::now()));role}
    #[test]
    fn native_registration_and_two_players_preserve_datagrams_and_player_identities(){
        let mut room=Room::default();let(host,mut hr)=channel();let mut h=register(&mut room,&host,1,19);
        let welcome=hr.try_recv().unwrap();assert_eq!(welcome[0],2);assert_eq!(welcome.len(),13);assert_eq!(&welcome[5..],&identity(&[19;16]));assert!((100000..1000000).contains(&room.code));
        let(a,mut ar)=channel();let(b,mut br)=channel();let mut one=join(&mut room,&a,2,31,7);let mut two=join(&mut room,&b,3,32,8);
        assert_eq!(one,Role::Friend(1));assert_eq!(two,Role::Friend(2));assert_eq!(ar.try_recv().unwrap(),[9,2]);assert_eq!(br.try_recv().unwrap(),[9,2]);
        assert_eq!(hr.try_recv().unwrap(),frame(17,1,&identity(&[7;16])));assert_eq!(hr.try_recv().unwrap(),frame(17,2,&identity(&[8;16])));
        let now=Instant::now();assert!(room.receive(&mut one,2,false,&a,&[10,0,255,17],now));assert_eq!(hr.try_recv().unwrap(),[4,1,0,0,255,17]);
        assert!(room.receive(&mut two,3,false,&b,&[10,77],now));assert_eq!(hr.try_recv().unwrap(),[4,2,0,77]);
        assert!(room.receive(&mut h,1,true,&host,&[5,2,0,0,255,88],now));assert_eq!(br.try_recv().unwrap(),[11,0,255,88]);assert!(ar.try_recv().is_err());
        assert_eq!((room.received,room.received_bytes,room.sent,room.sent_bytes),(2,4,1,3));
    }
    #[test]
    fn keys_and_direct_candidates_never_enter_the_cross_pc_carrier(){
        let native=request(123456,31,72);let public=public_request(&native).unwrap().unwrap();assert_eq!(public.len(),22);assert_eq!(public[1],3);assert_eq!(&public[14..],&identity(&[72;16]));assert!(!public.windows(16).any(|bytes|bytes==[72;16]));
        assert_eq!(public_request(&[12,1,2,3]).unwrap(),None);assert!(public_request(&[1,2]).is_err());
        let mut hello=vec![20,2];hello.extend_from_slice(&[72;16]);assert_eq!(public_request(&hello).unwrap().unwrap().len(),10);
        let datagram=vec![10,1,2,3,4];assert_eq!(public_request(&datagram).unwrap(),Some(datagram));
        assert!(public_request(&vec![10;MAX_DATAGRAM+2]).is_err());assert!(public_request(&[22,1,2]).is_err());
    }
    #[test]
    fn guest_endpoint_cannot_register_a_host_or_join_another_room(){
        let mut room=Room::default();let(tx,mut rx)=channel();let mut role=Role::None;let mut msg=vec![1,2];msg.extend_from_slice(&[19;16]);
        assert!(!room.receive(&mut role,1,false,&tx,&msg,Instant::now()));assert_eq!(rx.try_recv().unwrap(),[7,8]);assert!(room.host.is_none());
        register(&mut room,&tx,2,19);while rx.try_recv().is_ok(){}
        let wrong=public_request(&request(room.code+1,3,4)).unwrap().unwrap();assert!(!room.receive(&mut role,3,false,&tx,&wrong,Instant::now()));assert_eq!(rx.try_recv().unwrap(),[7,3]);assert!(room.friends.is_empty());
        assert!(!room.receive(&mut role,4,false,&tx,&request(room.code,3,4),Instant::now()));assert_eq!(rx.try_recv().unwrap(),[7,2]);
    }
    #[test]
    fn campaign_restarts_and_connection_replacement_keep_the_right_client(){
        let mut room=Room::default();let(host,mut hr)=channel();let mut h=register(&mut room,&host,1,19);let(a,mut ar)=channel();let one=join(&mut room,&a,2,31,7);while hr.try_recv().is_ok(){}while ar.try_recv().is_ok(){}
        let now=Instant::now();room.receive(&mut h,1,true,&host,&[16,1],now);assert_eq!(ar.try_recv().unwrap(),[16,1]);
        room.disconnected(Role::Host,1,now);assert_eq!(ar.try_recv().unwrap(),[16,3]);
        let code=room.code;let(new_host,mut new_hr)=channel();register(&mut room,&new_host,4,19);assert_eq!(room.code,code);assert_eq!(ar.try_recv().unwrap(),[16,2]);while new_hr.try_recv().is_ok(){}
        let(new_friend,mut new_ar)=channel();assert_eq!(join(&mut room,&new_friend,5,31,7),one);assert_eq!(room.friends.len(),1);room.disconnected(one,2,now);assert!(room.owns(one,5));assert!(!room.owns(one,2));
        room.disconnected(Role::Host,1,now);assert!(room.owns(Role::Host,4));assert_eq!(new_ar.try_recv().unwrap(),[9,2]);
        room.disconnected(one,5,now);room.prune(now+CLIENT_RESUME+Duration::from_secs(1));assert!(room.friends.is_empty());
    }
    #[test]
    fn recycled_client_numbers_do_not_replace_an_existing_friend(){
        let mut room=Room::default();let(host,_hr)=channel();register(&mut room,&host,1,19);
        let(one,_ar)=channel();assert_eq!(join(&mut room,&one,2,31,7),Role::Friend(1));
        room.next_id=u16::MAX;let(two,_br)=channel();assert_eq!(join(&mut room,&two,3,32,8),Role::Friend(2));
        assert_eq!(room.friends.len(),2);assert!(room.owns(Role::Friend(1),2));assert!(room.owns(Role::Friend(2),3));
    }
    #[test]
    fn room_limits_payload_bounds_and_no_cloud_storage(){
        let mut room=Room::default();let(host,_hr)=channel();register(&mut room,&host,1,19);
        for i in 0..MAX_CLIENTS{let(tx,_)=channel();join(&mut room,&tx,2+i as u64,i as u8+1,i as u8+20);}
        let(tx,mut rx)=channel();let mut role=Role::None;let msg=public_request(&request(room.code,88,90)).unwrap().unwrap();assert!(!room.receive(&mut role,20,false,&tx,&msg,Instant::now()));assert_eq!(rx.try_recv().unwrap(),[7,4]);
        let mut cloud=Role::None;let mut hello=vec![20,3];hello.extend_from_slice(&[27;8]);assert!(room.receive(&mut cloud,21,false,&tx,&hello,Instant::now()));assert_eq!(rx.try_recv().unwrap(),[21,27,27,27,27,27,27,27,27]);
        room.receive(&mut cloud,21,false,&tx,&[27],Instant::now());assert_eq!(rx.try_recv().unwrap(),[28]);room.receive(&mut cloud,21,false,&tx,&[22,0],Instant::now());assert_eq!(rx.try_recv().unwrap(),[7,8]);
    }
    async fn binary<S>(ws:&mut tokio_tungstenite::WebSocketStream<S>)->Vec<u8> where S:tokio::io::AsyncRead+tokio::io::AsyncWrite+Unpin{
        match tokio::time::timeout(Duration::from_secs(2),ws.next()).await.unwrap().unwrap().unwrap(){Message::Binary(data)=>data.to_vec(),other=>panic!("unexpected {other:?}")}
    }
    #[tokio::test]
    async fn native_websockets_work_through_the_join_gateway_and_tcp_carrier_and_stop_cleanly(){
        let log:Log=Arc::new(|_|{});let server=Server::bind_at(0,0,log.clone()).await.unwrap();let host_port=server.host.local_addr().unwrap().port();let target=server.guests.local_addr().unwrap().port();let room=server.room.clone();
        // A real TCP relay, separate from the mod's local endpoint, exercises
        // the WebSocket protocol across the same transparent stream boundary.
        let proxy=TcpListener::bind((Ipv4Addr::LOCALHOST,0)).await.unwrap();let proxy_port=proxy.local_addr().unwrap().port();
        let forward=tokio::spawn(async move{let mut tasks=JoinSet::new();loop{let(mut local,_)=proxy.accept().await.unwrap();tasks.spawn(async move{let mut remote=TcpStream::connect((Ipv4Addr::LOCALHOST,target)).await.unwrap();let _=tokio::io::copy_bidirectional(&mut local,&mut remote).await;});}});
        let gateway=Gateway::bind_at(0,proxy_port,log).await.unwrap();let join_port=gateway.listener.local_addr().unwrap().port();let stop=Arc::new(AtomicBool::new(false));let host_task=tokio::spawn(server.run(stop.clone()));let join_task=tokio::spawn(gateway.run(stop.clone()));
        let(mut host,_)=tokio_tungstenite::connect_async(format!("ws://127.0.0.1:{host_port}/")).await.unwrap();let mut reg=vec![1,2];reg.extend_from_slice(&[19;16]);host.send(Message::Binary(reg.into())).await.unwrap();let hello=binary(&mut host).await;assert_eq!(hello[0],2);let code=u32::from_le_bytes(hello[1..5].try_into().unwrap());
        let(mut friend,_)=tokio_tungstenite::connect_async(format!("ws://127.0.0.1:{join_port}/")).await.unwrap();friend.send(Message::Binary(request(code,31,7).into())).await.unwrap();assert_eq!(binary(&mut friend).await,[9,2]);assert_eq!(binary(&mut host).await,frame(17,1,&identity(&[7;16])));
        friend.send(Message::Binary(vec![10,0,255,17].into())).await.unwrap();assert_eq!(binary(&mut host).await,[4,1,0,0,255,17]);host.send(Message::Binary(vec![5,1,0,88,0,255].into())).await.unwrap();assert_eq!(binary(&mut friend).await,[11,88,0,255]);
        {let stats=room.lock().unwrap();assert_eq!((stats.received,stats.sent),(1,1));}
        stop.store(true,Ordering::SeqCst);tokio::time::timeout(Duration::from_secs(2),host_task).await.unwrap().unwrap();tokio::time::timeout(Duration::from_secs(2),join_task).await.unwrap().unwrap();forward.abort();
        assert!(std::net::TcpListener::bind((Ipv4Addr::LOCALHOST,host_port)).is_ok());assert!(std::net::TcpListener::bind((Ipv4Addr::LOCALHOST,join_port)).is_ok());
    }
}
