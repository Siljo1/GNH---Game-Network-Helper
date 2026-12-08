//! GNH 0.7.114: keep DirectPlay control on the JOIN adapter's local helper.
//! Initialization and QueryInterface may return/select another native method
//! table. Reapply routing to those tables; retain the original native methods
//! and all application/handshake arguments. Only JOIN addresses are redirected.
use crate::{append_u32_le, append_x86_jcc_rel32_placeholder, patch_x86_jcc_rel32};
use std::collections::BTreeMap;
use std::net::{IpAddr, Ipv4Addr};
use std::sync::{Arc, Mutex, OnceLock};

pub const SIZE: usize = 0xa000;
pub const FACTORY: u32 = 0x400;
const RESULT: u32 = 0x600;
const WRAP: u32 = 0x800;
const LOOKUP: u32 = 0xc00;
const BUILD: u32 = 0x1000;
const PEER_ENUM: u32 = 0x1400;
const PEER_CONNECT: u32 = 0x1800;
const CLIENT_ENUM: u32 = 0x1c00;
const CLIENT_CONNECT: u32 = 0x2000;
const INITIALIZE: u32 = 0x2400;
const QUERY: u32 = 0x2800;
const MESSAGE: u32 = 0x3000;
const SLOTS: u32 = 0x4000;
const CONTEXTS: u32 = 0x8000;
const CONTEXT_COUNT: u32 = (SIZE as u32 - CONTEXTS) / 16;
const COUNT: u32 = 64;
const E_POINTER: u32 = 0x80004003;
const E_ACCESSDENIED: u32 = 0x80070005;
const E_UNEXPECTED: u32 = 0x8000ffff;
const ADDRESS_CLASS: [u8;16] = [0x23,0x95,0x4a,0x93,0xca,0xa3,0xc5,0x4b,0xad,0xa0,0xd6,0xd9,0x5d,0x97,0x94,0x21];
const ADDRESS_IID: [u8;16] = [0,0x33,0x78,0x83,0x63,0x40,0x8a,0x4c,0x9d,0xb3,0x82,0x83,0x0a,0x7f,0xeb,0x31];
const TCPIP: [u8;16] = [0xa0,0x7b,0xfe,0xeb,0x8d,0x62,0xd2,0x11,0xae,0x0f,0,0x60,0x97,0xb0,0x14,0x11];

pub fn enabled(route:u16)->bool { matches!(route,55019|55020|55027) }
pub fn native_control_port(route:u16)->Option<u16> { match route {55019=>Some(2302),55020=>Some(31567),55027=>Some(5198),_=>None} }
pub fn control_port(route:u16,helper:u16)->Result<u16,String> {
    if helper==0 {return Err("DirectPlay helper port must be nonzero".into())}
    match route {55019|55027=>Ok(helper),55020=>helper.checked_add(1).ok_or("DirectPlay helper port overflow".into()),_=>Err("Unknown DirectPlay route".into())}
}

// A DirectPlay device address can select a physical adapter explicitly. The
// paired captures show JOIN bound to that adapter, with no packets arriving at
// the old loopback helper. Use a helper socket on this PC's own IPv4 adapter;
// never put the remote HOST's LAN address in the replacement address object.
pub fn adapter_listener(route:u16,port:u16)->bool {
    match route {55019=>(2302..=2400).contains(&port),55020=>port==31567,55027=>port==5198,_=>false}
}
pub fn accepts_source(route:u16,port:u16,local:Ipv4Addr,source:IpAddr)->bool {
    !adapter_listener(route,port) || source==IpAddr::V4(local) || source.is_loopback()
}
fn usable_ip(ip:Ipv4Addr)->bool {
    !ip.is_unspecified() && !ip.is_multicast() && !ip.is_broadcast()
}
static JOIN_ENDPOINTS:OnceLock<Mutex<BTreeMap<u16,(Ipv4Addr,Arc<()>)>>> = OnceLock::new();
pub struct JoinEndpoint {route:u16,owner:Arc<()>}
pub fn register_join(route:u16,channel:u32,ip:Ipv4Addr)->Result<JoinEndpoint,String> {
    if !enabled(route)||channel==0||!usable_ip(ip){return Err("Invalid local DirectPlay helper endpoint".into())}
    let owner=Arc::new(());
    JOIN_ENDPOINTS.get_or_init(Default::default).lock().map_err(|_|"DirectPlay endpoint lock poisoned")?.insert(route,(ip,owner.clone()));
    Ok(JoinEndpoint{route,owner})
}
pub fn join_ip(route:u16)->Option<Ipv4Addr> {
    JOIN_ENDPOINTS.get()?.lock().ok()?.get(&route).map(|(ip,_)|*ip)
}
impl Drop for JoinEndpoint {
    fn drop(&mut self) {
        if let Some(endpoints)=JOIN_ENDPOINTS.get(){if let Ok(mut endpoints)=endpoints.lock(){
            if endpoints.get(&self.route).is_some_and(|(_,owner)|Arc::ptr_eq(owner,&self.owner)){endpoints.remove(&self.route);}
        }}
    }
}

