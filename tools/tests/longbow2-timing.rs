#![allow(dead_code)]
use std::{collections::HashMap, net::{SocketAddr,UdpSocket,TcpListener,TcpStream},io::{Read,Write}, time::{Duration,Instant}};
/* PRODUCTION_ITEMS */

#[test]
fn control_frames_require_the_correct_port_shape_and_live_channel_identity() {
    use games::longbow2_channel_ping::{ChannelPing,Control};
    let mut timer=ChannelPing::new(123);timer.game_bytes(true,20);
    let request=timer.poll(0).unwrap().encode();
    let frame=encode_direct_tcp_frame(DIRECT_TCP_LONGBOW_TIMING,7,9,26210,&request);
    let (kind,sender,channel,port,payload)=decode_direct_tcp_frame(&frame).unwrap();
    assert_eq!((kind,sender,channel,port),(6,7,9,26210));assert!(Control::decode(payload).is_some());
    assert!(decode_direct_tcp_frame(&encode_direct_tcp_frame(kind,7,9,7777,&request)).is_none());
    assert!(decode_direct_tcp_frame(&encode_direct_tcp_frame(kind,0,9,26210,&request)).is_none());
    assert!(decode_direct_tcp_frame(&encode_direct_tcp_frame(kind,7,0,26210,&request)).is_none());
    assert!(decode_direct_tcp_frame(&encode_direct_tcp_frame(kind,7,9,26210,&request[..27])).is_none());
    assert!(decode_direct_tcp_frame(&encode_direct_tcp_frame(255,7,9,26210,&request)).is_none());
    let native=b"native flight data must stay identical";
    let frame=encode_direct_tcp_frame(DIRECT_TCP_DATA,7,9,26210,native);
    assert_eq!(decode_direct_tcp_frame(&frame).unwrap().4,native);
}

fn cross_p2p(sender:&UdpSocket,receiver:&UdpSocket,frame:&[u8],id:u32)->Vec<u8>{
    assert!(gnh_p2p_send_payload(sender,receiver.local_addr().unwrap(),19,23,id,true,frame));
    let mut assemblies=HashMap::new();let mut buffer=[0;65_536];
    loop{
        let(size,_)=receiver.recv_from(&mut buffer).unwrap();
        if let Some((observed,reliable,payload))=gnh_p2p_accept_fragment(&buffer[..size],19,23,&mut assemblies){
            assert_eq!(observed,id);assert!(reliable);return payload;
        }
    }
}

#[test]
fn production_reliable_udp_framing_keeps_control_outside_native_game_data(){
    use games::longbow2_channel_ping::{ChannelPing,Control};
    let a=UdpSocket::bind("127.0.0.1:0").unwrap();let b=UdpSocket::bind("127.0.0.1:0").unwrap();
    b.set_read_timeout(Some(Duration::from_secs(2))).unwrap();a.set_read_timeout(Some(Duration::from_secs(2))).unwrap();
    let mut host=ChannelPing::new(77);let mut join=ChannelPing::new(99);
    let flight:Vec<u8>=(0..32_000).map(|i|(i%251)as u8).collect();host.game_bytes(true,flight.len());
    let request=host.poll(0).unwrap();
    // Deliberately deliver the timing request before its DATA: no acknowledgement
    // until the successful game-write byte barrier is satisfied.
    let wire=cross_p2p(&a,&b,&encode_direct_tcp_frame(6,7,9,26210,&request.encode()),1);
    let (kind,_,_,_,payload)=decode_direct_tcp_frame(&wire).unwrap();assert_eq!(kind,6);
    assert!(join.receive(Control::decode(payload).unwrap(),10).is_none());
    let wire=cross_p2p(&a,&b,&encode_direct_tcp_frame(3,7,9,26210,&flight),2);
    let(kind,_,_,_,payload)=decode_direct_tcp_frame(&wire).unwrap();assert_eq!(kind,3);assert_eq!(payload,flight);
    join.game_bytes(false,payload.len());let ack=join.reply_after_write(25).unwrap();
    let wire=cross_p2p(&b,&a,&encode_direct_tcp_frame(6,8,9,26210,&ack.encode()),3);
    let(kind,_,_,_,payload)=decode_direct_tcp_frame(&wire).unwrap();assert_eq!(kind,6);
    host.receive(Control::decode(payload).unwrap(),40);
    assert!(host.text(40).contains("latest=[40 ms age=0 ms fresh]"));
}


