//! Native endpoints in the November 19/21 paired captures. These dispatch
//! tokens keep new hooks independent of older titles that use the same port.
use super::GameId;
use std::{borrow::Cow, net::Ipv4Addr};

pub const CULTURES_PORTS: [u16;99] = { let mut p=[0;99]; let mut i=0; while i<99 {p[i]=2302+i as u16;i+=1;} p };

pub const VIRTUAL_HOST_IP: Ipv4Addr = Ipv4Addr::new(127, 0, 0, 2);

/// Private dispatch keys are independent of native port numbers.
pub fn repaired_route(key: u16) -> bool { (55010..=55017).contains(&key) || (55019..=55024).contains(&key) || matches!(key, 55026 | 55027) }

/// Separate a JOIN game's own local identity from the virtual HOST (.2).
/// These games compare their bound local address with advertised server addresses.
pub fn join_game_ip(key: u16) -> Ipv4Addr {
    if matches!(key, 55010 | 55015 | 55017 | 55019..=55023) { Ipv4Addr::new(127,0,0,3) }
    else { Ipv4Addr::LOCALHOST }
}

/// BMW's GTR2 browser sends to 34297 and answers from 34298. Other route
/// pairs must stay exact, including the two independent sockets of TOCA/DF.
pub fn reply_source_port(key: u16, request: u16, source: u16) -> u16 {
    if key == 55010 && request == 34297 && source == 34298 { source } else { request }
}

pub fn query_only_port(key: u16, port: u16) -> bool {
    matches!((key, port), (55010, 34298) | (55011, 8666) | (55014, 21575) | (55016, 10976) | (55017, 40777) | (55020, 2302 | 31567) | (55021, 28199))
}

/// Rewrite only explicit native address fields observed in the paired captures.
/// Encrypted gameplay, unknown commands and other games remain byte-identical.
pub fn host_payload(key: u16, port: u16, peer: Ipv4Addr, payload: &[u8]) -> Cow<'_, [u8]> {
    if key == 55015 && port == 9741 && payload.len() == 160
        && payload[..8] == [0, 4, 0xa0, 0, 0, 0, 0, 0]
        && payload[140..142] == 9741_u16.to_be_bytes() {
        // REQUEST_JOIN carries the game's own packet checksum.
        // mc2.exe zeros bytes 12..28 and hashes the complete declared packet.
        // Changing its embedded IPv4 without updating that digest makes the
        // native receiver discard it before the join handler is reached.
        let mut native = payload.to_vec();
        native[12..28].fill(0);
        if packet_md5(&native) != payload[12..28] { return Cow::Borrowed(payload); }
        if payload[136..140] == peer.octets() { return Cow::Borrowed(payload); }
        native[136..140].copy_from_slice(&peer.octets());
        let digest = packet_md5(&native);
        native[12..28].copy_from_slice(&digest);
        return Cow::Owned(native);
    }
    let offset = if key == 55016 && matches!(port, 10975 | 10976)
        && payload.len() == 15 && payload[0] == 0x45
        && payload[11..] == [0x07, 0x13, 0x0b, 0x01] {
        Some(3) // TOCA 2 browser query advertises the client's IPv4.
    } else { None };
    if let Some(offset) = offset {
        if payload[offset..offset+4] != peer.octets() {
            let mut native = payload.to_vec();
            native[offset..offset+4].copy_from_slice(&peer.octets());
            return Cow::Owned(native);
        }
    }
    Cow::Borrowed(payload)
}