#[derive(Default)]
struct Code { bytes:Vec<u8>, labels:BTreeMap<&'static str,usize>, jumps:Vec<(usize,&'static str,bool)> }
impl Code {
    fn b(&mut self,v:&[u8]) { self.bytes.extend_from_slice(v); }
    fn n(&mut self,v:u32) { append_u32_le(&mut self.bytes,v); }
    fn mov(&mut self,op:u8,v:u32) { self.b(&[op]);self.n(v); }
    fn push(&mut self,v:u32) { self.mov(0x68,v); }
    fn call(&mut self,v:u32) { self.mov(0xb8,v);self.b(&[0xff,0xd0]); }
    fn inc(&mut self,v:u32) { self.b(&[0xf0,0xff,5]);self.n(v); }
    fn label(&mut self,s:&'static str) { assert!(self.labels.insert(s,self.bytes.len()).is_none(),"duplicate x86 label"); }
    fn j(&mut self,op:u8,s:&'static str) {let at=append_x86_jcc_rel32_placeholder(&mut self.bytes,op);self.jumps.push((at,s,true));}
    fn go(&mut self,s:&'static str) {let at=self.bytes.len();self.b(&[0xe9,0,0,0,0]);self.jumps.push((at,s,false));}
    fn end(mut self)->Result<Vec<u8>,String> {
        for(at,label,conditional)in self.jumps {
            let target=*self.labels.get(label).ok_or_else(||format!("Missing x86 label {label}"))?;
            if conditional {patch_x86_jcc_rel32(&mut self.bytes,at,target)?;}
            else {let delta=i32::try_from(target as i64-at as i64-5).map_err(|_|"x86 jump overflow")?;self.bytes[at+1..at+5].copy_from_slice(&delta.to_le_bytes());}
        }Ok(self.bytes)
    }
}
fn prolog(c:&mut Code,locals:u8) { c.b(&[0x55,0x8b,0xec,0x83,0xec,locals,0x53,0x56,0x57]); }
fn epilog(c:&mut Code,args:u8) { c.b(&[0x5f,0x5e,0x5b,0x8b,0xe5,0x5d,0xc2,args*4,0]); }
fn save_status(c:&mut Code,base:u32) {c.b(&[0xa3]);c.n(base+24);}
fn method_args(c:&mut Code,argc:u8) {for i in (0..argc).rev(){c.b(&[0xff,0x75,8+i*4]);}}

/// this -> native table record; no object fields or vptrs are changed.
fn lookup(base:u32)->Result<Vec<u8>,String> {
    let mut c=Code::default();c.b(&[0x8b,0x54,0x24,4,0x85,0xd2]);c.j(0x84,"none");c.b(&[0x8b,0x12]);c.mov(0xb8,base+SLOTS);
    c.label("next");c.b(&[0x39,0x50,0x0c]);c.j(0x84,"done");c.b(&[5]);c.n(256);c.b(&[0x3d]);c.n(base+SLOTS+COUNT*256);c.j(0x82,"next");
    c.label("none");c.b(&[0x31,0xc0]);c.label("done");c.b(&[0xc2,4,0]);c.end()
}

/// wrap(this, method_count). Store original methods before modifying the native
/// table. Leave this->lpVtbl unchanged, including when Initialize selects a new
/// validation/initialized table. All writes are private to this game process.
fn wrap(base:u32,protect:u32)->Result<Vec<u8>,String> {
    let mut c=Code::default();prolog(&mut c,8);
    c.b(&[0x8b,0x5d,8,0x85,0xdb]);c.j(0x84,"bad_pointer");c.b(&[0x8b,0x33,0x85,0xf6]);c.j(0x84,"bad_pointer");
    c.b(&[0x83,0x7d,0x0c,37]);c.j(0x84,"lock");c.b(&[0x83,0x7d,0x0c,22]);c.j(0x85,"bad_pointer");
    c.label("lock");c.mov(0xb8,1);c.b(&[0x87,5]);c.n(base);c.b(&[0x85,0xc0]);c.j(0x85,"lock");c.mov(0xbf,base+SLOTS);
    c.label("next");c.b(&[0x39,0x77,0x0c]);c.j(0x84,"success");c.b(&[0x83,0x7f,0x0c,0]);c.j(0x84,"new");
    c.b(&[0x81,0xc7]);c.n(256);c.b(&[0x81,0xff]);c.n(base+SLOTS+COUNT*256);c.j(0x82,"next");c.go("locked_failure");
    c.label("new");c.b(&[0x8b,0x4d,0x0c,0x89,0x4f,8,0x89,0x77,0x0c,0x57,0x83,0xc7,0x10,0xfc,0xf3,0xa5,0x5f,0x8b,0x33]);
    // VirtualProtect(native_vtable, count*4, PAGE_READWRITE, &old).
    c.b(&[0x8d,0x45,0xfc,0x50]);c.push(4);c.b(&[0x8b,0x45,0x0c,0xc1,0xe0,2,0x50,0x56]);c.call(protect);c.b(&[0x85,0xc0]);c.j(0x84,"protect_failed");
    c.b(&[0xc7,6]);c.n(base+QUERY);c.b(&[0xc7,0x46,12]);c.n(base+INITIALIZE);
    c.b(&[0x83,0x7d,0x0c,37]);c.j(0x85,"client");
    c.b(&[0xc7,0x46,25*4]);c.n(base+PEER_ENUM);c.b(&[0xc7,0x46,6*4]);c.n(base+PEER_CONNECT);c.inc(base+4);c.go("restore");
    c.label("client");c.b(&[0xc7,0x46,5*4]);c.n(base+CLIENT_ENUM);c.b(&[0xc7,0x46,7*4]);c.n(base+CLIENT_CONNECT);c.inc(base+8);
    c.label("restore");c.b(&[0x8d,0x45,0xf8,0x50,0xff,0x75,0xfc,0x8b,0x45,0x0c,0xc1,0xe0,2,0x50,0x56]);c.call(protect);c.b(&[0x85,0xc0]);c.j(0x84,"locked_failure");
    c.label("success");c.b(&[0x31,0xc0]);c.go("unlock");
    c.label("protect_failed");c.b(&[0xc7,0x47,0x0c,0,0,0,0]);
    c.label("locked_failure");c.inc(base+20);c.mov(0xb8,E_ACCESSDENIED);save_status(&mut c,base);
    c.label("unlock");c.b(&[0xc7,5]);c.n(base);c.n(0);c.go("done");
    c.label("bad_pointer");c.inc(base+20);c.mov(0xb8,E_POINTER);save_status(&mut c,base);
    c.label("done");epilog(&mut c,2);c.end()
}

/// result(riid, ppv). Only the two supported DirectPlay interfaces are routed.
/// An installation failure is returned to the caller; it cannot silently run
/// a physical-LAN connection in place of the selected GNH room.
fn result(base:u32)->Result<Vec<u8>,String> {
    let mut c=Code::default();prolog(&mut c,4);c.b(&[0x8b,0x55,8,0x85,0xd2]);c.j(0x84,"plain");
    for(off,n)in[(4,0x11d3241b),(8,0x6000a7ae),(12,0x1114b097)]{c.b(&[0x81,0x7a,off]);c.n(n);c.j(0x85,"plain");}
    c.b(&[0x81,0x3a]);c.n(0x5102dacf);c.j(0x84,"peer");c.b(&[0x81,0x3a]);c.n(0x5102dacd);c.j(0x85,"plain");c.mov(0xb9,22);c.go("typed");
    c.label("peer");c.mov(0xb9,37);c.label("typed");c.b(&[0x8b,0x5d,0x0c,0x85,0xdb]);c.j(0x84,"null");c.b(&[0x8b,0x33,0x85,0xf6]);c.j(0x84,"null");
    c.b(&[0x51,0x56]);c.call(base+WRAP);c.b(&[0x85,0xc0]);c.j(0x89,"done");
    c.b(&[0x89,0x45,0xfc,0x56,0x8b,6,0xff,0x50,8,0xc7,3,0,0,0,0,0x8b,0x45,0xfc]);c.go("done");
    c.label("null");c.inc(base+20);c.mov(0xb8,E_POINTER);save_status(&mut c,base);c.go("done");
    c.label("plain");c.b(&[0x31,0xc0]);c.label("done");epilog(&mut c,2);c.end()
}
fn factory(base:u32,original:u32)->Result<Vec<u8>,String> {
    let mut c=Code::default();prolog(&mut c,4);method_args(&mut c,5);c.call(original);c.b(&[0x89,0x45,0xfc,0x85,0xc0]);c.j(0x88,"native");c.inc(base+28);
    c.b(&[0xff,0x75,0x18,0xff,0x75,0x14]);c.call(base+RESULT);c.b(&[0x85,0xc0]);c.j(0x88,"done");c.label("native");c.b(&[0x8b,0x45,0xfc]);c.label("done");epilog(&mut c,5);c.end()
}
fn initialize(base:u32)->Result<Vec<u8>,String> {
    let mut c=Code::default();prolog(&mut c,12);c.inc(base+32);c.b(&[0xff,0x75,8]);c.call(base+LOOKUP);c.b(&[0x85,0xc0]);c.j(0x84,"missing");
    c.b(&[0x8b,0xf8,0x8b,0x40,8,0x89,0x45,0xfc,0x83,0x7d,0x10,0]);c.j(0x84,"plain");
    // Each Initialize gets an immutable callback context, including failed
    // attempts. Never overwrite a context an earlier async operation may use.
    c.mov(0xb8,1);c.b(&[0xf0,0x0f,0xc1,5]);c.n(base+64);c.b(&[0x3d]);c.n(CONTEXT_COUNT);c.j(0x83,"exhausted");
    c.b(&[0xc1,0xe0,4,5]);c.n(base+CONTEXTS);
    c.b(&[0x8b,0x55,0x0c,0x89,0x10,0x8b,0x55,0x10,0x89,0x50,4,0x8b,0x55,8,0x89,0x50,8]);
    c.b(&[0xff,0x75,0x14]);c.push(base+MESSAGE);c.b(&[0x50,0xff,0x75,8]);c.go("invoke");
    c.label("plain");method_args(&mut c,4);
    c.label("invoke");c.b(&[0xff,0x57,16+3*4,0x89,0x45,0xf8,0x85,0xc0]);c.j(0x88,"native");
    c.b(&[0xff,0x75,0xfc,0xff,0x75,8]);c.call(base+WRAP);c.b(&[0x85,0xc0]);c.j(0x88,"done");c.label("native");c.b(&[0x8b,0x45,0xf8]);c.go("done");
    c.label("exhausted");c.inc(base+20);c.mov(0xb8,0x8007000e);c.go("done");
    c.label("missing");c.inc(base+20);c.mov(0xb8,E_UNEXPECTED);c.label("done");save_status(&mut c,base);epilog(&mut c,4);c.end()
}

/// Observe completion metadata only. Forward the original context, message
/// pointer, message contents and the application's HRESULT without alteration.
fn message(base:u32)->Result<Vec<u8>,String> {
    let mut c=Code::default();prolog(&mut c,0);c.inc(base+40);
    c.b(&[0x8b,0x55,0x0c,0x89,0x15]);c.n(base+60);
    c.b(&[0x81,0xfa]);c.n(0xffff000b);c.j(0x85,"async");c.inc(base+44);c.go("forward");
    c.label("async");c.b(&[0x81,0xfa]);c.n(0xffff0003);c.j(0x85,"connect");c.inc(base+48);c.go("completion");
    c.label("connect");c.b(&[0x81,0xfa]);c.n(0xffff0005);c.j(0x85,"forward");c.inc(base+52);
    c.label("completion");c.b(&[0x8b,0x55,0x10,0x85,0xd2]);c.j(0x84,"forward");
    c.b(&[0x83,0x3a,16]);c.j(0x82,"forward");c.b(&[0x8b,0x42,12,0xa3]);c.n(base+56);
    c.label("forward");c.b(&[0x8b,0x5d,8,0x85,0xdb]);c.j(0x84,"null");c.b(&[0x8b,0x43,4,0x85,0xc0]);c.j(0x84,"null");
    c.b(&[0xff,0x75,0x10,0xff,0x75,0x0c,0xff,0x33,0xff,0xd0]);c.go("done");
    c.label("null");c.mov(0xb8,E_POINTER);c.label("done");epilog(&mut c,3);c.end()
}
fn query(base:u32)->Result<Vec<u8>,String> {
    let mut c=Code::default();prolog(&mut c,4);c.inc(base+36);c.b(&[0xff,0x75,8]);c.call(base+LOOKUP);c.b(&[0x85,0xc0]);c.j(0x84,"missing");c.b(&[0x8b,0xf8]);
    method_args(&mut c,3);c.b(&[0xff,0x57,16,0x89,0x45,0xfc,0x85,0xc0]);c.j(0x88,"native");c.b(&[0xff,0x75,0x10,0xff,0x75,0x0c]);c.call(base+RESULT);c.b(&[0x85,0xc0]);c.j(0x88,"done");
    c.label("native");c.b(&[0x8b,0x45,0xfc]);c.go("done");c.label("missing");c.inc(base+20);c.mov(0xb8,E_UNEXPECTED);c.label("done");epilog(&mut c,3);c.end()
}

/// build(out, remote, original_address). Duplicate the caller's address when
/// present. Both operations retain the caller's device components. The local
/// helper is not behind NAT: disable DirectPlay's own UPnP/traversal on this
/// private device clone. GNH continues to manage its existing Internet path.
fn address_builder(base:u32,original:u32,hostname_bytes:u32)->Result<Vec<u8>,String> {
    let mut c=Code::default();prolog(&mut c,4);c.b(&[0x8b,0x75,8,0xc7,6,0,0,0,0,0x8b,0x5d,0x10,0x85,0xdb]);c.j(0x84,"create");
    c.b(&[0x56,0x53,0x8b,3,0xff,0x50,5*4]);c.go("created");
    c.label("create");c.b(&[0x56]);c.push(base+0x110);c.push(1);c.push(0);c.push(base+0x100);c.call(original);
    c.label("created");c.b(&[0x85,0xc0]);c.j(0x88,"failure");c.b(&[0x8b,0x1e,0x85,0xdb]);c.j(0x84,"null");
    c.push(base+0x120);c.b(&[0x53,0x8b,3,0xff,0x50,13*4,0x85,0xc0]);c.j(0x88,"failure");c.b(&[0x83,0x7d,0x0c,0]);c.j(0x84,"device");
    c.push(1);c.push(hostname_bytes);c.push(base+0x180);c.push(base+0x140);c.b(&[0x53,0x8b,3,0xff,0x50,18*4,0x85,0xc0]);c.j(0x88,"failure");
    c.push(2);c.push(4);c.push(base+0x1a0);c.push(base+0x160);c.b(&[0x53,0x8b,3,0xff,0x50,18*4,0x85,0xc0]);c.j(0x88,"failure");
    c.go("success");c.label("device");
    c.push(2);c.push(4);c.push(base+0x1b0);c.push(base+0x1c0);c.b(&[0x53,0x8b,3,0xff,0x50,18*4,0x85,0xc0]);c.j(0x88,"failure");
    c.label("success");c.b(&[0x31,0xc0]);c.go("done");c.label("null");c.mov(0xb8,E_POINTER);
    c.label("failure");c.b(&[0x89,0x45,0xfc,0x8b,0x1e,0x85,0xdb]);c.j(0x84,"status");c.b(&[0x53,0x8b,3,0xff,0x50,8,0xc7,6,0,0,0,0]);
    c.label("status");c.b(&[0x8b,0x45,0xfc]);c.label("done");epilog(&mut c,3);c.end()
}
fn method(base:u32,slot:u8,argc:u8,connect:bool)->Result<Vec<u8>,String> {
    let mut c=Code::default();prolog(&mut c,12);for off in[0xfc,0xf8]{c.b(&[0xc7,0x45,off,0,0,0,0]);}c.inc(base+if connect{16}else{12});
    c.b(&[0xff,0x75,8]);c.call(base+LOOKUP);c.b(&[0x85,0xc0]);c.j(0x84,"missing");c.b(&[0x8b,0xf8]);
    c.b(&[0xff,0x75,0x10]);c.push(1);c.b(&[0x8d,0x45,0xfc,0x50]);c.call(base+BUILD);c.b(&[0x85,0xc0]);c.j(0x88,"failure");
    c.b(&[0xff,0x75,0x14]);c.push(0);c.b(&[0x8d,0x45,0xf8,0x50]);c.call(base+BUILD);c.b(&[0x85,0xc0]);c.j(0x88,"failure");
    for i in(1..=argc).rev(){c.b(&[0xff,0x75,match i{3=>0xfc,4=>0xf8,_=>8+(i-1)*4}]);}
    c.b(&[0xff,0x57,16+slot*4]);c.go("cleanup");c.label("missing");c.mov(0xb8,E_UNEXPECTED);
    c.label("failure");c.inc(base+20);c.label("cleanup");c.b(&[0x89,0x45,0xf4]);save_status(&mut c,base);
    for(off,label)in[(0xf8,"host"),(0xfc,"return")]{c.b(&[0x8b,0x45,off,0x85,0xc0]);c.j(0x84,label);c.b(&[0x50,0x8b,0x10,0xff,0x52,8]);c.label(label);}
    c.b(&[0x8b,0x45,0xf4]);epilog(&mut c,argc);c.end()
}

pub fn image(base:u32,original:u32,protect:u32,route:u16,helper:u16,proxy_ip:Ipv4Addr)->Result<Vec<u8>,String> {
    base.checked_add(SIZE as u32).ok_or("DirectPlay allocation exceeds x86 memory")?;let port=control_port(route,helper)?;
    if original==0||protect==0{return Err("Missing DirectPlay/VirtualProtect export".into())}
    if !usable_ip(proxy_ip){return Err("DirectPlay helper requires a local unicast IPv4 address".into())}
    let hostname=proxy_ip.to_string();let hostname_bytes=(hostname.encode_utf16().count()as u32+1)*2;
    let mut bytes=vec![0;SIZE];
    for(offset,data)in[(0x100,&ADDRESS_CLASS[..]),(0x110,&ADDRESS_IID[..]),(0x120,&TCPIP[..])]{bytes[offset..offset+data.len()].copy_from_slice(data);}
    for(offset,value)in[(0x140,"hostname"),(0x160,"port"),(0x180,hostname.as_str()),(0x1c0,"traversalmode")]{for(i,word)in value.encode_utf16().chain(Some(0)).enumerate(){bytes[offset+i*2..offset+i*2+2].copy_from_slice(&word.to_le_bytes());}}
    bytes[0x1a0..0x1a4].copy_from_slice(&(port as u32).to_le_bytes());
    for(offset,limit,code)in[
        (FACTORY,RESULT,factory(base,original)?),(RESULT,WRAP,result(base)?),(WRAP,LOOKUP,wrap(base,protect)?),(LOOKUP,BUILD,lookup(base)?),
        (BUILD,PEER_ENUM,address_builder(base,original,hostname_bytes)?),(PEER_ENUM,PEER_CONNECT,method(base,25,12,false)?),(PEER_CONNECT,CLIENT_ENUM,method(base,6,12,true)?),
        (CLIENT_ENUM,CLIENT_CONNECT,method(base,5,12,false)?),(CLIENT_CONNECT,INITIALIZE,method(base,7,11,true)?),(INITIALIZE,QUERY,initialize(base)?),(QUERY,MESSAGE,query(base)?),(MESSAGE,SLOTS,message(base)?)
    ]{if offset as usize+code.len()>limit as usize{return Err("DirectPlay method exceeds its code region".into())}let start=offset as usize;bytes[start..start+code.len()].copy_from_slice(&code);}
    Ok(bytes)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn control_uses_adapter_while_hd2_gameplay_keeps_its_loopback_route() {
        assert!(adapter_listener(55019,2302));assert!(adapter_listener(55019,2400));
        assert!(!adapter_listener(55019,2301));assert!(!adapter_listener(55019,2401));
        assert!(adapter_listener(55020,31567));
        for port in [2302,31568,31569,31570]{assert!(!adapter_listener(55020,port));}
        assert!(!adapter_listener(55024,7777));
        assert_eq!(control_port(55019,41000),Ok(41000));
        assert_eq!(control_port(55020,41000),Ok(41001));
        let local=Ipv4Addr::new(192,168,1,49);
        assert!(accepts_source(55019,2302,local,local.into()));
        assert!(accepts_source(55020,31567,local,Ipv4Addr::LOCALHOST.into()));
        assert!(!accepts_source(55019,2302,local,Ipv4Addr::new(192,168,1,9).into()));
        assert!(!accepts_source(55020,31567,local,Ipv4Addr::new(192,168,1,9).into()));
        assert!(accepts_source(55020,31568,local,Ipv4Addr::new(127,0,0,3).into()));
    }
    #[test]
    fn endpoints_are_scoped_to_profile_and_active_room_lifetime() {
        let a=Ipv4Addr::new(192,168,1,49);let b=Ipv4Addr::new(10,40,5,6);
        for invalid in [Ipv4Addr::UNSPECIFIED,Ipv4Addr::BROADCAST,Ipv4Addr::new(239,1,2,3)] {
            assert!(register_join(55019,1,invalid).is_err());
            assert!(image(0x400000,1,1,55019,40000,invalid).is_err());
        }
        assert!(register_join(55024,1,a).is_err());assert!(register_join(55019,0,a).is_err());
        assert_eq!(join_ip(55019),None);assert_eq!(join_ip(55020),None);
        let old=register_join(55019,1,a).unwrap();let other=register_join(55020,2,b).unwrap();
        assert_eq!(join_ip(55019),Some(a));assert_eq!(join_ip(55020),Some(b));
        // A restarted room may reuse the same peer channel ID.
        let current=register_join(55019,1,b).unwrap();drop(old);
        assert_eq!(join_ip(55019),Some(b));drop(current);
        assert_eq!(join_ip(55019),None);assert_eq!(join_ip(55020),Some(b));drop(other);
        assert_eq!(join_ip(55020),None);
    }
}

#[cfg(windows)]
pub mod native {
    use super::*;
    use crate::*;
    unsafe fn factory_slots(process:*mut c_void,base:usize,expected:u32)->Vec<usize> {
        let read=|offset:usize|nfs_mw_read_remote_u32(process,base+offset);let mut slots=Vec::new();
        let Ok(pe)=read(0x3c).map(|n|n as usize)else{return slots};
        if pe>0x10000||read(pe).ok()!=Some(0x4550){return slots}let optional=pe+24;
        if nfs_mw_read_remote_u16(process,base+optional).ok()!=Some(0x10b){return slots}
        let Ok(size)=read(optional+56).map(|n|n as usize)else{return slots};let Ok(imports)=read(optional+104).map(|n|n as usize)else{return slots};
        if imports==0||size>128*1024*1024{return slots}
        for i in 0..256{let descriptor=imports+i*20;if descriptor+20>size{break}let Ok(first)=read(descriptor+16).map(|n|n as usize)else{break};if first==0{break}
            for j in 0..4096{let offset=first+j*4;if offset+4>size{break}match read(offset){Ok(0)|Err(_)=>break,Ok(value)if value==expected=>slots.push(base+offset),_=>{}}}
        }slots
    }
    pub fn watch(app:AppHandle,pid:u32,route:u16,helper:u16,label:String,executable:std::path::PathBuf) {
        std::thread::spawn(move||unsafe{
            let process=OpenProcess(PROCESS_QUERY_INFORMATION_FLAG|PROCESS_VM_OPERATION_FLAG|PROCESS_VM_READ_FLAG|PROCESS_VM_WRITE_FLAG,0,pid);
            if process.is_null(){emit_bridge_simple(&app,"error",format!("{label} DirectPlay process could not be opened"));return}
            let mut installed=None;let mut iat_original=None;let mut iat_slots=std::collections::HashSet::new();let mut scanned=Instant::now()-Duration::from_secs(1);
            let mut last=[0_u32;15];let mut reported=Instant::now();let mut last_error=String::new();
            while interstate76_process_is_running(process){
                if installed.is_none(){
                    let attempt=(||->Result<(usize,Ipv4Addr),String>{
                        let proxy_ip=join_ip(route).ok_or("Waiting for the active DirectPlay adapter helper socket")?;
                        let export=nfs_mw_remote_winsock_export_in_module(process,"combase.dll","CoCreateInstance").or_else(|_|nfs_mw_remote_winsock_export_in_module(process,"ole32.dll","CoCreateInstance"))?;
                        let protect=nfs_mw_remote_winsock_export_in_module(process,"kernelbase.dll","VirtualProtect").or_else(|_|nfs_mw_remote_winsock_export_in_module(process,"kernel32.dll","VirtualProtect"))?;
                        let hotpatch=prostreet_validate_winsock_hotpatch_entry(process,export,"DirectPlay CoCreateInstance").ok();let original=hotpatch.unwrap_or(export);
                        let remote=VirtualAllocEx(process,std::ptr::null_mut(),SIZE,MEM_COMMIT_FLAG|MEM_RESERVE_FLAG,PAGE_EXECUTE_READWRITE_FLAG);if remote.is_null(){return Err(std::io::Error::last_os_error().to_string())}let ptr=remote as usize;
                        let prepared=(||->Result<(),String>{let base=u32::try_from(ptr).map_err(|_|"DirectPlay allocation is not x86")?;let bytes=image(base,original,protect,route,helper,proxy_ip)?;nfs_mw_write_remote_bytes(process,ptr,&bytes,"DirectPlay lifecycle route")?;FlushInstructionCache(process,remote,SIZE);Ok(())})();
                        if let Err(error)=prepared{VirtualFreeEx(process,remote,0,MEM_RELEASE_FLAG);return Err(error)}
                        // Retain initialized code once an IAT/entry could point at it.
                        if hotpatch.is_some(){prostreet_apply_winsock_hotpatch(process,export,ptr as u32+FACTORY,"DirectPlay CoCreateInstance")?;}else{iat_original=Some(export)}Ok((ptr,proxy_ip))
                    })();
                    match attempt{
                        Ok((ptr,proxy_ip))=>{installed=Some(ptr);emit_bridge_simple(&app,"hook-status",format!("{label} DirectPlay 8 JOIN lifecycle route armed: original interface identities and device components retained; local DirectPlay NAT traversal disabled; async completions watched; this PC's IPv4 helper {proxy_ip}:{}. The remote HOST is reached through GNH only.",control_port(route,helper).unwrap()));},
                        Err(error)=>if error!=last_error{last_error=error.clone();emit_bridge_simple(&app,"hook-status",format!("{label} waiting for DirectPlay lifecycle hooks: {error}"));}
                    }
                }
                if let Some(ptr)=installed{
                    if let Some(original)=iat_original.filter(|_|scanned.elapsed()>=Duration::from_millis(250)){
                        scanned=Instant::now();let parent=executable.parent().map(|p|p.to_string_lossy().to_ascii_lowercase()).unwrap_or_default();let main=nfs_mw_image_base_from_wow64_peb(process).ok();
                        if let Ok(modules)=nfs_mw_list_wow64_module_files(process){for(_, (base,path))in modules{
                            if Some(base)!=main&&!path.to_string_lossy().to_ascii_lowercase().starts_with(&parent){continue}
                            for slot in factory_slots(process,base,original){if !iat_slots.contains(&slot)&&nfs_mw_patch_iat_pointer(process,slot,ptr as u32+FACTORY,"DirectPlay CoCreateInstance").is_ok(){iat_slots.insert(slot);emit_bridge_simple(&app,"hook-status",format!("{label} DirectPlay lifecycle factory IAT installed in {}.",path.file_name().unwrap_or_default().to_string_lossy()));}}
                        }}
                    }
                    let mut now=[0_u32;15];let mut read=0;
                    if ReadProcessMemory(process,(ptr+4)as*const c_void,now.as_mut_ptr()as*mut c_void,60,&mut read)!=0&&read==60&&now!=last&&(last==[0;15]||reported.elapsed()>=Duration::from_secs(5)){
                        emit_bridge_simple(&app,if now[4]>last[4]{"error"}else{"hook-status"},format!("{label} DIRECTPLAY SESSION ROUTE: peer-tables={} client-tables={} init={} query={} enum={} connect={} route-errors={} last-HRESULT=0x{:08X}; callbacks={} rooms={} async-done={} connect-done={} async-HRESULT=0x{:08X} last-message=0x{:08X}. Native interface pointers are preserved. UDP FLOW confirms packets separately.",now[0],now[1],now[7],now[8],now[2],now[3],now[4],now[5],now[9],now[10],now[11],now[12],now[13],now[14]));last=now;reported=Instant::now();
                    }
                }
                std::thread::sleep(Duration::from_millis(50));
            }CloseHandle(process);
        });
    }
}

#[cfg(test)]
mod thief2_tests {
    use super::*;
    #[test]
    fn thief_uses_only_its_5198_control_endpoint_and_retains_existing_routes() {
        assert!(enabled(55027)); assert_eq!(native_control_port(55027), Some(5198));
        assert_eq!(control_port(55027, 40000), Ok(40000)); assert!(adapter_listener(55027, 5198));
        for port in [2302, 31567, 31568, 5199] { assert!(!adapter_listener(55027, port)); }
        assert_eq!(native_control_port(55019), Some(2302)); assert_eq!(control_port(55019, 40000), Ok(40000));
        assert_eq!(native_control_port(55020), Some(31567)); assert_eq!(control_port(55020, 40000), Ok(40001));
        let local = Ipv4Addr::new(192,168,1,3);
        assert!(accepts_source(55027, 5198, local, local.into()));
        assert!(!accepts_source(55027, 5198, local, Ipv4Addr::new(192,168,1,9).into()));
        let guard = register_join(55027, 123, local).unwrap(); assert_eq!(join_ip(55027), Some(local));
        assert!(image(0x400000, 1, 1, 55027, 40000, local).is_ok()); drop(guard); assert_eq!(join_ip(55027), None);
    }
}
