//! Resolve Jazz2's advertised UDP port to the socket owned by its TCP client.
//! A client may connect on loopback while binding UDP to its selected LAN IP.
//! Windows IP Helper tables are read locally; no process or game is modified.

use std::io;
use std::net::{Ipv4Addr, SocketAddr, SocketAddrV4, TcpStream};

#[cfg(any(windows, test))]
#[derive(Clone, Copy)]
struct TcpOwner {
    state: u32,
    local: SocketAddrV4,
    remote: SocketAddrV4,
    pid: u32,
}

#[cfg(any(windows, test))]
#[derive(Clone, Copy)]
struct UdpOwner { local: SocketAddrV4, pid: u32 }

#[cfg(any(windows, test))]
fn select_join_udp(client: SocketAddrV4, helper: SocketAddrV4, port: u16,
    tcp: &[TcpOwner], udp: &[UdpOwner]) -> io::Result<SocketAddrV4> {
    let mut owners: Vec<u32> = tcp.iter()
        .filter(|row| row.state == 5 && row.local == client && row.remote == helper && row.pid != 0)
        .map(|row| row.pid).collect();
    owners.sort_unstable(); owners.dedup();
    if owners.len() != 1 {
        return Err(io::Error::new(io::ErrorKind::NotFound, "Jazz2 TCP client owner is not uniquely available yet."));
    }
    let mut targets: Vec<SocketAddrV4> = udp.iter()
        .filter(|row| row.pid == owners[0] && row.local.port() == port)
        .map(|row| SocketAddrV4::new(if row.local.ip().is_unspecified() { *client.ip() } else { *row.local.ip() }, port))
        .filter(|addr| !addr.ip().is_unspecified() && !addr.ip().is_multicast()
            && *addr.ip() != Ipv4Addr::BROADCAST && *addr != helper)
        .collect();
    targets.sort_unstable(); targets.dedup();
    if targets.len() != 1 {
        return Err(io::Error::new(io::ErrorKind::NotFound,
            "Jazz2 advertised UDP port has no unique socket owned by its TCP client yet."));
    }
    Ok(targets[0])
}

#[cfg(any(windows, test))]
fn table_rows(words: &[u32], width: usize) -> io::Result<impl Iterator<Item = &[u32]>> {
    let count = words.first().copied().unwrap_or(0) as usize;
    let end = count.checked_mul(width).and_then(|n| n.checked_add(1))
        .filter(|end| *end <= words.len())
        .ok_or_else(|| io::Error::new(io::ErrorKind::InvalidData, "Truncated Windows socket owner table."))?;
    Ok(words[1..end].chunks_exact(width))
}

#[cfg(any(windows, test))]
fn endpoint(address: u32, port: u32) -> SocketAddrV4 {
    SocketAddrV4::new(Ipv4Addr::from(address.to_ne_bytes()), u16::from_be(port as u16))
}

#[cfg(windows)]
mod windows {
    use super::*;
    use std::ffi::c_void;

    // https://learn.microsoft.com/windows/win32/api/iphlpapi/nf-iphlpapi-getextendedtcptable
    // IPv4 OWNER_PID rows consist entirely of DWORD fields, aligned to DWORD.
    type ReadTable = unsafe extern "system" fn(*mut c_void, *mut u32, i32, u32, u32, u32) -> u32;
    #[link(name = "iphlpapi")]
    extern "system" {
        fn GetExtendedTcpTable(table: *mut c_void, size: *mut u32, ordered: i32, family: u32, class: u32, reserved: u32) -> u32;
        fn GetExtendedUdpTable(table: *mut c_void, size: *mut u32, ordered: i32, family: u32, class: u32, reserved: u32) -> u32;
    }

    fn read_table(read: ReadTable, class: u32) -> io::Result<Vec<u32>> {
        let mut size = 0u32;
        let status = unsafe { read(std::ptr::null_mut(), &mut size, 0, 2, class, 0) };
        if status != 0 && status != 122 { return Err(io::Error::from_raw_os_error(status as i32)); }
        for _ in 0..4 {
            if !(4..=16 * 1024 * 1024).contains(&size) {
                return Err(io::Error::new(io::ErrorKind::InvalidData, "Invalid Windows socket table size."));
            }
            let mut words = vec![0u32; (size as usize + 3) / 4];
            let capacity = words.len() * 4;
            let status = unsafe { read(words.as_mut_ptr().cast(), &mut size, 0, 2, class, 0) };
            if status == 122 { continue; }
            if status != 0 { return Err(io::Error::from_raw_os_error(status as i32)); }
            if size as usize > capacity || size < 4 {
                return Err(io::Error::new(io::ErrorKind::InvalidData, "Windows socket table length changed."));
            }
            words.truncate(size as usize / 4);
            return Ok(words);
        }
        Err(io::Error::new(io::ErrorKind::WouldBlock, "Windows socket table changed during lookup."))
    }