// RFC 1321 packet checksum for the legacy MC2 wire format, not account security.
// Kept local to this protocol adapter; no new runtime or crate is required.
fn packet_md5(bytes: &[u8]) -> [u8; 16] {
    const SHIFTS: [u32; 64] = [
        7,12,17,22,7,12,17,22,7,12,17,22,7,12,17,22,
        5,9,14,20,5,9,14,20,5,9,14,20,5,9,14,20,
        4,11,16,23,4,11,16,23,4,11,16,23,4,11,16,23,
        6,10,15,21,6,10,15,21,6,10,15,21,6,10,15,21,
    ];
    const K: [u32; 64] = [
        0xd76aa478,0xe8c7b756,0x242070db,0xc1bdceee,0xf57c0faf,0x4787c62a,0xa8304613,0xfd469501,
        0x698098d8,0x8b44f7af,0xffff5bb1,0x895cd7be,0x6b901122,0xfd987193,0xa679438e,0x49b40821,
        0xf61e2562,0xc040b340,0x265e5a51,0xe9b6c7aa,0xd62f105d,0x02441453,0xd8a1e681,0xe7d3fbc8,
        0x21e1cde6,0xc33707d6,0xf4d50d87,0x455a14ed,0xa9e3e905,0xfcefa3f8,0x676f02d9,0x8d2a4c8a,
        0xfffa3942,0x8771f681,0x6d9d6122,0xfde5380c,0xa4beea44,0x4bdecfa9,0xf6bb4b60,0xbebfbc70,
        0x289b7ec6,0xeaa127fa,0xd4ef3085,0x04881d05,0xd9d4d039,0xe6db99e5,0x1fa27cf8,0xc4ac5665,
        0xf4292244,0x432aff97,0xab9423a7,0xfc93a039,0x655b59c3,0x8f0ccc92,0xffeff47d,0x85845dd1,
        0x6fa87e4f,0xfe2ce6e0,0xa3014314,0x4e0811a1,0xf7537e82,0xbd3af235,0x2ad7d2bb,0xeb86d391,
    ];
    let mut message = bytes.to_vec();
    message.push(0x80);
    while message.len() % 64 != 56 { message.push(0); }
    message.extend_from_slice(&(bytes.len() as u64).wrapping_mul(8).to_le_bytes());
    let mut state = [0x67452301_u32, 0xefcdab89, 0x98badcfe, 0x10325476];
    for block in message.chunks_exact(64) {
        let words: [u32; 16] = std::array::from_fn(|i| u32::from_le_bytes(block[i*4..i*4+4].try_into().unwrap()));
        let [mut a, mut b, mut c, mut d] = state;
        for i in 0..64 {
            let (f, index) = match i {
                0..=15 => ((b & c) | (!b & d), i),
                16..=31 => ((d & b) | (!d & c), (5*i+1)%16),
                32..=47 => (b ^ c ^ d, (3*i+5)%16),
                _ => (c ^ (b | !d), (7*i)%16),
            };
            let next = b.wrapping_add(a.wrapping_add(f).wrapping_add(K[i]).wrapping_add(words[index]).rotate_left(SHIFTS[i]));
            a=d; d=c; c=b; b=next;
        }
        for (slot, value) in state.iter_mut().zip([a,b,c,d]) { *slot=slot.wrapping_add(value); }
    }
    let mut digest=[0_u8;16];
    for (part, word) in digest.chunks_exact_mut(4).zip(state) { part.copy_from_slice(&word.to_le_bytes()); }
    digest
}

