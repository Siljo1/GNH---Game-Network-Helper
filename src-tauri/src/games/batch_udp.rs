//! Native UDP endpoints for the new LAN profiles.
//!
//! A game socket can send to several server ports. Its HOST-side socket belongs
//! to (player, source port), not to an individual discovery/gameplay channel.
use super::batch_lan::{HostPeers, Route};
use std::{
    collections::HashMap,
    io,
    net::{Ipv4Addr, SocketAddrV4, UdpSocket},
    time::{Duration, Instant},
};

const MAX_ENDPOINTS: usize = 512;

struct Channel { id: u32, seen: Instant, target: SocketAddrV4, owner: Option<u32> }
struct Endpoint { socket: UdpSocket, channels: HashMap<u16, Channel> }

pub struct HostUdp {
    route: Route,
    peers: HostPeers,
    targets: super::local_udp_target::Targets,
    ttl: Duration,
    endpoints: HashMap<(u32, u16), Endpoint>,
}

pub struct Delivery {
    pub endpoint: SocketAddrV4,
    pub target: SocketAddrV4,
    pub owner: Option<u32>,
    pub new_channel: bool,
}

#[derive(Default)]
pub struct Poll { pub received: u64, pub dropped: u64 }

impl HostUdp {
    pub fn new(route: Route, peers: HostPeers, target: Ipv4Addr, ttl: Duration) -> Self {
        Self { route, peers, targets: super::local_udp_target::Targets::new(route.key, target), ttl, endpoints: HashMap::new() }
    }

    pub fn deliver(&mut self, peer: u32, source_port: u16, port: u16, channel: u32,
                   payload: &[u8], now: Instant) -> io::Result<Delivery> {
        let target = self.targets.resolve(port, now);
        self.deliver_to(peer, source_port, port, channel, payload, now, target)
    }

    fn deliver_to(&mut self, peer: u32, source_port: u16, port: u16, channel: u32,
                   payload: &[u8], now: Instant, target: super::local_udp_target::Target) -> io::Result<Delivery> {
        if peer == 0 || source_port == 0 || channel == 0 || payload.is_empty()
            || !self.route.udp.contains(&port) {
            return Err(io::Error::new(io::ErrorKind::InvalidInput, "Invalid native UDP route"));
        }
        let key = (peer, source_port);
        if !self.endpoints.contains_key(&key) {
            self.prune(now);
            if self.endpoints.len() >= MAX_ENDPOINTS {
                return Err(io::Error::new(io::ErrorKind::WouldBlock, "Native UDP endpoint limit reached"));
            }
            let ip = self.peers.address(peer).ok_or_else(||
                io::Error::new(io::ErrorKind::AddrNotAvailable, "No local player identity available"))?;
            let socket = bind_dp8_host_socket(self.route.key, ip, source_port, target.address)?;
            socket.set_nonblocking(true)?;
            self.endpoints.insert(key, Endpoint { socket, channels: HashMap::new() });
        }
        let endpoint = self.endpoints.get_mut(&key).unwrap();
        let ip = match endpoint.socket.local_addr()? {
            std::net::SocketAddr::V4(address) => address,
            _ => unreachable!("IPv4 endpoint"),
        };
        let native = super::batch_lan::host_payload(self.route.key, port, *ip.ip(), payload);
        let sent = endpoint.socket.send_to(&native, target.address)?;
        if sent != native.len() {
            return Err(io::Error::new(io::ErrorKind::WriteZero, "Incomplete native UDP datagram"));
        }
        let new_channel = endpoint.channels.get(&port).is_none_or(|old| old.id != channel || old.target != target.address || old.owner != target.owner);
        endpoint.channels.insert(port, Channel { id: channel, seen: now, target: target.address, owner: target.owner });
        Ok(Delivery { endpoint: ip, target: target.address, owner: target.owner, new_channel })
    }

