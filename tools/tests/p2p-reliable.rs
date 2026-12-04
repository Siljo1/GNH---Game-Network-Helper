#![allow(dead_code, unused_variables, unused_mut)]
use std::{
    collections::{BTreeMap, HashMap, HashSet}, io, net::SocketAddr,
    sync::Mutex, time::Instant,
};

type UdpSocket = FaultSocket;
#[derive(Default)]
struct FaultSocket {
    queue: Mutex<Vec<Vec<u8>>>,
    send_faults: Mutex<HashSet<(u32, u16)>>,
    network_drops: Mutex<HashSet<(u32, u16)>>,
}
impl FaultSocket {
    fn send_to(&self, data: &[u8], _: SocketAddr) -> io::Result<usize> {
        let id = u32::from_be_bytes(data[16..20].try_into().unwrap());
        let fragment = u16::from_be_bytes(data[20..22].try_into().unwrap());
        if self.send_faults.lock().unwrap().remove(&(id, fragment)) {
            return Err(io::Error::new(io::ErrorKind::WouldBlock, "injected local UDP send failure"));
        }
        if !self.network_drops.lock().unwrap().remove(&(id, fragment)) {
            self.queue.lock().unwrap().push(data.to_vec());
        }
        Ok(data.len())
    }
}

struct Peer { pending_reliable: HashMap<u32, GnhP2pPendingReliable> }
struct Outgoing { reliable: bool, payload: Vec<u8> }
fn emit_bridge_simple(_: &(), _: &str, _: String) {}

/* PRODUCTION_ITEMS */

#[derive(Default)]
struct Receiver {
    assemblies: HashMap<u32, GnhP2pAssembly>,
    reorder: BTreeMap<u32, Vec<u8>>,
    seen: HashSet<u32>,
    expected: u32,
    bytes: Vec<u8>,
}
fn receive(socket: &UdpSocket, receiver: &mut Receiver, peer: &mut Peer, duplicate: bool) {
    let mut packets: Vec<_> = socket.queue.lock().unwrap().drain(..).collect();
    if duplicate { packets.extend(packets.clone()); }
    packets.reverse();
    for datagram in packets {
        if let Some((id, _, payload)) = gnh_p2p_accept_fragment(&datagram, 7, 11, &mut receiver.assemblies) {
            // Complete out-of-order messages are ACKed, but stream bytes must wait.
            peer.pending_reliable.remove(&id);
            if receiver.seen.contains(&id) { continue; }
            receiver.reorder.entry(id).or_insert(payload);
            while let Some(bytes) = receiver.reorder.remove(&receiver.expected) {
                receiver.bytes.extend_from_slice(&bytes);
                receiver.seen.insert(receiver.expected);
                receiver.expected += 1;
            }
        }
    }
}
fn run_case(faults: &[(u32, u16)], drops: &[(u32, u16)], duplicate: bool) -> (Vec<u8>, Vec<u8>, usize, u32) {
    let socket = FaultSocket::default();
    socket.send_faults.lock().unwrap().extend(faults.iter().copied());
    socket.network_drops.lock().unwrap().extend(drops.iter().copied());
    let mut peer = Peer { pending_reliable: HashMap::new() };
    let mut receiver = Receiver { expected: 1, ..Default::default() };
    let mut expected = Vec::new();
    for id in 1..=80_u32 {
        // Actual failing capture: 32,784-byte frames split into 28 UDP fragments,
        // followed by small movie/input frames that must not bypass a stream gap.
        let size = if id <= 30 { 32784 } else { 45 };
        let payload: Vec<_> = (0..size).map(|i| (i as u8).wrapping_add(id as u8)).collect();
        expected.extend_from_slice(&payload);
        initial_send(&mut peer, &socket, id, &Outgoing { reliable: true, payload });
    }
    receive(&socket, &mut receiver, &mut peer, duplicate);
    let remaining = peer.pending_reliable.len();
    let retry: Vec<_> = peer.pending_reliable.iter().map(|(&id, p)| (id, p.payload.clone())).collect();
    for (id, payload) in retry {
        assert!(gnh_p2p_send_payload(&socket, "127.0.0.1:43210".parse().unwrap(), 7, 11, id, true, &payload));
    }
    receive(&socket, &mut receiver, &mut peer, duplicate);
    assert!(peer.pending_reliable.is_empty(), "recovered messages must clear on ACK");
    (receiver.bytes, expected, remaining, receiver.expected)
}
fn check_bytes(got: &[u8], expected: &[u8]) {
    assert!(got == expected, "ordered stream differs: got {} bytes, expected {}", got.len(), expected.len());
}

#[test]
fn partial_initial_send_keeps_the_missing_id_and_recovers_every_byte() {
    let (got, expected, pending, next) = run_case(&[(10, 8)], &[], false);
    check_bytes(&got, &expected);
    assert_eq!(pending, 1);
    assert_eq!(next, 81);
}
#[test]
fn failure_before_first_fragment_is_also_recoverable() {
    let (got, expected, pending, next) = run_case(&[(10, 0)], &[], false);
    check_bytes(&got, &expected);
    assert_eq!(pending, 1);
    assert_eq!(next, 81);
}
#[test]
fn capture_shaped_multiple_missing_and_partial_frames_recover() {
    let faults = [(10, 8), (12, 8), (13, 0), (15, 26), (16, 0), (17, 0), (18, 0), (19, 0),
        (22, 2), (23, 0), (24, 0), (25, 0), (26, 0), (27, 0), (28, 0), (29, 0)];
    let (got, expected, pending, next) = run_case(&faults, &[], false);
    check_bytes(&got, &expected);
    assert_eq!(pending, faults.len());
    assert_eq!(next, 81);
}
#[test]
fn network_loss_and_duplicate_retries_preserve_order_and_do_not_duplicate_bytes() {
    let (got, expected, pending, next) = run_case(&[(10, 8)], &[(12, 8)], true);
    check_bytes(&got, &expected);
    assert_eq!(pending, 2);
    assert_eq!(next, 81);
}
#[test]
fn healthy_reliable_streams_clear_the_queue() {
    let (got, expected, pending, next) = run_case(&[], &[], false);
    check_bytes(&got, &expected);
    assert_eq!(pending, 0);
    assert_eq!(next, 81);
}
#[test]
fn unreliable_datagrams_do_not_gain_retries_or_ordering() {
    let mut peer = Peer { pending_reliable: HashMap::new() };
    let socket = FaultSocket::default();
    initial_send(&mut peer, &socket, 1, &Outgoing { reliable: false, payload: vec![3; 32784] });
    assert!(peer.pending_reliable.is_empty());
    socket.send_faults.lock().unwrap().insert((2, 8));
    initial_send(&mut peer, &socket, 2, &Outgoing { reliable: false, payload: vec![4; 32784] });
    assert!(peer.pending_reliable.is_empty());
}