pub fn join_payload(key: u16, port: u16, payload: &[u8]) -> Cow<'_, [u8]> {
    // Daikatana's info reply echoes the querying client's endpoint. The host
    // sees a GNH peer alias, which may coincide with the virtual server on JOIN.
    if key == 55013 && port == 27992 {
        if let Some(fields) = payload.strip_prefix(b"\xff\xff\xff\xffinfo\n")
            .and_then(|body| body.strip_suffix(b"\n"))
        {
            if fields.iter().filter(|&&b| b == b'/').count() == 5 {
                if let Some(endpoint) = fields.rsplit(|&b| b == b'/').next() {
                    if let Some(addr) = std::str::from_utf8(endpoint).ok()
                        .and_then(|s| s.parse::<std::net::SocketAddrV4>().ok())
                    {
                        let [a,b,c,d] = addr.ip().octets();
                        if [a,b,c] == [127,0,0] && (2..=254).contains(&d) && addr.port() == 27991 {
                            let mut result = payload[..payload.len()-1-endpoint.len()].to_vec();
                            result.extend_from_slice(format!("{}:{}\n",join_game_ip(key),addr.port()).as_bytes());
                            return Cow::Owned(result);
                        }
                    }
                }
            }
        }
    }
    // Juiced's variable-length server advertisement ends in sockaddr_in.
    if key == 55011 && port == 8666 && (40..=1024).contains(&payload.len())
        && payload[0] == 0xdc {
        let address = payload.len() - 16;
        if payload[address..address+2] == 2_u16.to_le_bytes()
            && payload[address+2..address+4] == 8667_u16.to_be_bytes()
            && payload[address+8..].iter().all(|byte| *byte == 0) {
            let mut native = payload.to_vec();
            native[address+4..address+8].copy_from_slice(&VIRTUAL_HOST_IP.octets());
            return Cow::Owned(native);
        }
    }
    Cow::Borrowed(payload)
}
#[derive(Clone, Copy)]
pub struct Route { pub key: u16, pub udp: &'static [u16], pub tcp: &'static [u16], pub discovery: &'static [u16] }
pub fn resolve(id: GameId) -> Option<Route> {
    let (key, udp, tcp, discovery): (u16, &'static [u16], &'static [u16], &'static [u16]) = match id {
        GameId::Thief2MetalAge => (55027, &[5198], &[], &[]),
        GameId::BmwM3Challenge => (55010, &[34297,34298], &[34347], &[]),
        GameId::Juiced => (55011, &[8666,8667], &[], &[8666]),
        GameId::Fear2 => (55012, &[27888], &[], &[]),
        GameId::Daikatana => (55013, &[27992], &[], &[]),
        GameId::DeltaForceBhd => (55014, &[17479,21575], &[], &[]),
        GameId::DeltaForceBhdCoop => (55023, &[32768], &[], &[]),
        GameId::MidnightClub2 => (55015, &[9741], &[], &[9741]),
        GameId::TocaRaceDriver2 => (55016, &[10975,10976], &[], &[]),
        GameId::TocaRaceDriver3 => (55017, &[3658,40777], &[], &[40777]),
        GameId::Cultures2 => (55019, &CULTURES_PORTS, &[], &[]),
        GameId::HiddenDangerous2 => (55020, &[2302,31567,31568,31569,31570], &[], &[]),
        GameId::Timeshift => (55024, &[7777], &[], &[7777]),
        GameId::Jericho => (55021, &[28100,28199], &[], &[28199]),
        _ => return None,
    };
    Some(Route { key, udp, tcp, discovery })
}
pub fn by_key(key: u16) -> Option<Route> {
    // H&D 2 proprietary play only. DirectPlay control has its own COM address route.
    if key == 55026 { return Some(Route {key,udp:&[31568,31569,31570],tcp:&[],discovery:&[]}); }
    // Retain the old bytecode dispatch for regression fixtures, never for the new Crysis profile.
    if key == 55022 { return Some(Route {key,udp:&[64087],tcp:&[],discovery:&[]}); }
    if key == 55018 { return Some(Route {key,udp:&[4994,27960],tcp:&[],discovery:&[]}); }
    [GameId::Thief2MetalAge, GameId::BmwM3Challenge, GameId::Juiced, GameId::Fear2, GameId::Daikatana,
     GameId::DeltaForceBhd, GameId::DeltaForceBhdCoop, GameId::MidnightClub2, GameId::TocaRaceDriver2, GameId::TocaRaceDriver3,
     GameId::Cultures2, GameId::HiddenDangerous2, GameId::Jericho, GameId::Timeshift, GameId::Crysis]
      .into_iter().filter_map(resolve).find(|route| route.key == key)
}
pub fn matches(label: &str, key: u16) -> bool {
    matches!((label.trim(),key), ("Thief 2 - The Metal Age",55027) | ("BMW M3 Challenge",55010) | ("Juiced",55011) | ("Juiced (retail)",55011)
        | ("F.E.A.R. 2: Project Origin",55012) | ("Daikatana",55013) | ("Delta Force: Black Hawk Down",55014)
        | ("Midnight Club II",55015) | ("Midnight Club II (retail)",55015) | ("TOCA Race Driver 2",55016) | ("TOCA Race Driver 2 (retail)",55016) | ("TOCA Race Driver 3",55017) | ("TOCA Race Driver 3 (retail)",55017)
        | ("TimeShift",55024) | ("Cultures 2",55019) | ("Hidden & Dangerous 2",55020) | ("Clive Barker's Jericho",55021) | ("Crysis",55022) | ("Delta Force: Black Hawk Down Coop",55023))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn captured_ports_keep_bmw_tcp_and_overlapping_legacy_game_ports_separate() {
        let bmw=resolve(GameId::BmwM3Challenge).unwrap();assert_eq!(bmw.udp,&[34297,34298]);assert_eq!(bmw.tcp,&[34347]);
        let toca=resolve(GameId::TocaRaceDriver3).unwrap();assert_eq!(toca.udp,&[3658,40777]);assert_ne!(toca.key,3658);
        assert!(matches("TOCA Race Driver 3",toca.key));assert!(!matches("Need for Speed: Most Wanted",toca.key));
        assert_eq!(resolve(GameId::Fear2).unwrap().key,55012);assert!(!matches("Blood II",55012));
    }

    #[test]
    fn new_directplay8_and_enet_routes_keep_gameplay_and_discovery_separate() {
        for (id, label, key, ports, discovery) in [
            (GameId::Cultures2, "Cultures 2", 55019, &CULTURES_PORTS[..], &[][..]),
            (GameId::HiddenDangerous2, "Hidden & Dangerous 2", 55020, &[2302,31567,31568,31569,31570][..], &[][..]),
            (GameId::Jericho, "Clive Barker's Jericho", 55021, &[28100,28199][..], &[28199][..]),
        ] {
            let route = resolve(id).unwrap();
            assert_eq!(route.key,key);assert_eq!(route.udp,ports);assert_eq!(route.discovery,discovery);
            assert!(route.tcp.is_empty());assert!(matches(label,key));assert!(repaired_route(key));
            assert_eq!(by_key(key).unwrap().udp,ports);
            assert_ne!(join_game_ip(key),VIRTUAL_HOST_IP);
            let opaque = [0x80,0x06,0x01,0xff,0x00,0x13,0x29];
            for port in ports {
                assert_eq!(host_payload(key,*port,VIRTUAL_HOST_IP,&opaque).as_ref(),opaque);
                assert_eq!(join_payload(key,*port,&opaque).as_ref(),opaque);
            }
        }
        assert!(query_only_port(55020,31567));assert!(!query_only_port(55020,31568));
        assert!(query_only_port(55021,28199));assert!(!query_only_port(55021,28100));
        assert!(!query_only_port(55019,2302));
    }
}

/// Query, gameplay and BMW TCP must present the same remote player address.
/// A room-owned map is shared by both transports, and never reused by a game.
#[derive(Clone, Default)]
pub struct HostPeers(std::sync::Arc<std::sync::Mutex<std::collections::HashMap<u32,std::net::Ipv4Addr>>>);
impl HostPeers {
    pub fn address(&self, peer: u32) -> Option<std::net::Ipv4Addr> {
        if peer==0 {return None}
        let mut peers=self.0.lock().ok()?;
        if let Some(ip)=peers.get(&peer) {return Some(*ip)}
        let ip=(2..=254).map(|octet|std::net::Ipv4Addr::new(127,0,0,octet)).find(|ip|!peers.values().any(|used|used==ip))?;
        peers.insert(peer,ip);Some(ip)
    }
}
const PEER_HEADER: &[u8;7]=b"GNHNIP1";
pub fn wrap_peer(peer:u32,payload:&[u8])->Vec<u8> {
    let mut frame=Vec::with_capacity(11+payload.len());frame.extend_from_slice(PEER_HEADER);frame.extend_from_slice(&peer.to_be_bytes());frame.extend_from_slice(payload);frame
}
pub fn unwrap_peer(payload:&[u8])->Option<(u32,&[u8])> {
    if payload.len()<=11 || &payload[..7]!=PEER_HEADER {return None}
    let peer=u32::from_be_bytes(payload[7..11].try_into().ok()?);
    (peer!=0).then_some((peer,&payload[11..]))
}
#[cfg(test)]
mod peer_tests {
    use super::*;
    #[test] fn query_udp_and_tcp_share_one_player_address_and_native_payload_is_lossless() {
        let udp=HostPeers::default();let tcp=udp.clone();
        let one=udp.address(123).unwrap();assert_eq!(tcp.address(123),Some(one));assert_ne!(udp.address(124),Some(one));
        let payload=b"\x00\xffnative game payload";let frame=wrap_peer(123,payload);let (peer,bytes)=unwrap_peer(&frame).unwrap();assert_eq!(peer,123);assert_eq!(bytes,payload);
        assert!(unwrap_peer(payload).is_none());assert!(unwrap_peer(&wrap_peer(0,payload)).is_none());
        assert!(unwrap_peer(&wrap_peer(123,b"")).is_none());assert!(HostPeers::default().address(0).is_none());
    }