    /// Only a real reply from a configured local server port is returned.
    pub fn poll(&mut self, buffer: &mut [u8], now: Instant,
                mut send: impl FnMut(u32, u16, u16, &[u8])) -> Poll {
        let mut result = Poll::default();
        for endpoint in self.endpoints.values_mut() {
            for _ in 0..64 {
                let (size, source) = match endpoint.socket.recv_from(buffer) {
                    Ok(value) => value,
                    Err(error) if error.kind() == io::ErrorKind::WouldBlock => break,
                    Err(_) => { result.dropped += 1; break; },
                };
                if size == 0 {
                    result.dropped += 1;
                    continue;
                }
                // Discovery and gameplay share a socket, but never their reply
                // channel. Match the actual server source port before forwarding.
                let source_port = source.port();
                let source_v4 = match source { std::net::SocketAddr::V4(addr) => addr, _ => { result.dropped += 1; continue; } };
                let mut exact = endpoint.channels.iter().filter(|(_, channel)| channel.target == source_v4)
                    .map(|(&port, _)| port);
                let first = exact.next();
                let unique = first.is_some() && exact.next().is_none();
                let request_port = if unique { first.unwrap() }
                    else if self.route.key == 55010 && source_port == 34298
                        && buffer[..size].starts_with(b"GTR2_Response")
                        && endpoint.channels.get(&34297).is_some_and(|route| route.target.ip() == source_v4.ip()) { 34297 }
                    else { result.dropped += 1; continue; };
                let channel = endpoint.channels.get_mut(&request_port).unwrap();
                if now.saturating_duration_since(channel.seen) >= self.ttl {
                    result.dropped += 1;
                    continue;
                }
                channel.seen = now;
                send(channel.id, request_port, source_port, &buffer[..size]);
                result.received += 1;
            }
        }
        result
    }

