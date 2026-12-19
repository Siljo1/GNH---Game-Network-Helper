use std::{collections::{HashMap,HashSet},ffi::c_void,fs,net::Ipv4Addr,path::PathBuf,process::Command,time::{Duration,Instant},sync::{Mutex,atomic::{AtomicU32,Ordering}}};
#[derive(Clone)] struct AppHandle;
fn emit_bridge_simple(_: &AppHandle,_: &str,_: String){}
mod game_elevation {
    use super::{AppHandle, Command};
    use std::process::Child;

    pub enum Route {
        CapturedLan { profile: String, game_port: u16, helper_port: u16 },
        Worms { host: bool },
    }
    pub enum Started<T> { Native(T), Elevated }
    pub fn start_game(
        _: &AppHandle, command: &mut Command, _: &str, _: &str, _: &[String], _: Route,
    ) -> Result<Started<Child>, String> {
        command.spawn().map(Started::Native).map_err(|error| error.to_string())
    }
}
#[derive(Default)]struct NfsMwWinsockImports {bind:Option<u32>,connect:Option<u32>,wsa_connect:Option<u32>,sendto:Option<u32>,wsa_send_to:Option<u32>}
mod games {
    pub struct Game {pub id:u8} pub fn resolve(_: &str)->Game{Game{id:1}}
    pub mod borderlands { pub fn enabled(_:u8)->bool{false} pub const DISCOVERY_PORT:u16=14001; pub const COLLECTOR_PORT:u16=40140; }
    pub mod captured_lan {pub struct Route{pub game_port:u16}pub fn resolve(_:u8)->Option<Route>{Some(Route{game_port:5069})}}
    #[derive(Clone,Copy)] pub enum GameId { Thief2MetalAge, WormsWorldPartyRemastered, BmwM3Challenge, Juiced, Fear2, Daikatana, DeltaForceBhd, DeltaForceBhdCoop, MidnightClub2, TocaRaceDriver2, TocaRaceDriver3,Cultures2,HiddenDangerous2,Timeshift,Jericho,Crysis }
    /* BATCH_ROUTE */
    pub struct GamePolicy; impl GamePolicy { pub const GENERIC: Self = Self; }
    pub struct GameSpec { pub id:GameId, pub profile:&'static str, pub policy:GamePolicy }
    pub mod profiles { pub(crate) use crate::worms_world_party_remastered; }
}
const PROCESS_QUERY_INFORMATION_FLAG:u32=1024; const PROCESS_VM_OPERATION_FLAG:u32=8;
const PROCESS_VM_READ_FLAG:u32=16; const PROCESS_VM_WRITE_FLAG:u32=32;
const MEM_COMMIT_FLAG:u32=4096; const MEM_RESERVE_FLAG:u32=8192; const MEM_RELEASE_FLAG:u32=32768;const PAGE_EXECUTE_READWRITE_FLAG:u32=64;
unsafe fn OpenProcess(_:u32,_:i32,_:u32)->*mut c_void{std::ptr::null_mut()}
unsafe fn CloseHandle(_:*mut c_void)->i32{1}
unsafe fn VirtualAllocEx(_:*mut c_void,_:*mut c_void,_:usize,_:u32,_:u32)->*mut c_void{std::ptr::null_mut()}
unsafe fn VirtualFreeEx(_:*mut c_void,_:*mut c_void,_:usize,_:u32)->i32{1}
unsafe fn FlushInstructionCache(_:*mut c_void,_:*const c_void,_:usize)->i32{1}
unsafe fn ReadProcessMemory(_:*mut c_void,_:*const c_void,_:*mut c_void,_:usize,_:*mut usize)->i32{0}
unsafe fn interstate76_process_is_running(_:*mut c_void)->bool{false}
unsafe fn nfs_mw_write_remote_bytes(_:*mut c_void,_:usize,_:&[u8],_:&str)->Result<(),String>{Ok(())}
unsafe fn nfs_rivals_list_native_module_files(_:*mut c_void,_:u32)->Result<HashMap<String,(usize,PathBuf)>,String>{Ok(HashMap::new())}
unsafe fn nfs_mw_list_wow64_module_files(_:*mut c_void)->Result<HashMap<String,(usize,PathBuf)>,String>{Ok(HashMap::new())}
unsafe fn nfs_rivals_remote_native_export64(_:&HashMap<String,(usize,PathBuf)>,_:&str,_:&str)->Result<usize,String>{Ok(0)}
unsafe fn nfs_mw_remote_winsock_export(_:*mut c_void,_:&str)->Result<u32,String>{Ok(0)}
fn nfs_rivals_winsock_iat_rvas64(_:&std::path::Path)->Result<NfsMwWinsockImports,String>{Ok(NfsMwWinsockImports::default())}
fn nfs_mw_winsock_iat_rvas(_:&std::path::Path)->Result<NfsMwWinsockImports,String>{Ok(NfsMwWinsockImports::default())}
unsafe fn nfs_rivals_wait_resolved_iat_pointer64(_:*mut c_void,_:usize,_:&str)->Result<usize,String>{Ok(0)}
unsafe fn nfs_mw_wait_resolved_iat_pointer(_:*mut c_void,_:usize,_:&str)->Result<u32,String>{Ok(0)}
unsafe fn nfs_rivals_patch_iat_pointer64(_:*mut c_void,_:usize,_:usize,_:&str)->Result<(),String>{Ok(())}
unsafe fn nfs_mw_patch_iat_pointer(_:*mut c_void,_:usize,_:u32,_:&str)->Result<(),String>{Ok(())}
fn pe_u32(b:&[u8],i:usize)->Option<u32>{Some(u32::from_le_bytes(b.get(i..i+4)?.try_into().ok()?))}
fn pe_u16(b:&[u8],i:usize)->Option<u16>{Some(u16::from_le_bytes(b.get(i..i+2)?.try_into().ok()?))}

#[test] fn separate_lobby_and_game_channels_return_real_udp_replies_to_the_correct_socket(){
    use std::net::UdpSocket;
    let query=UdpSocket::bind("127.0.0.1:0").unwrap();let game=UdpSocket::bind("127.0.0.1:0").unwrap();
    let helper=UdpSocket::bind("127.0.0.1:0").unwrap();let server=UdpSocket::bind("127.0.0.1:0").unwrap();
    for socket in [&query,&game,&helper,&server]{socket.set_read_timeout(Some(Duration::from_secs(2))).unwrap();}
    let mut flows=lobby_route::JoinFlows::new(987);let mut channels=Vec::new();let mut buffer=[0_u8;1024];
    for (source,payload) in [(&query,b"\xff\xff\xff\xffinfo 7".as_slice()),(&game,b"\x00\xf0\x80\x08CRANTIME\x01gameplay".as_slice()),(&query,b"\xff\xff\xff\xffgetinfo 2026".as_slice())]{
        source.send_to(payload,helper.local_addr().unwrap()).unwrap();let (n,src)=helper.recv_from(&mut buffer).unwrap();
        let channel=flows.channel(src,5069,Instant::now()).unwrap().0;
        server.send_to(&buffer[..n],flows.destination(channel,5069,Instant::now()).unwrap()).unwrap();
        let (received,_)=source.recv_from(&mut buffer).unwrap();assert_eq!(&buffer[..received],payload);channels.push(channel);
    }
    assert_ne!(channels[0],channels[1]);assert_eq!(channels[0],channels[2]);
}