    #[test]
    fn unsuccessful_join_games_have_distinct_local_host_and_join_identities() {
        for key in [55010,55015,55017] {
            let game=join_game_ip(key); assert_ne!(game,Ipv4Addr::LOCALHOST); assert_ne!(game,VIRTUAL_HOST_IP); assert!(game.is_loopback());
        }
        for key in [55011,55012,55013,55014,55016,55018,0] {assert_eq!(join_game_ip(key),Ipv4Addr::LOCALHOST);}
    }

    #[test]
    fn captured_toca_query_uses_the_helper_player_without_touching_other_fields() {
        let query=[0x45,0x1b,0x2c,192,168,1,48,0xa4,0x8a,0x07,0x03,0x07,0x13,0x0b,0x01];
        let peer=Ipv4Addr::new(127,0,0,3);
        let native=host_payload(55016,10975,peer,&query);
        assert_eq!(&native[..3],&query[..3]);assert_eq!(&native[3..7],&peer.octets());assert_eq!(&native[7..],&query[7..]);
        for key in [55010,55011,55012,55013,55014,55015,55017,55018] {
            assert_eq!(&*host_payload(key,10975,peer,&query),query);
        }
        let mut unknown=query;unknown[0]=0x46;
        assert_eq!(&*host_payload(55016,10975,peer,&unknown),unknown);
    }

