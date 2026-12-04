//! Jazz2's TCP/IP mode uses a TCP join request containing a separate UDP return
//! port. Carry both sockets over one GNH TCP stream so UDP cannot bypass GNH.
//! The nine-byte native join header is reassembled before changing only UDPbind.
//! Reference: https://www.jazz2online.com/wiki/TCP_Protocol (join request 0x0f).

use crate::games::{GameId, GamePolicy, GameSpec};
use std::collections::VecDeque;
use std::io::{self, Read, Write};
use std::net::{Ipv4Addr, Shutdown, SocketAddr, SocketAddrV4, TcpListener, TcpStream, UdpSocket};
use std::sync::{Arc, atomic::{AtomicBool, Ordering}};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant};

#[path = "jazz2_socket_routes.rs"]
mod socket_routes;
#[path = "jazz2_tcp_pacing.rs"]
mod tcp_pacing;

pub const PROFILE: &str = "jazz_jackrabbit_2";
pub const GAME_PORT: u16 = 10052;
pub const TUNNEL_PORT: u16 = 41052;
pub const SPEC: GameSpec = GameSpec {
    id: GameId::JazzJackrabbit2, profile: PROFILE, policy: GamePolicy::GENERIC,
};
const MAGIC: &[u8; 8] = b"GNHJJ2\x01\n";
const TCP: u8 = 1;
const UDP: u8 = 2;
const MAX_FRAME: usize = 65535;
const HIGH_WATER: usize = 1024 * 1024;
type Reporter = Arc<dyn Fn(String) + Send + Sync>;
type UdpResolver = fn(&TcpStream, u16) -> io::Result<SocketAddrV4>;

pub fn migrate_legacy_arguments(arguments: &mut std::collections::HashMap<String, String>) {
    if arguments.get(PROFILE).is_some_and(|value| value.trim().is_empty()) {
        arguments.remove(PROFILE);
        arguments.entry(format!("{PROFILE}:host")).or_default();
        arguments.entry(format!("{PROFILE}:join")).or_insert_with(|| "-connect {connect}".into());
    }
}

#[derive(Default)]
struct JoinHeader { bytes: Vec<u8>, done: bool, udp_port: Option<u16> }
impl JoinHeader {
    fn process(&mut self, bytes: &[u8], replacement: Option<u16>) -> Vec<u8> {
        if self.done { return bytes.to_vec(); }
        self.bytes.extend_from_slice(bytes);
        if self.bytes.len() < 2 { return Vec::new(); }
        if self.bytes[..2] == [9, 0x0f] {
            if self.bytes.len() < 9 { return Vec::new(); }
            let port = u16::from_le_bytes([self.bytes[2], self.bytes[3]]);
            self.udp_port = Some(port);
            if port != 0 {
                if let Some(new_port) = replacement { self.bytes[2..4].copy_from_slice(&new_port.to_le_bytes()); }
            }
        }
        self.done = true;
        std::mem::take(&mut self.bytes)
    }
}

// Passive stream framing: report only loading/disconnect stages, never player
// names, chat, level data or packet contents. It does not change forwarded data.
#[derive(Default)]
struct ServerPackets { bytes: Vec<u8>, details: bool, started: bool, update: bool, disabled: bool }
impl ServerPackets {
    fn observe(&mut self, bytes: &[u8], host: bool, server: bool, log: &Reporter) {
        if self.disabled { return; }
        self.bytes.extend_from_slice(bytes);
        while self.bytes.len() >= 2 {
            let length = self.bytes[0] as usize;
            if length < 2 { self.bytes.clear(); self.disabled = true; return; }
            if self.bytes.len() < length { break; }
            let role = if host { "HOST" } else { "JOIN" };
            match self.bytes[1] {
                0x10 if server && !self.details => {
                    self.details = true;
                    log(format!("JAZZ2 TCP STAGE [{role}]: server details received (0x10); loading/game admission is not confirmed yet."));
                },
                0x13 if server && !self.started => {
                    self.started = true;
                    log(format!("JAZZ2 TCP STAGE [{role}]: server emitted game initiation (0x13); this is not proof the native client consumed it. Await client update request and bidirectional UDP."));
                },
                0x1a if !server && !self.update => {
                    self.update = true;
                    log(format!("JAZZ2 TCP STAGE [{role}]: native client update request received (0x1A)."));
                },
                0x0d if server && length >= 3 => {
                    let code = self.bytes[2];
                    let reason = match code {
                        1 => "server full", 2 => "game version mismatch", 4 => "handshake error",
                        5 => "shareware limitation", 6 => "level download error", 7 => "connection lost",
                        8 => "Winsock error", 9 => "connection timed out", 10 => "server stopped",
                        11 => "kicked", 12 => "banned", _ => "unknown reason",
                    };
                    log(format!("JAZZ2 TCP DISCONNECT [{role}]: {reason} (code {code})."));
                },
                _ => {},
            }
            self.bytes.drain(..length);
        }
    }
}