    pub(super) fn resolve(client: SocketAddrV4, helper: SocketAddrV4, port: u16) -> io::Result<SocketAddrV4> {
        // TCP_TABLE_OWNER_PID_ALL = 5; UDP_TABLE_OWNER_PID = 1; AF_INET = 2.
        let tcp_words = read_table(GetExtendedTcpTable, 5)?;
        let tcp = table_rows(&tcp_words, 6)?.map(|r| TcpOwner {
            state: r[0], local: endpoint(r[1], r[2]), remote: endpoint(r[3], r[4]), pid: r[5],
        }).collect::<Vec<_>>();
        let udp_words = read_table(GetExtendedUdpTable, 1)?;
        let udp = table_rows(&udp_words, 3)?.map(|r| UdpOwner {
            local: endpoint(r[0], r[1]), pid: r[2],
        }).collect::<Vec<_>>();
        select_join_udp(client, helper, port, &tcp, &udp)
    }
}

pub(super) fn join_udp_target(game: &TcpStream, port: u16) -> io::Result<SocketAddrV4> {
    let SocketAddr::V4(client) = game.peer_addr()? else {
        return Err(io::Error::new(io::ErrorKind::InvalidInput, "Jazz2 needs an IPv4 client."));
    };
    #[cfg(windows)] {
        let SocketAddr::V4(helper) = game.local_addr()? else { unreachable!() };
        windows::resolve(client, helper, port)
    }
    #[cfg(not(windows))] {
        Ok(SocketAddrV4::new(*client.ip(), port))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn addr(ip: &str, port: u16) -> SocketAddrV4 { SocketAddrV4::new(ip.parse().unwrap(), port) }
    #[test]
    fn native_udp_bind_is_selected_by_tcp_tuple_pid_and_advertised_port() {
        let client = addr("127.0.0.1", 50001); let helper = addr("127.0.0.1", 10052);
        let tcp = [TcpOwner { state: 5, local: client, remote: helper, pid: 123 }];
        let udp = [
            UdpOwner { local: addr("127.0.0.1", 55403), pid: 999 },
            UdpOwner { local: addr("192.168.1.55", 55403), pid: 123 },
            UdpOwner { local: addr("192.168.1.55", 55404), pid: 123 },
        ];
        assert_eq!(select_join_udp(client, helper, 55403, &tcp, &udp).unwrap(), addr("192.168.1.55", 55403));
        assert!(select_join_udp(client, helper, 55403, &tcp, &udp[..1]).is_err());
        assert!(select_join_udp(helper, client, 55403, &tcp, &udp).is_err());
    }
    #[test]
    fn wildcard_bind_uses_tcp_client_ip_but_ambiguous_binds_are_not_guessed() {
        let client = addr("127.0.0.1", 50001); let helper = addr("127.0.0.1", 10052);
        let tcp = [TcpOwner { state: 5, local: client, remote: helper, pid: 123 }];
        let mut udp = vec![UdpOwner { local: addr("0.0.0.0", 55403), pid: 123 }];
        assert_eq!(select_join_udp(client, helper, 55403, &tcp, &udp).unwrap(), addr("127.0.0.1", 55403));
        udp.push(UdpOwner { local: addr("192.168.1.55", 55403), pid: 123 });
        assert!(select_join_udp(client, helper, 55403, &tcp, &udp).is_err());
        assert!(select_join_udp(client, helper, helper.port(), &tcp,
            &[UdpOwner { local: helper, pid: 123 }]).is_err());
    }
    #[test]
    fn same_port_on_another_local_ip_is_not_the_helpers_own_socket() {
        let client = addr("127.0.0.1", 50001); let helper = addr("127.0.0.1", 10052);
        let tcp = [TcpOwner { state: 5, local: client, remote: helper, pid: 123 }];
        let native = addr("192.168.1.55", 10052);
        assert_eq!(select_join_udp(client, helper, 10052, &tcp,
            &[UdpOwner { local: native, pid: 123 }]).unwrap(), native);
    }
    #[test]
    fn windows_dword_tables_decode_network_byte_order_and_reject_truncation() {
        let ip = u32::from_ne_bytes([192,168,1,55]);
        assert_eq!(endpoint(ip, 55403u16.to_be() as u32), addr("192.168.1.55", 55403));
        assert_eq!(table_rows(&[1,ip,55403u16.to_be() as u32,123],3).unwrap().count(),1);
        assert!(table_rows(&[2,ip,0,123],3).is_err());
    }
}