    #[test]
    fn juiced_variable_length_advertisements_use_the_virtual_host_sockaddr_only() {
        for length in [87,100] {
            let mut advert=vec![0x36;length];advert[0]=0xdc;
            let offset=length-16;
            advert[offset..offset+2].copy_from_slice(&2_u16.to_le_bytes());
            advert[offset+2..offset+4].copy_from_slice(&8667_u16.to_be_bytes());
            advert[offset+4..offset+8].copy_from_slice(&[192,168,1,9]);
            advert[offset+8..].fill(0);
            let result=join_payload(55011,8666,&advert);
            assert_eq!(&result[..offset+4],&advert[..offset+4]);
            assert_eq!(&result[offset+4..offset+8],&VIRTUAL_HOST_IP.octets());
            assert_eq!(&result[offset+8..],&advert[offset+8..]);
            assert_eq!(&*join_payload(55011,8667,&advert),advert);
            assert_eq!(&*join_payload(55017,40777,&advert),advert);
            advert[offset+2]=0;
            assert_eq!(&*join_payload(55011,8666,&advert),advert);
        }
    }

    #[test]
    fn mc2_peer_record_preserves_identity_payload_and_native_source_port() {
        let mut record=[0_u8;160];record[..4].copy_from_slice(&[0,4,0xa0,0]);
        record[136..140].copy_from_slice(&[192,168,1,48]);record[140..142].copy_from_slice(&9741_u16.to_be_bytes());
        // Independent hashlib oracle for this wire record, including a zeroed
        // checksum field; avoids constructing the input with the code under test.
        record[12..28].copy_from_slice(&[0xc4,0x0c,0x1f,0x5f,0xb2,0x20,0x93,0x67,0xdb,0xdb,0x26,0xc5,0x82,0x4c,0x14,0xce]);
        let peer=Ipv4Addr::new(127,0,0,4);let result=host_payload(55015,9741,peer,&record);
        assert_eq!(&result[..12],&record[..12]);assert_eq!(&result[28..136],&record[28..136]);
        assert_eq!(&result[136..140],&peer.octets());assert_eq!(&result[140..],&record[140..]);
        assert_eq!(&result[12..28],&[0xbd,0x44,0xe8,0xe7,0x48,0x0b,0x7d,0xc3,0xc8,0xb4,0x57,0x76,0xf7,0x80,0x17,0x37]);
        assert_eq!(&*host_payload(55014,9741,peer,&record),record);
        assert_eq!(&*host_payload(55015,9741,peer,&record[..159]),&record[..159]);
        assert_eq!(&*host_payload(55015,9741,peer,&result),&*result,"reapplying the same mapping must be stable");
        record[12]^=1;
        assert_eq!(&*host_payload(55015,9741,peer,&record),record,"malformed native checksums must remain malformed");
    }