#[cfg(target_arch="x86_64")]
mod machine {
    use super::*;
    static OBSERVED:Mutex<Vec<usize>>=Mutex::new(Vec::new());static LAST_ERROR:AtomicU32=AtomicU32::new(0);
    unsafe extern "win64" fn set_error(value:u32){LAST_ERROR.store(value,Ordering::SeqCst);}
    unsafe extern "win64" fn connect(s:usize,a:usize,n:i32)->i32{*OBSERVED.lock().unwrap()=vec![s,a,n as usize];37}
    unsafe extern "win64" fn wsaconnect(s:usize,a:usize,n:i32,c:usize,d:usize,e:usize,f:usize)->i32{*OBSERVED.lock().unwrap()=vec![s,a,n as usize,c,d,e,f];37}
    unsafe extern "win64" fn sendto(s:usize,b:usize,n:i32,f:i32,a:usize,l:i32)->i32{*OBSERVED.lock().unwrap()=vec![s,b,n as usize,f as usize,a,l as usize];37}
    unsafe extern "win64" fn wsasendto(s:usize,b:usize,n:u32,w:usize,f:u32,a:usize,l:i32,o:usize,c:usize)->i32{*OBSERVED.lock().unwrap()=vec![s,b,n as usize,w,f as usize,a,l as usize,o,c];37}
    #[cfg(unix)] extern "C"{fn mmap(a:*mut c_void,n:usize,p:i32,f:i32,d:i32,o:isize)->*mut c_void;fn munmap(a:*mut c_void,n:usize)->i32;}
    #[cfg(windows)] #[link(name="kernel32")]extern "system"{fn VirtualAlloc(a:*mut c_void,n:usize,t:u32,p:u32)->*mut c_void;fn VirtualFree(a:*mut c_void,n:usize,t:u32)->i32;}
    struct Executable(*mut c_void);
    impl Executable {unsafe fn new(bytes:&[u8])->Self{
        #[cfg(unix)]let p=mmap(std::ptr::null_mut(),4096,7,0x22,-1,0);
        #[cfg(windows)]let p=VirtualAlloc(std::ptr::null_mut(),4096,0x3000,0x40);
        assert!(!p.is_null()&&(p as isize)!=-1);std::ptr::copy_nonoverlapping(bytes.as_ptr(),p as *mut u8,bytes.len());Self(p)
    }}
    impl Drop for Executable{fn drop(&mut self){unsafe{#[cfg(unix)]{munmap(self.0,4096);}#[cfg(windows)]{VirtualFree(self.0,0,0x8000);}}}}
    fn sockaddr(family:u16,port:u16,ip:[u8;4])->[u8;28]{let mut b=[0;28];b[..2].copy_from_slice(&family.to_le_bytes());b[2..4].copy_from_slice(&port.to_be_bytes());b[4..8].copy_from_slice(&ip);b}
    unsafe fn call(api:lobby_route::Api,code:*mut c_void,address:usize,length:i32)->i32{
        match api{
            lobby_route::Api::Connect|lobby_route::Api::Bind=>std::mem::transmute::<_,unsafe extern "win64" fn(usize,usize,i32)->i32>(code)(11,address,length),
            lobby_route::Api::WsaConnect=>std::mem::transmute::<_,unsafe extern "win64" fn(usize,usize,i32,usize,usize,usize,usize)->i32>(code)(11,address,length,44,55,66,77),
            lobby_route::Api::SendTo=>std::mem::transmute::<_,unsafe extern "win64" fn(usize,usize,i32,i32,usize,i32)->i32>(code)(11,22,33,44,address,length),
            lobby_route::Api::WsaSendTo=>std::mem::transmute::<_,unsafe extern "win64" fn(usize,usize,u32,usize,u32,usize,i32,usize,usize)->i32>(code)(11,22,33,44,55,address,length,88,99),
        }
    }
    #[test]fn real_x64_stubs_preserve_every_argument_and_only_redirect_selected_game_ports(){unsafe{
        for (api,original,expected,address_index) in [
            (lobby_route::Api::Connect,connect as usize,vec![11,0,16],1),
            (lobby_route::Api::Bind,connect as usize,vec![11,0,16],1),
            (lobby_route::Api::WsaConnect,wsaconnect as usize,vec![11,0,16,44,55,66,77],1),
            (lobby_route::Api::SendTo,sendto as usize,vec![11,22,33,44,0,16],4),
            (lobby_route::Api::WsaSendTo,wsasendto as usize,vec![11,22,33,44,55,0,16,88,99],5),
        ]{
            let proxy=sockaddr(2,5069,[127,0,0,1]);let counters=[AtomicU32::new(0),AtomicU32::new(0)];
            let spec=lobby_route::Stub{original,proxy:proxy.as_ptr() as usize,counters:counters.as_ptr() as usize,set_last_error:set_error as usize,native_port:5069,selected_port:54321,loopback_passthrough:false};
            let executable=Executable::new(&lobby_route::build64(api,&spec));
            for (family,port,ip,redirect) in [(2,5069,[224,69,69,69],true),(2,54321,[192,168,1,9],true),(2,5069,[255,255,255,255],true),(2,443,[192,168,1,9],false),(23,443,[0,0,0,0],false)]{
                let address=sockaddr(family,port,ip);let before=address;
                assert_eq!(call(api,executable.0,address.as_ptr() as usize,28),37);
                let mut wanted=expected.clone();wanted[address_index]=if redirect{proxy.as_ptr() as usize}else{address.as_ptr() as usize};
                if !redirect{wanted[address_index+1]=28;}assert_eq!(*OBSERVED.lock().unwrap(),wanted);assert_eq!(address,before);
            }
            assert_eq!(counters[0].load(Ordering::SeqCst),3);
            for (addr,len) in [(0,28),(proxy.as_ptr() as usize,2)]{
                assert_eq!(call(api,executable.0,addr,len),37);
                let result=OBSERVED.lock().unwrap().clone();assert_eq!(result[address_index],addr);assert_eq!(result[address_index+1],len as usize);
            }
            OBSERVED.lock().unwrap().clear();let address=sockaddr(23,5069,[0,0,0,0]);
            assert_eq!(call(api,executable.0,address.as_ptr() as usize,28),-1);assert!(OBSERVED.lock().unwrap().is_empty());
            assert_eq!(LAST_ERROR.load(Ordering::SeqCst),10051);assert_eq!(counters[1].load(Ordering::SeqCst),1);
        }
    }}
    #[test]fn x86_builders_reject_high_pointers_and_cover_all_stdcall_stack_sizes(){
        for api in [lobby_route::Api::Connect,lobby_route::Api::WsaConnect,lobby_route::Api::SendTo,lobby_route::Api::WsaSendTo]{
            let mut spec=lobby_route::Stub{original:4096,proxy:8192,counters:12288,set_last_error:16384,native_port:27015,selected_port:27015,loopback_passthrough:false};
            assert!(!lobby_route::build32(api,&spec).unwrap().is_empty());spec.proxy=u32::MAX as usize+1;
            assert!(lobby_route::build32(api,&spec).is_err());
        }
    }
}