#[test]
fn longbow_udp_flight_roundtrip_survives_tcp_lobby_close_and_keeps_ephemeral_join_port() {
    // Real loopback sockets exercise the two-player UDP proxy topology with
    // production SGT1 encode/decode. This is not a live game/Windows hook test.
    let host_ip = "127.0.0.2";
    let host_game = UdpSocket::bind((host_ip,26210)).unwrap();
    let join_helper = UdpSocket::bind("127.0.0.1:40000").unwrap();
    let join_game = UdpSocket::bind("127.0.0.1:0").unwrap();
    let host_injection = UdpSocket::bind((host_ip,0)).unwrap();
    let wire_a=UdpSocket::bind("127.0.0.1:0").unwrap();
    let wire_b=UdpSocket::bind((host_ip,0)).unwrap();
    for socket in [&host_game,&join_helper,&join_game,&host_injection,&wire_a,&wire_b] {
        socket.set_read_timeout(Some(Duration::from_secs(2))).unwrap();
    }
    let lobby=TcpListener::bind("127.0.0.1:40000").unwrap();
    let host_lobby=TcpListener::bind((host_ip,26210)).unwrap();
    let mut lobby_join=TcpStream::connect(lobby.local_addr().unwrap()).unwrap();
    let(mut lobby_local,_)=lobby.accept().unwrap();
    let mut lobby_carrier=TcpStream::connect(host_lobby.local_addr().unwrap()).unwrap();
    let(mut lobby_host,_)=host_lobby.accept().unwrap();
    for socket in [&lobby_join,&lobby_local,&lobby_carrier,&lobby_host] {socket.set_read_timeout(Some(Duration::from_secs(2))).unwrap();}
    lobby_join.write_all(b"lobby").unwrap();let mut tcp_bytes=[0;5];lobby_local.read_exact(&mut tcp_bytes).unwrap();
    lobby_carrier.write_all(&tcp_bytes).unwrap();lobby_host.read_exact(&mut tcp_bytes).unwrap();assert_eq!(&tcp_bytes,b"lobby");
    drop(lobby_host);drop(lobby_join);drop(lobby_local);drop(lobby_carrier);drop(lobby);drop(host_lobby);
    // The TCP lobby has ended before the first flight packet. UDP channel
    // lifetime is independent. Reuse the observed local source for replies.
    let request=b"\x0c\x01\x00\x12\x10\x10\x10";
    let reply=b"\x0b\x02\x00\x12\x10\x10\x10";
    let mut buffer=[0;4096];let channel=0x12345678;
    join_game.send_to(request,join_helper.local_addr().unwrap()).unwrap();
    let(n,join_source)=join_helper.recv_from(&mut buffer).unwrap();
    assert_eq!(join_source,join_game.local_addr().unwrap());
    assert_ne!(join_source.port(),40000);
    let frame=encode_direct_game_datagram(DIRECT_GAME_CLIENT_TO_HOST,channel,26210,&buffer[..n]);
    wire_a.send_to(&frame,wire_b.local_addr().unwrap()).unwrap();
    let(n,_)=wire_b.recv_from(&mut buffer).unwrap();
    let(kind,id,port,source,payload)=decode_direct_game_datagram(&buffer[..n]).unwrap();
    assert_eq!((kind,id,port,source),(DIRECT_GAME_CLIENT_TO_HOST,channel,26210,None));
    assert_eq!(payload,request);
    host_injection.send_to(payload,(host_ip,port)).unwrap();
    let(n,learned_peer)=host_game.recv_from(&mut buffer).unwrap();
    assert_eq!(&buffer[..n],request);
    assert_eq!(learned_peer,host_injection.local_addr().unwrap());
    host_game.send_to(reply,learned_peer).unwrap();
    let(n,host_source)=host_injection.recv_from(&mut buffer).unwrap();
    assert_eq!(host_source,host_game.local_addr().unwrap());
    let frame=encode_direct_game_datagram(DIRECT_GAME_HOST_TO_CLIENT,channel,26210,&buffer[..n]);
    wire_b.send_to(&frame,wire_a.local_addr().unwrap()).unwrap();
    let(n,_)=wire_a.recv_from(&mut buffer).unwrap();
    let(kind,id,port,source,payload)=decode_direct_game_datagram(&buffer[..n]).unwrap();
    assert_eq!((kind,id,port,source),(DIRECT_GAME_HOST_TO_CLIENT,channel,26210,None));
    join_helper.send_to(payload,join_source).unwrap();
    let(n,source)=join_game.recv_from(&mut buffer).unwrap();
    assert_eq!(&buffer[..n],reply);
    assert_eq!(source,join_helper.local_addr().unwrap());
}