#[derive(Default)]
struct Pending(VecDeque<u8>);
impl Pending {
    fn append(&mut self, bytes: &[u8]) -> io::Result<()> {
        if self.0.len() + bytes.len() > HIGH_WATER * 2 { return Err(invalid("Jazz2 socket backlog exceeded 2 MiB.")); }
        self.0.extend(bytes); Ok(())
    }
    fn frame(&mut self, kind: u8, bytes: &[u8]) -> io::Result<()> {
        if bytes.is_empty() || bytes.len() > MAX_FRAME { return Err(invalid("Invalid Jazz2 tunnel frame length.")); }
        self.append(&[kind])?; self.append(&(bytes.len() as u32).to_be_bytes())?; self.append(bytes)
    }
    fn flush<W: Write>(&mut self, stream: &mut W) -> io::Result<usize> {
        if self.0.is_empty() { return Ok(0); }
        match stream.write(self.0.as_slices().0) {
            Ok(0) => Err(io::ErrorKind::WriteZero.into()),
            Ok(n) => { self.0.drain(..n); Ok(n) },
            Err(e) if temporary(&e) => Ok(0),
            Err(e) => Err(e),
        }
    }
}

fn invalid(message: &str) -> io::Error { io::Error::new(io::ErrorKind::InvalidData, message) }
fn temporary(e: &io::Error) -> bool { matches!(e.kind(), io::ErrorKind::WouldBlock | io::ErrorKind::Interrupted) }
fn configure(stream: &TcpStream) -> io::Result<()> { stream.set_nodelay(true)?; stream.set_nonblocking(true) }
fn frame_from(buffer: &mut Vec<u8>) -> io::Result<Option<(u8, Vec<u8>)>> {
    if buffer.len() < 5 { return Ok(None); }
    let kind = buffer[0];
    let length = u32::from_be_bytes(buffer[1..5].try_into().unwrap()) as usize;
    if !matches!(kind, TCP | UDP) || length == 0 || length > MAX_FRAME { return Err(invalid("Invalid Jazz2 multiplex frame.")); }
    if buffer.len() < length + 5 { return Ok(None); }
    let payload = buffer[5..5 + length].to_vec(); buffer.drain(..5 + length);
    Ok(Some((kind, payload)))
}

fn connect_game(target: SocketAddrV4, stop: &AtomicBool, log: &Reporter) -> io::Result<TcpStream> {
    let deadline = Instant::now() + Duration::from_secs(8);
    let mut waiting_reported = false;
    loop {
        if stop.load(Ordering::SeqCst) { return Err(io::ErrorKind::Interrupted.into()); }
        match TcpStream::connect_timeout(&SocketAddr::V4(target), Duration::from_millis(200)) {
            Ok(socket) => return Ok(socket),
            Err(error) if Instant::now() >= deadline => return Err(io::Error::new(error.kind(),
                format!("Jazz2 HOST game is not accepting TCP at {target}: {error}. Create the Local Network TCP game on HOST before JOIN connects."))),
            Err(_) => {
                if !waiting_reported {
                    waiting_reported = true;
                    log(format!("JAZZ2 HOST waiting up to 8 s for game TCP {target}; create the Local Network TCP game before JOIN connects."));
                }
                thread::sleep(Duration::from_millis(50));
            },
        }
    }
}