    #[test]
    fn packet_md5_matches_rfc_1321_vectors() {
        for (text, expected) in [
            ("", "d41d8cd98f00b204e9800998ecf8427e"),
            ("abc", "900150983cd24fb0d6963f7d28e17f72"),
            ("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789", "d174ab98d277d9f5a5611c2c9f419d9f"),
            ("12345678901234567890123456789012345678901234567890123456789012345678901234567890", "57edf4a22be3c955ac49da2e2107b67a"),
        ] {
            let actual:String=packet_md5(text.as_bytes()).iter().map(|b|format!("{b:02x}")).collect();
            assert_eq!(actual,expected);
        }
    }

    #[test]
    fn repair_excludes_the_postponed_profiles_and_existing_routes() {
        for key in 55010..=55017 { assert!(repaired_route(key)); }
        for key in [55018,6995,26000,27632,7778,0] { assert!(!repaired_route(key)); }
    }
}

#[test]
fn daikatana_only_normalizes_the_echoed_client_in_info() {
    let reply = b"\xff\xff\xff\xffinfo\nSiljo/e1m1a/1/3/COOP/127.0.0.2:27991\n";
    assert_eq!(reply.len(),46);
    let expected = b"\xff\xff\xff\xffinfo\nSiljo/e1m1a/1/3/COOP/127.0.0.1:27991\n";
    assert_eq!(&*join_payload(55013,27992,reply),expected);
    assert_eq!(&*join_payload(55012,27992,reply),reply);
    assert_eq!(&*join_payload(55013,27991,reply),reply);
    for other in [
        &b"\xff\xff\xff\xffinfo\nSiljo/e1m1a/1/3/COOP/192.168.1.57:27991\n"[..],
        b"\xff\xff\xff\xffinfo\nSiljo/e1m1a/1/3/COOP/127.0.0.2:27992\n",
        b"\xff\xff\xff\xffinfo 32", b"\xff\xff\xff\xffchallenge 123",
        b"\xff\xff\xff\xffclient_connect",b"\xff\xff\xff\xffinfo\n",b"\x80\x04\x00\x02"
    ] {
        assert!(matches!(join_payload(55013,27992,other),Cow::Borrowed(_)));
    }
}