#[test]
fn longbow_host_can_resume_first_after_120_seconds_and_ten_minutes_on_the_same_native_peer() {
    let host_game=UdpSocket::bind("127.0.0.3:26210").unwrap();
    let injection=UdpSocket::bind("127.0.0.1:0").unwrap();
    let join_helper=UdpSocket::bind("127.0.0.1:0").unwrap();
    let join_game=UdpSocket::bind("127.0.0.1:0").unwrap();
    for socket in [&host_game,&injection,&join_helper,&join_game] {
        socket.set_read_timeout(Some(Duration::from_secs(2))).unwrap();
    }
    // Let the game learn the actual helper-owned peer, then stop all JOIN
    // traffic. Resuming must work from HOST without a fresh JOIN packet to
    // recreate an expired socket or advertise a different source port.
    let key=(0x12345678,26210);
    let started=Instant::now();let mut sessions=HashMap::new();
    injection.send_to(b"flight admission",host_game.local_addr().unwrap()).unwrap();
    let mut buffer=[0;512];let(n,remembered_peer)=host_game.recv_from(&mut buffer).unwrap();
    assert_eq!(&buffer[..n],b"flight admission");
    sessions.insert(key,DirectHostSession{socket:injection,last_seen:started});
    for seconds in [119,120,125,180,600] {
        // Advance the clock used by the real production pruning function;
        // no two-minute wall-clock sleep or game keepalive is involved.
        prune_direct_host_sessions("longbow2",&mut sessions,started+Duration::from_secs(seconds));
        let session=sessions.get(&key).expect("Longbow peer disappeared during pause");
        assert_eq!(session.socket.local_addr().unwrap(),remembered_peer);
        let reply=format!("native HOST resume after {seconds}s");
        host_game.send_to(reply.as_bytes(),remembered_peer).unwrap();
        let(n,source)=session.socket.recv_from(&mut buffer).unwrap();
        assert_eq!(source,host_game.local_addr().unwrap());
        let wire=encode_direct_game_datagram(DIRECT_GAME_HOST_TO_CLIENT,key.0,key.1,&buffer[..n]);
        let(kind,channel,port,_,payload)=decode_direct_game_datagram(&wire).unwrap();
        assert_eq!((kind,channel,port),(DIRECT_GAME_HOST_TO_CLIENT,key.0,key.1));
        join_helper.send_to(payload,join_game.local_addr().unwrap()).unwrap();
        let(n,source)=join_game.recv_from(&mut buffer).unwrap();
        assert_eq!(&buffer[..n],reply.as_bytes());assert_eq!(source,join_helper.local_addr().unwrap());
    }
    // The room owns the reservation. Stop/reset drops its map and really
    // releases the UDP socket, rather than leaving a process-global cache.
    sessions.clear();
    let released=UdpSocket::bind(remembered_peer).expect("Room stop left the reserved peer socket open");
    drop(released);
}

#[test]
fn unrelated_profiles_and_ports_keep_the_existing_120_second_expiry() {
    for (profile,port) in [("prey_2017_coop",27015),("gothic_coop",57005),
        ("custom",26210),("longbow2",26211),("longbow2_other",26210)] {
        let started=Instant::now();let mut sessions=HashMap::new();
        let socket=UdpSocket::bind("127.0.0.1:0").unwrap();let address=socket.local_addr().unwrap();
        sessions.insert((7,port),DirectHostSession{socket,last_seen:started});
        prune_direct_host_sessions(profile,&mut sessions,started+Duration::from_secs(119));
        assert_eq!(sessions.len(),1,"{profile}/{port}");
        prune_direct_host_sessions(profile,&mut sessions,started+Duration::from_secs(120));
        assert!(sessions.is_empty(),"{profile}/{port} gained the Longbow exception");
        let released=UdpSocket::bind(address).unwrap();drop(released);
    }
}

#[test]
fn longbow_paused_players_keep_distinct_sockets_and_active_traffic_still_works() {
    let now=Instant::now();let game=UdpSocket::bind("127.0.0.1:0").unwrap();
    let mut sessions=HashMap::new();let mut endpoints=Vec::new();
    for channel in [7,8] {
        let socket=UdpSocket::bind("127.0.0.1:0").unwrap();
        socket.set_read_timeout(Some(Duration::from_secs(2))).unwrap();endpoints.push(socket.local_addr().unwrap());
        sessions.insert((channel,26210),DirectHostSession{socket,last_seen:now});
    }
    assert_ne!(endpoints[0],endpoints[1]);
    prune_direct_host_sessions("longbow2",&mut sessions,now+Duration::from_secs(300));
    for (index,channel) in [7,8].into_iter().enumerate() {
        game.send_to(&[channel as u8],endpoints[index]).unwrap();
        let mut bytes=[0;8];let(n,source)=sessions[&(channel,26210)].socket.recv_from(&mut bytes).unwrap();
        assert_eq!(&bytes[..n],&[channel as u8]);assert_eq!(source,game.local_addr().unwrap());
    }
    sessions.clear();
    for address in endpoints {let released=UdpSocket::bind(address).unwrap();drop(released);}
}