#[derive(Default, PartialEq, Eq, Clone)]
struct Totals { tcp_read: u64, tcp_written: u64, udp_read: u64, udp_written: u64, udp_rx_bytes: u64, udp_tx_bytes: u64 }
impl Totals {
    fn report(&self, host: bool, final_report: bool, log: &Reporter) {
        log(format!("JAZZ2 GAME SOCKETS [{}{}]: TCP game->GNH={} bytes GNH->game={} bytes; UDP game->GNH={} packets/{} bytes GNH->game socket-send={} packets/{} bytes. Both use the same GNH TCP tunnel; socket-send alone does not prove game consumption.",
            if host { "HOST" } else { "JOIN" }, if final_report { " FINAL" } else { "" },
            self.tcp_read, self.tcp_written, self.udp_read, self.udp_rx_bytes, self.udp_written, self.udp_tx_bytes));
    }
}

fn session(host: bool, mut carrier: TcpStream, mut game: Option<TcpStream>, udp: UdpSocket,
    target: SocketAddrV4, stop: Arc<AtomicBool>, log: Reporter, resolve_udp: UdpResolver) -> io::Result<()> {
    configure(&carrier)?;
    if let Some(socket) = &game { configure(socket)?; }
    udp.set_nonblocking(true)?;
    let callback_port = udp.local_addr()?.port();
    let mut to_carrier = Pending::default();
    let mut to_game = tcp_pacing::NativeTcpOutput::new(!host);
    if !host { log("JAZZ2 JOIN TCP HANDSHAKE PACING: initial server control records use separate writes at least 200 ms apart; native UDP, bulk download records and subsequent gameplay are not given this per-record delay.".into()); }
    let mut to_udp = VecDeque::<Vec<u8>>::new();
    let mut incoming = Vec::new();
    let mut magic_received = !host;
    if !host { to_carrier.append(MAGIC)?; }
    let mut header = JoinHeader::default();
    let mut join_udp_port = None;
    let mut join_udp_target = None;
    let route_started = Instant::now();
    let mut next_route_check = route_started;
    let mut route_wait_reported = false;
    let mut server_packets = ServerPackets::default();
    let mut client_packets = ServerPackets::default();
    let mut udp_both_reported = false;
    let mut game_eof = false;
    let mut carrier_eof = false;
    let mut tcp_buffer = [0u8; 16384];
    let mut udp_buffer = [0u8; MAX_FRAME];
    let mut totals = Totals::default();
    let mut previous = totals.clone();
    let mut last_report = Instant::now();
    let outcome = (|| -> io::Result<()> {
        while !stop.load(Ordering::SeqCst) {
            if !carrier_eof && to_game.len() < HIGH_WATER && to_udp.len() < 128 {
                match carrier.read(&mut tcp_buffer) {
                    Ok(0) => { carrier_eof = true; to_game.finish()?; },
                    Ok(n) => incoming.extend_from_slice(&tcp_buffer[..n]),
                    Err(e) if temporary(&e) => {}, Err(e) => return Err(e),
                }
            }
            if !magic_received && incoming.len() >= MAGIC.len() {
                if &incoming[..MAGIC.len()] != MAGIC { return Err(invalid("Jazz2 tunnel version mismatch. Use the same GNH version on both PCs.")); }
                incoming.drain(..MAGIC.len()); magic_received = true;
            }
            if magic_received {
                while to_game.len() < HIGH_WATER && to_udp.len() < 128 {
                    let Some((kind, payload)) = frame_from(&mut incoming)? else { break; };
                    if kind == UDP { to_udp.push_back(payload); continue; }
                    if host && game.is_none() {
                        let socket = connect_game(target, &stop, &log)?;
                        configure(&socket)?; game = Some(socket);
                    }
                    let payload = if host {
                        let was_done = header.done;
                        let result = header.process(&payload, Some(callback_port));
                        if !was_done && header.done {
                            if let Some(original) = header.udp_port {
                                log(format!("JAZZ2 HOST UDP RETURN: advertised JOIN UDP {original} -> helper 127.0.0.1:{callback_port}; only the native UDPbind field is changed."));
                            } else { log("JAZZ2: initial TCP join header was not recognized; UDP return routing needs a live log review.".into()); }
                        }
                        result
                    } else {
                        server_packets.observe(&payload, false, true, &log);
                        payload
                    };
                    to_game.append(&payload)?;
                }
            }
            if let Some(socket) = game.as_mut() {
                totals.tcp_written += to_game.flush(socket, Instant::now())? as u64;
                if !game_eof && to_carrier.0.len() < HIGH_WATER {
                    match socket.read(&mut tcp_buffer) {
                        Ok(0) => game_eof = true,
                        Ok(n) => {
                            totals.tcp_read += n as u64;
                            let payload = if !host {
                                client_packets.observe(&tcp_buffer[..n], false, false, &log);
                                let was_done = header.done;
                                let result = header.process(&tcp_buffer[..n], None);
                                if !was_done && header.done {
                                    join_udp_port = header.udp_port.filter(|port| *port != 0);
                                    log(format!("JAZZ2 JOIN UDP RETURN: advertised native client UDP {:?}; resolving the owning game's actual bind address before socket-send. Helper UDP {callback_port} stays the game's local server endpoint.", join_udp_port));
                                }
                                result
                            } else {
                                server_packets.observe(&tcp_buffer[..n], true, true, &log);
                                tcp_buffer[..n].to_vec()
                            };
                            if !payload.is_empty() { to_carrier.frame(TCP, &payload)?; }
                        },
                        Err(e) if temporary(&e) => {}, Err(e) => return Err(e),
                    }
                }
            }
            if !host && join_udp_target.is_none() && Instant::now() >= next_route_check {
                if let (Some(port), Some(socket)) = (join_udp_port, game.as_ref()) {
                    next_route_check = Instant::now() + Duration::from_millis(250);
                    match resolve_udp(socket, port) {
                        Ok(address) if SocketAddr::V4(address) != udp.local_addr()? => {
                            join_udp_target = Some(address);
                            log(format!("JAZZ2 JOIN UDP TARGET RESOLVED: TCP client {} advertised UDP {port}; actual local game receiver {address}; helper source {}. Only this game's matching UDP endpoint is accepted.", socket.peer_addr()?, udp.local_addr()?));
                        },
                        result if !route_wait_reported && route_started.elapsed() >= Duration::from_secs(1) => {
                            route_wait_reported = true;
                            let reason = result.err().map(|e| e.to_string()).unwrap_or_else(|| "the advertised endpoint would loop back into the helper".into());
                            log(format!("JAZZ2 JOIN waiting for the game's UDP bind on port {port}: {reason}. Remote UDP is queued until its receiver is identified."));
                        },
                        _ => {},
                    }
                }
            }
            if to_carrier.0.len() < HIGH_WATER && (host || join_udp_target.is_some()) {
                match udp.recv_from(&mut udp_buffer) {
                    Ok((n, source)) if n > 0 && (host || Some(source) == join_udp_target.map(SocketAddr::V4)) => {
                        to_carrier.frame(UDP, &udp_buffer[..n])?;
                        totals.udp_read += 1; totals.udp_rx_bytes += n as u64;
                    },
                    Ok(_) => {}, Err(e) if temporary(&e) => {}, Err(e) => return Err(e),
                }
            }
            if let Some(payload) = to_udp.front() {
                let sent = if host { udp.send(payload) }
                    else if let Some(address) = join_udp_target { udp.send_to(payload, address) }
                    else { Err(io::ErrorKind::WouldBlock.into()) };
                match sent {
                    Ok(n) => { totals.udp_written += 1; totals.udp_tx_bytes += n as u64; to_udp.pop_front(); },
                    Err(e) if temporary(&e) => {}, Err(e) => return Err(e),
                }
            }
            if !udp_both_reported && totals.udp_read > 0 && totals.udp_written > 0 {
                udp_both_reported = true;
                log(format!("JAZZ2 BIDIRECTIONAL UDP OBSERVED [{}]: native game UDP crossed the GNH TCP adapter in both directions. TCP game initiation observed={}; verify the visible game session too.", if host { "HOST" } else { "JOIN" }, server_packets.started));
            }
            to_carrier.flush(&mut carrier)?;
            if (game_eof && to_carrier.0.is_empty()) || (carrier_eof && to_game.is_empty() && to_udp.is_empty()) { break; }
            if last_report.elapsed() >= Duration::from_secs(10) {
                if totals != previous { totals.report(host, false, &log); previous = totals.clone(); }
                last_report = Instant::now();
            }
            thread::sleep(Duration::from_millis(1));
        }
        Ok(())
    })();
    totals.report(host, true, &log);
    let _ = carrier.shutdown(Shutdown::Both);
    if let Some(socket) = game { let _ = socket.shutdown(Shutdown::Both); }
    outcome
}