    pub fn prune(&mut self, now: Instant) {
        self.endpoints.retain(|_, endpoint| {
            endpoint.channels.retain(|_, channel| now.saturating_duration_since(channel.seen) < self.ttl);
            !endpoint.channels.is_empty()
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn game() -> UdpSocket {
        let socket = UdpSocket::bind((Ipv4Addr::LOCALHOST, 0)).unwrap();
        socket.set_read_timeout(Some(Duration::from_millis(250))).unwrap();
        socket
    }
    fn source_port() -> u16 {
        UdpSocket::bind((Ipv4Addr::new(127,0,0,2),0)).unwrap().local_addr().unwrap().port()
    }
    fn route(a: u16, b: u16) -> Route {
        Route { key: 55014, udp: Box::leak(vec![a,b].into_boxed_slice()), tcp: &[], discovery: &[] }
    }

    #[test]
    fn one_player_socket_can_query_two_ports_and_receive_reverse_order_replies() {
        let a=game(); let b=game(); let p=a.local_addr().unwrap().port(); let q=b.local_addr().unwrap().port();
        let mut bridge=HostUdp::new(route(p,q),HostPeers::default(),Ipv4Addr::LOCALHOST,Duration::from_secs(120));
        let now=Instant::now(); let source=source_port();
        let first=bridge.deliver(7,source,p,101,b"browser-one",now).unwrap();
        let second=bridge.deliver(7,source,q,102,b"browser-two",now).unwrap();
        assert_eq!(first.endpoint,second.endpoint);
        assert_eq!(bridge.endpoints.len(),1,"same source port must not bind twice");
        let mut buf=[0_u8;100];
        let (n,from_a)=a.recv_from(&mut buf).unwrap();assert_eq!(&buf[..n],b"browser-one");
        let (n,from_b)=b.recv_from(&mut buf).unwrap();assert_eq!(&buf[..n],b"browser-two");
        assert_eq!(from_a,from_b);assert_eq!(from_a.port(),source);
        b.send_to(b"reply-two",from_b).unwrap();a.send_to(b"reply-one",from_a).unwrap();
        let mut replies=Vec::new();
        bridge.poll(&mut buf,now,|channel,port,source,data|{ assert_eq!(port,source); replies.push((channel,port,data.to_vec())); });
        replies.sort();assert_eq!(replies,vec![(101,p,b"reply-one".to_vec()),(102,q,b"reply-two".to_vec())]);
    }

    #[test]
    fn separate_browser_sockets_players_and_replaced_channels_do_not_steal_replies() {
        let a=game();let b=game();let p=a.local_addr().unwrap().port();let q=b.local_addr().unwrap().port();
        let peers=HostPeers::default();let mut bridge=HostUdp::new(route(p,q),peers.clone(),Ipv4Addr::LOCALHOST,Duration::from_secs(120));
        let now=Instant::now();let source=source_port();
        let first=bridge.deliver(7,source,p,11,b"first",now).unwrap();
        let other=bridge.deliver(8,source,p,12,b"second-player",now).unwrap();
        assert_eq!(first.endpoint.port(),other.endpoint.port());assert_ne!(first.endpoint.ip(),other.endpoint.ip());
        assert_eq!(Some(*first.endpoint.ip()),peers.address(7));
        let mut buf=[0_u8;100];
        for _ in 0..2 {let (_,from)=a.recv_from(&mut buf).unwrap();a.send_to(b"answer",from).unwrap();}
        let mut ids=Vec::new();bridge.poll(&mut buf,now,|channel,_,_,_|ids.push(channel));ids.sort();assert_eq!(ids,vec![11,12]);
        assert!(bridge.deliver(7,source,p,13,b"new-browser-channel",now).unwrap().new_channel);
        let (_,from)=a.recv_from(&mut buf).unwrap();a.send_to(b"new-answer",from).unwrap();
        let mut ids=Vec::new();bridge.poll(&mut buf,now,|channel,_,_,_|ids.push(channel));assert_eq!(ids,vec![13]);
    }

    #[test]
    fn bmw_cross_port_browser_reply_keeps_request_channel_and_real_source_port() {
        let game = UdpSocket::bind((Ipv4Addr::LOCALHOST,34297)).unwrap();
        let response = UdpSocket::bind((Ipv4Addr::LOCALHOST,34298)).unwrap();
        game.set_read_timeout(Some(Duration::from_millis(250))).unwrap();
        let route = super::super::batch_lan::by_key(55010).unwrap();
        let mut bridge=HostUdp::new(route,HostPeers::default(),Ipv4Addr::LOCALHOST,Duration::from_secs(120));
        let now=Instant::now(); let source=source_port();
        bridge.deliver(77,source,34297,61,b"GTR2_Direct_IP_Search\0",now).unwrap();
        let mut buffer=[0_u8;256]; let (_,from)=game.recv_from(&mut buffer).unwrap();
        response.send_to(b"GTR2_Response\xffroom\0",from).unwrap();
        let mut replies=Vec::new();
        bridge.poll(&mut buffer,now,|channel,request,source,payload|replies.push((channel,request,source,payload.to_vec())));
        assert_eq!(replies,vec![(61,34297,34298,b"GTR2_Response\xffroom\0".to_vec())]);
        response.send_to(b"not a BMW discovery reply",from).unwrap();
        let result=bridge.poll(&mut buffer,now,|_,_,_,_|panic!("unknown cross-port response leaked"));
        assert_eq!(result.dropped,1);
        assert_eq!(super::super::batch_lan::reply_source_port(55010,34297,34298),34298);
        assert_eq!(super::super::batch_lan::reply_source_port(55014,17479,21575),17479);
    }

    #[test]
    fn expired_endpoints_release_the_socket_and_unknown_game_ports_are_rejected() {
        let a=game();let b=game();let p=a.local_addr().unwrap().port();let q=b.local_addr().unwrap().port();
        let mut bridge=HostUdp::new(route(p,q),HostPeers::default(),Ipv4Addr::LOCALHOST,Duration::from_secs(1));
        let now=Instant::now();let source=source_port();
        let endpoint=bridge.deliver(7,source,p,1,b"request",now).unwrap().endpoint;
        assert!(bridge.deliver(7,source,0,2,b"bad-port",now).is_err());
        assert!(bridge.deliver(7,0,p,2,b"bad-source",now).is_err());
        assert!(bridge.deliver(0,source,p,2,b"bad-player",now).is_err());
        let mut buffer=[0_u8;100];let (_,from)=a.recv_from(&mut buffer).unwrap();
        b.send_to(b"unrequested-port",from).unwrap();
        let report=bridge.poll(&mut buffer,now,|_,_,_,_|panic!("unrequested reply leaked"));assert_eq!(report.dropped,1);
        bridge.prune(now+Duration::from_secs(2));assert!(bridge.endpoints.is_empty());
        let _released=UdpSocket::bind(endpoint).unwrap();
    }

    #[test]
    fn a_pid_selected_listener_keeps_its_logical_channel_when_address_and_port_differ() {
        let game = UdpSocket::bind((Ipv4Addr::new(127,0,0,4),0)).unwrap();
        game.set_read_timeout(Some(Duration::from_millis(250))).unwrap();
        let actual = match game.local_addr().unwrap() { std::net::SocketAddr::V4(a) => a, _ => unreachable!() };
        let logical = 2302;
        let route = Route { key: 55019, udp: &[2302], tcp: &[], discovery: &[] };
        let mut bridge = HostUdp::new(route,HostPeers::default(),Ipv4Addr::LOCALHOST,Duration::from_secs(60));
        let now = Instant::now(); let source = source_port();
        let delivery = bridge.deliver_to(7,source,logical,101,b"native connect",now,
            super::super::local_udp_target::Target { address: actual, owner: Some(17) }).unwrap();
        assert_eq!(delivery.target,actual);
        assert_eq!(delivery.owner,Some(17));
        let mut buffer=[0_u8;256];
        let (n,peer)=game.recv_from(&mut buffer).unwrap(); assert_eq!(&buffer[..n],b"native connect");
        game.send_to(b"native connected",peer).unwrap();
        let mut replies=Vec::new();
        bridge.poll(&mut buffer,now,|channel,port,source,payload| replies.push((channel,port,source,payload.to_vec())));
        assert_eq!(replies,vec![(101,logical,actual.port(),b"native connected".to_vec())]);
        assert_eq!(super::super::batch_lan::reply_source_port(55019,logical,actual.port()),logical);
        let unrelated=UdpSocket::bind((Ipv4Addr::LOCALHOST,0)).unwrap();
        unrelated.send_to(b"not the selected game",peer).unwrap();
        assert_eq!(bridge.poll(&mut buffer,now,|_,_,_,_|panic!("foreign reply accepted")).dropped,1);
    }
}

// GNH-DP8-NATIVE-HOST-FIX-2: exact local HOST interface, stable per-player socket.
fn bind_dp8_host_socket(
    route: u16,
    peer_ip: Ipv4Addr,
    source_port: u16,
    target: SocketAddrV4,
) -> io::Result<UdpSocket> {
    if !super::dp8_session::enabled(route) {
        return UdpSocket::bind((peer_ip, source_port));
    }
    // Match the unmodified native HOST listener's adapter. The parent bridge
    // supplies its selected local IPv4 for wildcard listeners as well.
    let local_ip = *target.ip();
    if local_ip.is_unspecified() || local_ip.is_multicast() || local_ip.is_broadcast() {
        return Err(io::Error::new(io::ErrorKind::InvalidInput, "Invalid native HOST IPv4 target"));
    }
    if source_port == target.port() {
        return UdpSocket::bind((local_ip, 0));
    }
    match UdpSocket::bind((local_ip, source_port)) {
        Ok(socket) => Ok(socket),
        Err(error) if matches!(error.kind(), io::ErrorKind::AddrInUse | io::ErrorKind::PermissionDenied) => {
            UdpSocket::bind((local_ip, 0))
        }
        Err(error) => Err(error),
    }
}

#[cfg(test)]
mod dp8_host_socket_fix_tests {
    use super::*;
    fn socket() -> UdpSocket {
        let socket = UdpSocket::bind((Ipv4Addr::LOCALHOST, 0)).unwrap();
        socket.set_read_timeout(Some(Duration::from_secs(1))).unwrap();
        socket
    }
    fn address(socket: &UdpSocket) -> SocketAddrV4 {
        match socket.local_addr().unwrap() {
            std::net::SocketAddr::V4(address) => address,
            _ => panic!("expected IPv4"),
        }
    }
    #[test]
    fn discovery_and_connect_round_trip_without_competing_with_host_port() {
        let game = socket();
        let target = address(&game);
        let proxy = bind_dp8_host_socket(55019, Ipv4Addr::new(127,0,0,2), target.port(), target).unwrap();
        proxy.set_read_timeout(Some(Duration::from_secs(1))).unwrap();
        let endpoint = address(&proxy);
        assert_eq!(*endpoint.ip(), Ipv4Addr::LOCALHOST);
        assert_ne!(endpoint.port(), target.port());
        let query = [0x00,0x02,0x81,0xbc,0x01,0xa6,0x75,0x2c,0xd4,0xa1,0x96,0xea,0x40,0xb7,0x10,0xcd,0xd0,0x9a,0xc6,0xce,0xb8];
        let connect = [0x88,0x01,0,0,6,0,1,0,0xb4,0xef,0x40,5,0x31,0xc7,0x71,0x0f];
        let mut buffer = [0_u8;256];
        for payload in [&query[..], &connect[..], &connect[..]] {
            assert_eq!(proxy.send_to(payload,target).unwrap(),payload.len());
            let (length,source)=game.recv_from(&mut buffer).unwrap();
            assert_eq!(&buffer[..length],payload);
            assert_eq!(source,std::net::SocketAddr::V4(endpoint));
            game.send_to(&buffer[..length],source).unwrap();
            let (length,source)=proxy.recv_from(&mut buffer).unwrap();
            assert_eq!(&buffer[..length],payload);
            assert_eq!(source,std::net::SocketAddr::V4(target));
        }
    }
    #[test]
    fn hd2_can_keep_available_native_ports_on_two_independent_channels() {
        let control_game=socket();let gameplay_game=socket();
        let native_control=address(&socket()).port();
        let control=bind_dp8_host_socket(55020,Ipv4Addr::new(127,0,0,2),native_control,address(&control_game)).unwrap();
        let native_gameplay=address(&socket()).port();
        let gameplay=bind_dp8_host_socket(55020,Ipv4Addr::new(127,0,0,2),native_gameplay,address(&gameplay_game)).unwrap();
        assert_eq!(*address(&control).ip(),Ipv4Addr::LOCALHOST);
        assert_eq!(*address(&gameplay).ip(),Ipv4Addr::LOCALHOST);
        assert_eq!(address(&control).port(),native_control);
        assert_eq!(address(&gameplay).port(),native_gameplay);
        assert_ne!(address(&control),address(&gameplay));
        control.send_to(b"control",control_game.local_addr().unwrap()).unwrap();
        gameplay.send_to(b"gameplay",gameplay_game.local_addr().unwrap()).unwrap();
        let mut data=[0_u8;32];
        let (n,from)=control_game.recv_from(&mut data).unwrap();assert_eq!(&data[..n],b"control");assert_eq!(from,control.local_addr().unwrap());
        let (n,from)=gameplay_game.recv_from(&mut data).unwrap();assert_eq!(&data[..n],b"gameplay");assert_eq!(from,gameplay.local_addr().unwrap());
    }
    #[test]
    fn separate_players_can_reuse_a_native_source_port() {
        let game=socket();let target=address(&game);
        let first=bind_dp8_host_socket(55019,Ipv4Addr::new(127,0,0,2),target.port(),target).unwrap();
        let second=bind_dp8_host_socket(55019,Ipv4Addr::new(127,0,0,3),target.port(),target).unwrap();
        assert_ne!(first.local_addr().unwrap(),second.local_addr().unwrap());
        let native=address(&socket()).port();
        let occupied=bind_dp8_host_socket(55020,Ipv4Addr::new(127,0,0,2),native,target).unwrap();
        let fallback=bind_dp8_host_socket(55020,Ipv4Addr::new(127,0,0,3),native,target).unwrap();
        assert_eq!(address(&occupied).port(),native);assert_ne!(address(&fallback).port(),native);
    }
    #[test]
    fn other_routes_retain_their_virtual_ip_and_exact_source_port() {
        let game=socket();let target=address(&game);let peer=Ipv4Addr::new(127,0,0,2);
        for route in [55010,55011,55012,55013,55014,55015,55016,55017,55021,55022,55023,55024,55026] {
            let proxy=bind_dp8_host_socket(route,peer,target.port(),target).unwrap();
            assert_eq!(*address(&proxy).ip(),peer);assert_eq!(address(&proxy).port(),target.port());
        }
    }
}

#[cfg(test)]
mod dp8_native_host_adapter_tests {
    use super::*;
    fn address(socket: &UdpSocket) -> SocketAddrV4 {
        match socket.local_addr().unwrap() {
            std::net::SocketAddr::V4(address) => address,
            _ => panic!("expected IPv4"),
        }
    }
    #[test]
    fn host_proxy_tracks_the_actual_listener_ip_and_retains_one_connection() {
        // Use another locally bindable address to catch a hard-coded 127.0.0.1.
        let local = Ipv4Addr::new(127,0,0,4);
        let game = UdpSocket::bind((local,0)).unwrap();
        game.set_read_timeout(Some(Duration::from_secs(1))).unwrap();
        for route in [55019,55020] {
            let target=address(&game);
            let proxy=bind_dp8_host_socket(route,Ipv4Addr::new(127,0,0,2),target.port(),target).unwrap();
            proxy.set_read_timeout(Some(Duration::from_secs(1))).unwrap();
            let endpoint=address(&proxy);
            assert_eq!(*endpoint.ip(),local);assert_ne!(endpoint.port(),target.port());
            for payload in [b"\x00\x02query".as_slice(),b"\x88\x01connect".as_slice(),b"\x88\x01retry".as_slice()] {
                proxy.send_to(payload,target).unwrap();
                let mut buffer=[0_u8;64];let (n,source)=game.recv_from(&mut buffer).unwrap();
                assert_eq!(&buffer[..n],payload);assert_eq!(source,std::net::SocketAddr::V4(endpoint));
                game.send_to(&buffer[..n],source).unwrap();
                let (n,source)=proxy.recv_from(&mut buffer).unwrap();assert_eq!(&buffer[..n],payload);
                assert_eq!(source,std::net::SocketAddr::V4(target));
            }
        }
    }
    #[test]
    fn other_profiles_keep_the_existing_virtual_player_endpoint() {
        let game=UdpSocket::bind((Ipv4Addr::new(127,0,0,4),0)).unwrap();let target=address(&game);
        let peer=Ipv4Addr::new(127,0,0,2);
        for route in [55010,55014,55017,55021,55022,55023,55024,55026] {
            let proxy=bind_dp8_host_socket(route,peer,target.port(),target).unwrap();
            assert_eq!(*address(&proxy).ip(),peer);assert_eq!(address(&proxy).port(),target.port());
        }
    }
    #[test]
    fn invalid_host_targets_are_rejected_for_the_two_scoped_profiles() {
        for route in [55019,55020] {for ip in [Ipv4Addr::UNSPECIFIED,Ipv4Addr::BROADCAST,Ipv4Addr::new(239,0,0,1)] {
            assert!(bind_dp8_host_socket(route,Ipv4Addr::new(127,0,0,2),2302,SocketAddrV4::new(ip,2302)).is_err());
        }}
    }
}
