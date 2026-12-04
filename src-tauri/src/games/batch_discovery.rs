//! Relays unsolicited LAN announcements without broadcasting them on a NIC.
//! Subscription records stay inside GNH and cannot be injected into a game.
use super::batch_lan::Route;
use std::{collections::HashMap, io, net::{Ipv4Addr, UdpSocket}, time::{Duration, Instant}};
const SUBSCRIBE: &[u8] = b"GNH-BATCH-DISCOVERY-1";
const TTL: Duration = Duration::from_secs(12);
pub struct Discovery {
    host: bool, game_ip: Ipv4Addr, sockets: Vec<(u16, UdpSocket)>, subscribers: HashMap<(u32,u16),Instant>,
    latest: HashMap<u16,(Instant,Vec<u8>)>, last_subscribe: Option<Instant>,
}
impl Discovery {
    pub fn bind(route: Route, host: bool, base: u16) -> io::Result<Self> {
        let mut sockets = Vec::new();
        for &port in route.discovery {
            let offset = route.udp.iter().position(|native| *native == port).ok_or_else(|| io::Error::new(io::ErrorKind::InvalidInput,"Missing discovery endpoint"))?;
            let endpoint = if host { (Ipv4Addr::LOCALHOST,base.checked_add(offset as u16).ok_or_else(||io::Error::new(io::ErrorKind::InvalidInput,"Discovery port overflow"))?) }
                else { (Ipv4Addr::new(127,0,0,2),port) };
            let socket = UdpSocket::bind(endpoint)?; socket.set_nonblocking(true)?; sockets.push((port,socket));
        }
        Ok(Self {host,game_ip:super::batch_lan::join_game_ip(route.key),sockets,subscribers:HashMap::new(),latest:HashMap::new(),last_subscribe:None})
    }
    pub fn tick(&mut self, channel: u32, mut send: impl FnMut(bool,u32,u16,&[u8])) {
        let now=Instant::now();
        self.subscribers.retain(|_,seen|now.duration_since(*seen)<TTL);
        let subscribe_due=self.last_subscribe.is_none_or(|previous|now.duration_since(previous)>=Duration::from_secs(2));
        let mut buffer=[0_u8;65507];
        for (port,socket) in &self.sockets {
            if !self.host {
                if subscribe_due {
                    send(false,channel,*port,SUBSCRIBE);
                }
                continue;
            }
            for _ in 0..32 {
                let Ok((size,source))=socket.recv_from(&mut buffer) else {break};
                if size==0 || !source.ip().is_loopback() || buffer[..size]==*SUBSCRIBE {continue}
                self.latest.insert(*port,(now,buffer[..size].to_vec()));
                for &(peer,selected) in self.subscribers.keys() {
                    if selected==*port {send(true,peer,*port,&buffer[..size]);}
                }
            }
        }
        if !self.host && subscribe_due {self.last_subscribe=Some(now);}
    }
    /// Some(false) means a GNH-only control record was consumed; None means a
    /// normal game query/reply, which must continue on its own socket channel.
    pub fn receive(&mut self, from_host:bool, channel:u32, local_channel:u32, port:u16, payload:&[u8], mut reply:impl FnMut(&[u8])) -> Option<bool> {
        if !self.sockets.iter().any(|(native,_)|*native==port) {return None}
        if self.host && !from_host && payload==SUBSCRIBE {
            let now=Instant::now();
            self.subscribers.retain(|_,seen|now.duration_since(*seen)<TTL);
            if self.subscribers.len()<64 || self.subscribers.contains_key(&(channel,port)) {
                self.subscribers.insert((channel,port),now);
                if let Some((seen,packet))=self.latest.get(&port) {if now.duration_since(*seen)<Duration::from_secs(10) {reply(packet)}}
            }
            Some(false)
        } else if !self.host && from_host && channel==local_channel {
            let socket=&self.sockets.iter().find(|(native,_)|*native==port)?.1;
            Some(payload!=SUBSCRIBE && socket.send_to(payload,(self.game_ip,port)).is_ok())
        } else {None}
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn unsolicited_announcement_uses_gnh_and_is_returned_only_to_the_local_browser() {
        let route=super::super::batch_lan::by_key(55015).unwrap();
        let reservation=UdpSocket::bind((Ipv4Addr::LOCALHOST,0)).unwrap();let base=reservation.local_addr().unwrap().port();drop(reservation);
        let mut host=Discovery::bind(route,true,base).unwrap();let mut join=Discovery::bind(route,false,base).unwrap();
        let game=UdpSocket::bind((Ipv4Addr::new(127,0,0,3),9741)).unwrap();game.set_read_timeout(Some(Duration::from_millis(100))).unwrap();
        let native_host=UdpSocket::bind((Ipv4Addr::new(127,0,0,3),0)).unwrap();
        let mut subscriptions=0;
        join.tick(44,|reply,channel,port,payload|{assert!(!reply);subscriptions+=1;assert_eq!(host.receive(false,channel,0,port,payload,|_|panic!("no cached native packet yet")),Some(false));});
        join.tick(44,|_,_,_,_|panic!("subscription repeated every render tick"));
        assert_eq!(subscriptions,1);
        let mut buffer=[0_u8;1024];assert!(game.recv_from(&mut buffer).is_err(),"GNH control packet leaked into the game");
        native_host.send_to(b"captured-native-room",(Ipv4Addr::LOCALHOST,base)).unwrap();
        host.tick(0,|reply,channel,port,payload|{assert!(reply);assert_eq!(join.receive(true,channel,44,port,payload,|_|unreachable!()),Some(true));});
        let (size,source)=game.recv_from(&mut buffer).unwrap();assert_eq!(&buffer[..size],b"captured-native-room");assert_eq!(source.to_string(),"127.0.0.2:9741");
        assert_eq!(join.receive(true,45,44,9741,b"wrong-channel",|_|unreachable!()),None);
        assert!(game.recv_from(&mut buffer).is_err());
    }
}