fn bind_adapter(host: bool, listen: SocketAddrV4, target: SocketAddrV4, stop: Arc<AtomicBool>, log: Reporter, resolve_udp: UdpResolver)
    -> io::Result<(SocketAddrV4, JoinHandle<()>)> {
    let listener = TcpListener::bind(listen)?; listener.set_nonblocking(true)?;
    let SocketAddr::V4(bound) = listener.local_addr()? else { return Err(invalid("Jazz2 needs an IPv4 listener.")); };
    let join_udp = if host { None } else { Some(UdpSocket::bind(bound)?) };
    let handle = thread::spawn(move || {
        let mut workers = Vec::new();
        while !stop.load(Ordering::SeqCst) {
            match listener.accept() {
                Ok((stream, source)) if source.ip().is_loopback() => {
                    if host {
                        let worker_stop = stop.clone(); let worker_log = log.clone();
                        workers.push(thread::spawn(move || {
                            let check_stop = worker_stop.clone();
                            let result = (|| {
                                let udp = UdpSocket::bind((Ipv4Addr::LOCALHOST, 0))?; udp.connect(target)?;
                                session(true, stream, None, udp, target, worker_stop, worker_log.clone(), resolve_udp)
                            })();
                            if let Err(e) = result {
                                if !check_stop.load(Ordering::SeqCst) { worker_log(format!("JAZZ2 HOST adapter: {e}")); }
                            }
                        }));
                    } else {
                        // One Jazz2 instance (including its splitscreen players) per JOIN PC.
                        let deadline = Instant::now() + Duration::from_secs(10);
                        loop {
                            if stop.load(Ordering::SeqCst) { break; }
                            match TcpStream::connect_timeout(&SocketAddr::V4(target), Duration::from_millis(200)) {
                                Ok(carrier) => {
                                    let result = join_udp.as_ref().unwrap().try_clone().and_then(|udp|
                                        session(false, carrier, Some(stream), udp, target, stop.clone(), log.clone(), resolve_udp));
                                    if let Err(e) = result { log(format!("JAZZ2 JOIN adapter: {e}")); }
                                    break;
                                },
                                Err(e) if Instant::now() >= deadline => { log(format!("JAZZ2 JOIN could not reach the GNH TCP tunnel: {e}")); break; },
                                Err(_) => thread::sleep(Duration::from_millis(10)),
                            }
                        }
                    }
                },
                Ok(_) => {}, Err(e) if temporary(&e) => thread::sleep(Duration::from_millis(2)),
                Err(e) => { log(format!("JAZZ2 listener: {e}")); break; },
            }
        }
        for worker in workers { let _ = worker.join(); }
    });
    Ok((bound, handle))
}

