//! Process-local peer identities for Cultures 2 and H&D 2. Native UDP
//! packets keep their bytes, ports and session IDs. No virtual NIC is needed.
use crate::{append_u32_le, append_x86_jcc_rel32_placeholder, patch_x86_jcc_rel32};
pub const VIRTUAL_HOST: [u8;4] = [198,18,0,1];
pub const HOST_CULTURES: u16 = 55119;
pub const HOST_HD2: u16 = 55120;
pub const FIRST_PORT: u16 = 2302;
pub const LAST_PORT: u16 = 2400;
pub fn host_token(route:u16)->Option<u16>{match route{55019=>Some(HOST_CULTURES),55020=>Some(HOST_HD2),_=>None}}
pub fn is_host(route:u16)->bool{matches!(route,HOST_CULTURES|HOST_HD2)}
pub fn uses_peer_identity(route:u16)->bool{matches!(route,55019|55020)}
/// KernelBase loads before Winsock. Never install only its IOCP hook and
/// announce a completed route while all game socket exports are still absent.
pub fn wait_for_exports(route:u16,mut resolve:impl FnMut(&str)->Result<u32,String>)->Result<(),String>{
 if !matches!(route,55019|55020|55022|55026|HOST_CULTURES|HOST_HD2){return Ok(())}
 for name in ["connect","WSAConnect","sendto","WSASendTo","recvfrom","WSARecvFrom","WSAGetOverlappedResult","WSAGetLastError","GetQueuedCompletionStatus","getpeername","send","WSASend"]{
  resolve(name).map_err(|e|format!("WAIT_FOR_WINSOCK: {name}: {e}"))?;
 }Ok(())
}
pub fn waiting(e:&str)->bool{e.starts_with("WAIT_FOR_WINSOCK:")||e.contains("Could not locate 32-bit Winsock")}
pub fn port_checks(c:&mut Vec<u8>)->Vec<usize>{
 c.extend_from_slice(&[0x0f,0xb7,0x50,2,0x66,0xc1,0xca,8,0x81,0xea]);append_u32_le(c,FIRST_PORT as u32);
 c.extend_from_slice(&[0x83,0xfa,(LAST_PORT-FIRST_PORT)as u8]);let j=c.len();c.extend_from_slice(&[0x76,0]);vec![j]
}
pub fn store_helper_port(c:&mut Vec<u8>,helper:u16)->Result<(),String>{
 helper.checked_add(LAST_PORT-FIRST_PORT).ok_or("DirectPlay 8 helper range exceeds 65535")?;
 c.extend_from_slice(&[0x0f,0xb7,0x50,2,0x66,0xc1,0xca,8,0x81,0xea]);append_u32_le(c,FIRST_PORT as u32);
 c.extend_from_slice(&[0x81,0xc2]);append_u32_le(c,helper as u32);c.extend_from_slice(&[0x66,0xc1,0xca,8,0x66,0x89,0x55,0xf2]);Ok(())
}
fn patch(c:&mut[u8],js:Vec<usize>)->Result<(),String>{let end=c.len();for j in js{patch_x86_jcc_rel32(c,j,end)?}Ok(())}
pub fn restore_range_source(c:&mut Vec<u8>,helper:u16,counter:u32,last_ip:u32)->Result<(),String>{
 helper.checked_add(LAST_PORT-FIRST_PORT).ok_or("DirectPlay 8 helper range exceeds 65535")?;let mut skip=Vec::new();
 c.extend_from_slice(&[0x83,0x3d]);append_u32_le(c,last_ip);c.push(0);skip.push(append_x86_jcc_rel32_placeholder(c,0x84));
 c.extend_from_slice(&[0x66,0x83,0x3a,2]);skip.push(append_x86_jcc_rel32_placeholder(c,0x85));
 c.extend_from_slice(&[0x81,0x7a,4,127,0,0,1]);skip.push(append_x86_jcc_rel32_placeholder(c,0x85));
 c.extend_from_slice(&[0x0f,0xb7,0x4a,2,0x66,0xc1,0xc9,8,0x81,0xe9]);append_u32_le(c,helper as u32);
 c.extend_from_slice(&[0x83,0xf9,(LAST_PORT-FIRST_PORT)as u8]);skip.push(append_x86_jcc_rel32_placeholder(c,0x87));
 c.extend_from_slice(&[0x81,0xc1]);append_u32_le(c,FIRST_PORT as u32);c.extend_from_slice(&[0x66,0xc1,0xc9,8,0x66,0x89,0x4a,2,0xc7,0x42,4]);c.extend_from_slice(&VIRTUAL_HOST);
 c.extend_from_slice(&[0xff,5]);append_u32_le(c,counter);patch(c,skip)
}
/// EAX is a caller-owned destination. Only our virtual players 2..254 match.
pub fn host_destination_checks(c:&mut Vec<u8>)->Result<Vec<usize>,String>{let mut skip=Vec::new();
 c.extend_from_slice(&[0x66,0x81,0x78,4,198,18]);skip.push(append_x86_jcc_rel32_placeholder(c,0x85));
 c.extend_from_slice(&[0x80,0x78,6,0]);skip.push(append_x86_jcc_rel32_placeholder(c,0x85));
 c.extend_from_slice(&[0x80,0x78,7,2]);skip.push(append_x86_jcc_rel32_placeholder(c,0x82));
 c.extend_from_slice(&[0x80,0x78,7,254]);skip.push(append_x86_jcc_rel32_placeholder(c,0x87));
 let hit=c.len();c.extend_from_slice(&[0xeb,0]);patch(c,skip)?;Ok(vec![hit])
}
pub fn host_ip_store(c:&mut Vec<u8>){c.extend_from_slice(&[0x8b,0x50,4,0x81,0xe2,0,0,0xff,0xff,0x83,0xca,127,0x89,0x55,0xf4]);}
pub fn host_sockaddr_copy(c:&mut Vec<u8>){for o in [0_u8,8,12]{c.extend_from_slice(&[0x8b,0x50,o,0x89,0x55,0xf0+o]);}host_ip_store(c);c.extend_from_slice(&[0x8d,0x55,0xf0]);}
/// EDX points at a completed source; EAX/native return and source port stay intact.
pub fn restore_host_source(c:&mut Vec<u8>,counter:u32)->Result<(),String>{let mut skip=Vec::new();
 c.extend_from_slice(&[0x66,0x83,0x3a,2]);skip.push(append_x86_jcc_rel32_placeholder(c,0x85));
 c.extend_from_slice(&[0x66,0x81,0x7a,4,127,0]);skip.push(append_x86_jcc_rel32_placeholder(c,0x85));
 c.extend_from_slice(&[0x80,0x7a,6,0]);skip.push(append_x86_jcc_rel32_placeholder(c,0x85));
 c.extend_from_slice(&[0x80,0x7a,7,2]);skip.push(append_x86_jcc_rel32_placeholder(c,0x82));
 c.extend_from_slice(&[0x80,0x7a,7,254]);skip.push(append_x86_jcc_rel32_placeholder(c,0x87));
 c.extend_from_slice(&[0x66,0xc7,0x42,4,198,18,0xff,5]);append_u32_le(c,counter);patch(c,skip)
}
#[cfg(test)]mod tests{use super::*;
 #[test]fn kernel_alone_never_completes_a_late_winsock_route(){let mut writes=0;let early=wait_for_exports(55022,|name|if name=="GetQueuedCompletionStatus"{Ok(1)}else{Err("not loaded".into())});if early.is_ok(){writes+=1;}assert!(waiting(&early.unwrap_err()));assert_eq!(writes,0);assert!(wait_for_exports(55022,|_|Ok(1)).is_ok());assert!(wait_for_exports(55017,|_|panic!("old route changed")).is_ok());}
 #[test]fn identity_dispatch_is_scoped(){assert_eq!(host_token(55020),Some(HOST_HD2));for p in [55014,55017,55021,55022,55023,6995]{assert_eq!(host_token(p),None);}}
}