pub fn spawn(host: bool, stop: Arc<AtomicBool>, log: Reporter) -> Result<JoinHandle<()>, String> {
    let listen = SocketAddrV4::new(Ipv4Addr::LOCALHOST, if host { TUNNEL_PORT } else { GAME_PORT });
    let target = SocketAddrV4::new(Ipv4Addr::LOCALHOST, if host { GAME_PORT } else { TUNNEL_PORT });
    let (_, handle) = bind_adapter(host, listen, target, stop, log, socket_routes::join_udp_target)
        .map_err(|e| format!("Jazz2 cannot reserve its local TCP/UDP adapter: {e}. Close the previous Jazz2/GNH instance."))?;
    Ok(handle)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn old_empty_ipx_arguments_upgrade_once_and_custom_values_survive() {
        let mut arguments = std::collections::HashMap::from([(PROFILE.into(), "".into())]);
        migrate_legacy_arguments(&mut arguments);
        assert!(!arguments.contains_key(PROFILE));
        assert_eq!(arguments[&format!("{PROFILE}:join")], "-connect {connect}");
        arguments.insert(format!("{PROFILE}:join"), "".into());
        migrate_legacy_arguments(&mut arguments);
        assert_eq!(arguments[&format!("{PROFILE}:join")], "");
        arguments.insert(PROFILE.into(), "-windowed".into());
        migrate_legacy_arguments(&mut arguments);
        assert_eq!(arguments[PROFILE], "-windowed");
    }
    #[test]
    fn split_join_header_preserves_players_version_and_following_bytes() {
        let bytes = [9, 15, 0x34, 0x12, b'2', b'4', b' ', b' ', 2, 3, 27, b'x'];
        for split in 1..9 {
            let mut header = JoinHeader::default();
            assert!(header.process(&bytes[..split], Some(45678)).is_empty());
            let changed = header.process(&bytes[split..], Some(45678));
            assert_eq!(header.udp_port, Some(0x1234));
            assert_eq!(&changed[..2], &bytes[..2]); assert_eq!(&changed[4..], &bytes[4..]);
            assert_eq!(&changed[2..4], &45678u16.to_le_bytes());
            assert_eq!(header.process(b"next packet", Some(1)), b"next packet");
        }
    }
    #[test]
    fn multiplex_boundaries_reject_invalid_frames() {
        let mut pending = Pending::default(); pending.frame(TCP, b"abc").unwrap(); pending.frame(UDP, b"xyz").unwrap();
        let all: Vec<u8> = pending.0.into();
        for split in 1..8 {
            let mut buffer = all[..split].to_vec(); assert!(frame_from(&mut buffer).unwrap().is_none());
            buffer.extend_from_slice(&all[split..]);
            assert_eq!(frame_from(&mut buffer).unwrap(), Some((TCP, b"abc".to_vec())));
            assert_eq!(frame_from(&mut buffer).unwrap(), Some((UDP, b"xyz".to_vec()))); assert!(buffer.is_empty());
        }
        for mut bad in [vec![3,0,0,0,1],vec![TCP,0,0,0,0],vec![UDP,0,1,0,0]] { assert!(frame_from(&mut bad).is_err()); }
    }
    #[test]
    fn real_tcp_and_udp_cross_the_same_adapter_stream() {
        let server = TcpListener::bind((Ipv4Addr::LOCALHOST,0)).unwrap();
        let SocketAddr::V4(server_addr) = server.local_addr().unwrap() else { unreachable!() };
        let server_udp = UdpSocket::bind(server_addr).unwrap(); server_udp.set_read_timeout(Some(Duration::from_secs(3))).unwrap();
        let stop = Arc::new(AtomicBool::new(false)); let log: Reporter = Arc::new(|_| {});
        let (host_addr, host_handle) = bind_adapter(true, SocketAddrV4::new(Ipv4Addr::LOCALHOST,0), server_addr, stop.clone(), log.clone(), socket_routes::join_udp_target).unwrap();
        let (join_addr, join_handle) = bind_adapter(false, SocketAddrV4::new(Ipv4Addr::LOCALHOST,0), host_addr, stop.clone(), log, socket_routes::join_udp_target).unwrap();
        let mut client = TcpStream::connect(join_addr).unwrap(); client.set_nodelay(true).unwrap(); client.set_read_timeout(Some(Duration::from_secs(3))).unwrap();
        let client_udp = UdpSocket::bind((Ipv4Addr::LOCALHOST,0)).unwrap(); client_udp.set_read_timeout(Some(Duration::from_secs(3))).unwrap();
        let client_port = client_udp.local_addr().unwrap().port();
        let mut join = vec![9,15]; join.extend_from_slice(&client_port.to_le_bytes()); join.extend_from_slice(b"24  \x02");
        client.write_all(&join[..3]).unwrap(); client.write_all(&join[3..]).unwrap();
        let (mut game, _) = server.accept().unwrap(); game.set_read_timeout(Some(Duration::from_secs(3))).unwrap();
        let mut received = [0;9]; game.read_exact(&mut received).unwrap();
        assert_eq!(&received[4..], b"24  \x02");
        let callback = u16::from_le_bytes([received[2],received[3]]); assert_ne!(callback, client_port);
        game.write_all(b"\x02\x13").unwrap(); let mut started = [0;2]; client.read_exact(&mut started).unwrap(); assert_eq!(started,[2,19]);
        client_udp.send_to(b"movement",join_addr).unwrap();
        let mut packet = [0;128]; let (n,source) = server_udp.recv_from(&mut packet).unwrap(); assert_eq!(&packet[..n],b"movement"); assert_eq!(source.port(),callback);
        server_udp.send_to(b"position update",source).unwrap(); let (n,source) = client_udp.recv_from(&mut packet).unwrap(); assert_eq!(&packet[..n],b"position update"); assert_eq!(source,SocketAddr::V4(join_addr));
        stop.store(true,Ordering::SeqCst); join_handle.join().unwrap(); host_handle.join().unwrap();
    }

    #[test]
    fn udp_bound_to_another_local_ip_reaches_the_game_and_returns_through_gnh() {
        // Model a client whose TCP uses localhost but whose UDP socket has an
        // explicit local-adapter bind. The Windows table selection is tested
        // separately; this test exercises the complete socket forwarding path.
        fn resolve_bound_udp(_: &TcpStream, port: u16) -> io::Result<SocketAddrV4> {
            Ok(SocketAddrV4::new(Ipv4Addr::new(127,0,0,2), port))
        }
        let server = TcpListener::bind((Ipv4Addr::LOCALHOST,0)).unwrap();
        let SocketAddr::V4(server_addr) = server.local_addr().unwrap() else { unreachable!() };
        let server_udp = UdpSocket::bind(server_addr).unwrap();
        server_udp.set_read_timeout(Some(Duration::from_secs(3))).unwrap();
        let stop = Arc::new(AtomicBool::new(false)); let log: Reporter = Arc::new(|_| {});
        let (host_addr, host_handle) = bind_adapter(true, SocketAddrV4::new(Ipv4Addr::LOCALHOST,0), server_addr, stop.clone(), log.clone(), resolve_bound_udp).unwrap();
        let (join_addr, join_handle) = bind_adapter(false, SocketAddrV4::new(Ipv4Addr::LOCALHOST,0), host_addr, stop.clone(), log, resolve_bound_udp).unwrap();
        let mut client = TcpStream::connect(join_addr).unwrap();
        client.set_read_timeout(Some(Duration::from_secs(3))).unwrap();
        let client_udp = UdpSocket::bind((Ipv4Addr::new(127,0,0,2),0)).unwrap();
        client_udp.set_read_timeout(Some(Duration::from_secs(3))).unwrap();
        let mut join = vec![9,15];
        join.extend_from_slice(&client_udp.local_addr().unwrap().port().to_le_bytes());
        join.extend_from_slice(b"24  \x01"); client.write_all(&join).unwrap();
        let (mut game, _) = server.accept().unwrap();
        game.set_read_timeout(Some(Duration::from_secs(3))).unwrap();
        let mut header = [0;9]; game.read_exact(&mut header).unwrap();
        let callback = SocketAddrV4::new(Ipv4Addr::LOCALHOST, u16::from_le_bytes([header[2],header[3]]));
        server_udp.send_to(b"load level",callback).unwrap();
        let mut packet = [0;128];
        let (n,source) = client_udp.recv_from(&mut packet).unwrap();
        assert_eq!(&packet[..n],b"load level"); assert_eq!(source,SocketAddr::V4(join_addr));
        // The old loopback-only source filter dropped this response.
        client_udp.send_to(b"level ready",source).unwrap();
        let (n,source) = server_udp.recv_from(&mut packet).unwrap();
        assert_eq!(&packet[..n],b"level ready"); assert_eq!(source,SocketAddr::V4(callback));
        stop.store(true,Ordering::SeqCst); join_handle.join().unwrap(); host_handle.join().unwrap();
    }

    #[test]
    fn passive_server_stages_handle_tcp_splits_and_hide_player_data() {
        let output = Arc::new(std::sync::Mutex::new(Vec::new()));
        let copy = output.clone();
        let log: Reporter = Arc::new(move |line| copy.lock().unwrap().push(line));
        let mut packets = ServerPackets::default();
        packets.observe(&[4,0x10],false,true,&log); assert!(!packets.details);
        packets.observe(&[1,2,2],false,true,&log); assert!(packets.details); assert!(!packets.started);
        packets.observe(&[0x13,8,0x0d,2,1,b'2',b'4',b' ',b' '],false,true,&log);
        assert!(packets.started);
        let lines = output.lock().unwrap();
        assert_eq!(lines.len(),3);
        assert!(lines[1].contains("game initiation")); assert!(lines[2].contains("game version mismatch"));
    }

    #[test]
    fn host_connection_wait_can_be_cancelled_promptly() {
        let listener = TcpListener::bind((Ipv4Addr::LOCALHOST,0)).unwrap();
        let SocketAddr::V4(target) = listener.local_addr().unwrap() else { unreachable!() };
        let log: Reporter = Arc::new(|_| {});
        let started = Instant::now();
        assert!(connect_game(target,&AtomicBool::new(true),&log).is_err());
        assert!(started.elapsed() < Duration::from_millis(100));
    }

    #[test]
    fn coalesced_server_controls_arrive_separately_and_native_client_can_reply() {
        let server = TcpListener::bind((Ipv4Addr::LOCALHOST,0)).unwrap();
        let SocketAddr::V4(server_addr) = server.local_addr().unwrap() else { unreachable!() };
        let server_udp = UdpSocket::bind(server_addr).unwrap();
        server_udp.set_read_timeout(Some(Duration::from_secs(3))).unwrap();
        let stop = Arc::new(AtomicBool::new(false)); let log: Reporter = Arc::new(|_| {});
        let (host_addr,host) = bind_adapter(true,SocketAddrV4::new(Ipv4Addr::LOCALHOST,0),server_addr,stop.clone(),log.clone(),socket_routes::join_udp_target).unwrap();
        let (join_addr,join) = bind_adapter(false,SocketAddrV4::new(Ipv4Addr::LOCALHOST,0),host_addr,stop.clone(),log,socket_routes::join_udp_target).unwrap();
        let mut client = TcpStream::connect(join_addr).unwrap();
        client.set_read_timeout(Some(Duration::from_secs(3))).unwrap();
        let client_udp = UdpSocket::bind((Ipv4Addr::LOCALHOST,0)).unwrap();
        client_udp.set_read_timeout(Some(Duration::from_secs(3))).unwrap();
        let mut request=vec![9,15];request.extend_from_slice(&client_udp.local_addr().unwrap().port().to_le_bytes());request.extend_from_slice(b"24  \x01");
        client.write_all(&request).unwrap();let (mut game,_) = server.accept().unwrap();
        game.set_read_timeout(Some(Duration::from_secs(3))).unwrap();
        let mut header=[0;9];game.read_exact(&mut header).unwrap();
        let callback=u16::from_le_bytes([header[2],header[3]]);
        // Model the stock client's one-record-per-arrival loading behavior.
        // The two native records deliberately share one server write/GNH frame.
        game.write_all(&[4,0x10,1,2,2,0x13]).unwrap();
        let mut bytes=[0;128];let first=client.read(&mut bytes).unwrap();
        assert_eq!(&bytes[..first],&[4,0x10,1,2]);
        let since=Instant::now();let second=client.read(&mut bytes).unwrap();
        assert_eq!(&bytes[..second],&[2,0x13]);
        assert!(since.elapsed()>=Duration::from_millis(100));
        client.write_all(&[2,0x1a]).unwrap();let mut ready=[0;2];game.read_exact(&mut ready).unwrap();assert_eq!(ready,[2,0x1a]);
        client_udp.send_to(b"position",join_addr).unwrap();
        let(n,peer)=server_udp.recv_from(&mut bytes).unwrap();assert_eq!(&bytes[..n],b"position");assert_eq!(peer.port(),callback);
        server_udp.send_to(b"world",peer).unwrap();let(n,_)=client_udp.recv_from(&mut bytes).unwrap();assert_eq!(&bytes[..n],b"world");
        stop.store(true,Ordering::SeqCst);join.join().unwrap();host.join().unwrap();
    }
}
