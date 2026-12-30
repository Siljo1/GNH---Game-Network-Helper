// Two independent PCs use complementary loopback addresses. The copies of
// the game agree on both player IDs, including the IDs stored in lobby slots.
use std::{fs, io::{self,Write}, net::{Ipv4Addr,UdpSocket}, path::{Path,PathBuf}};

const GAME: &str = "ZeroHourRemastered64.exe";
const ENGINE: &str = "GNH-LAN64.exe";


pub fn addresses(host: bool) -> (Ipv4Addr, Ipv4Addr) {
    let second=Ipv4Addr::new(127,0,0,2);
    if host {(Ipv4Addr::LOCALHOST, second)} else {(second, Ipv4Addr::LOCALHOST)}
}

pub fn reserve(host:bool) -> Result<Vec<(u16,UdpSocket)>,String> {
    let (game,peer)=addresses(host);
    let mut sockets=Vec::new();
    for port in [8086,8088] {
        let s=UdpSocket::bind((peer,port)).map_err(|e|format!("GNH LAN cannot reserve {peer}:{port} ({e}). Close other rooms first."))?;
        s.connect((game,port)).map_err(|e|format!("ZHR UDP {port}: {e}"))?;
        s.set_nonblocking(true).map_err(|e|e.to_string())?;
        sockets.push((port,s));
    }
    Ok(sockets)
}

#[derive(Clone, Copy)]
struct Asset {
    name: &'static str,
    size: usize,
    digest: &'static str,
}

const LICENSE_FILE: Asset = Asset {
    name: "GNH-LAN64-LICENSE.md",
    size: 37_351,
    digest: "aafe9ca8ad6448657385769ce5b3259eff9ef81890356734a63151f9fb4ba4b2",
};
const ENGINE_FILE: Asset = Asset {
    name: ENGINE,
    size: 30_208_000,
    digest: "9d25a047fab74f477bf48d2a338cce14f143820610de4614325c864df5c8f41c",
};
const FOLDER: &str = "/ab/netplay/GNH/Zero_Hour_Remastered_Patched/";

fn hash(bytes: &[u8]) -> String {
    use sha2::{Digest, Sha256};
    format!("{:x}", Sha256::digest(bytes))
}

fn original(path: &str) -> Result<PathBuf,String> {
    let path=Path::new(path.trim());
    if !path.is_absolute() || !path.file_name().is_some_and(|s|s.eq_ignore_ascii_case(GAME) || s.eq_ignore_ascii_case(ENGINE)) {
        return Err(format!("Select the original {GAME} in GameData."));
    }
    // A user may select the LAN build after Patch. Always validate the original too.
    let orig=path.with_file_name(GAME);
    if orig.is_symlink() || !orig.is_file() || orig.metadata().map(|m|m.len()).unwrap_or(0)!=30_139_904
        || hash(&fs::read(&orig).map_err(|e|format!("Cannot read ZHR: {e}"))?)!="09331cb7e780eb049a838abfa5952e190ed6ef1d9bc27a1c86b3a3664130ccb5" {
        return Err(format!("Select the original {GAME} from 2026.12.6-dev+4793112ec x64. No files replaced."));
    }
    Ok(orig)
}

fn present(orig:&Path, file:Asset) -> Result<bool,String> {
    let path=orig.with_file_name(file.name);
    match fs::symlink_metadata(&path) {
        Err(e) if e.kind()==io::ErrorKind::NotFound=>Ok(false),
        Err(e)=>Err(format!("{}: {e}",path.display())),
        Ok(meta) if meta.is_file() && meta.len()==file.size as u64
            && fs::read(&path).is_ok_and(|bytes|hash(&bytes)==file.digest)=>Ok(true),
        Ok(_)=>Err(format!("{} does not match the verified release. Move it aside and click Patch again. No files replaced.",path.display())),
    }
}

// HOST, JOIN and launch only verify local files. They never download an executable.
pub fn resolve(path:&str)->Result<PathBuf,String> {
    let orig=original(path)?;
    for file in [LICENSE_FILE,ENGINE_FILE] {
        if !present(&orig,file)? {return Err(format!("Missing {}. Click Patch once on this PC before HOST or JOIN.",file.name))}
    }
    Ok(orig.with_file_name(ENGINE))
}

#[cfg(windows)]
fn publish(tmp:&Path,dest:&Path)->io::Result<()> {
    use std::os::windows::ffi::OsStrExt;
    #[link(name="kernel32")]
    extern "system" { fn MoveFileW(from:*const u16,to:*const u16)->i32; }
    let from:Vec<_>=tmp.as_os_str().encode_wide().chain(Some(0)).collect();
    let to:Vec<_>=dest.as_os_str().encode_wide().chain(Some(0)).collect();
    // Same directory. MoveFileW fails if the destination appeared during the download.
    if unsafe {MoveFileW(from.as_ptr(),to.as_ptr())}==0 {Err(io::Error::last_os_error())} else {Ok(())}
}

#[cfg(not(windows))]
fn publish(tmp:&Path,dest:&Path)->io::Result<()> {
    fs::hard_link(tmp,dest)?;
    fs::remove_file(tmp)
}

fn stage(orig:&Path,file:Asset,bytes:&[u8])->Result<(),String> {
    if bytes.len()!=file.size || hash(bytes)!=file.digest {
        return Err(format!("Size or SHA-256 mismatch for {}. Download rejected.",file.name));
    }
    let target=orig.with_file_name(file.name);
    let nonce=std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_nanos();
    let tmp=orig.with_file_name(format!(".{}-{}-{nonce}.part",file.name,std::process::id()));
    let mut out=fs::OpenOptions::new().write(true).create_new(true).open(&tmp)
        .map_err(|e|format!("Cannot write {}. Check game folder permissions. {e}",tmp.display()))?;
    let result=(||->io::Result<()> {
        out.write_all(bytes)?;
        out.sync_all()?;
        drop(out);
        #[cfg(windows)]
        if file.name==ENGINE {
            let mut zone=tmp.as_os_str().to_os_string();
            zone.push(":Zone.Identifier");
            fs::write(zone,format!("[ZoneTransfer]\r\nZoneId=3\r\nHostUrl=https://www.siljo-planet.net{FOLDER}{}\r\n",file.name))?;
        }
        publish(&tmp,&target)
    })();
    if let Err(e)=result {
        let _=fs::remove_file(&tmp);
        return Err(format!("Cannot install {}. {e}",target.display()))
    }
    Ok(())
}

fn install_with(orig:&Path, mut fetch:impl FnMut(Asset)->Result<Vec<u8>,String>)->Result<(),String> {
    let need_license=!present(orig,LICENSE_FILE)?;
    let need_engine=!present(orig,ENGINE_FILE)?;
    if need_license {stage(orig,LICENSE_FILE,&fetch(LICENSE_FILE)?)?;}
    if need_engine {stage(orig,ENGINE_FILE,&fetch(ENGINE_FILE)?)?;}
    Ok(())
}

#[cfg(windows)]
pub fn install(path:&str,mut progress:impl FnMut(String))->Result<PathBuf,String> {
    let orig=original(path)?;
    install_with(&orig,|asset| {
        progress(format!("Downloading {}…",asset.name));
        let data=web::get(asset, &mut progress)?;
        progress(format!("Checking SHA-256 for {}…",asset.name));
        Ok(data)
    })?;
    resolve(path)
}

#[cfg(windows)]
mod web {
    use super::{Asset,FOLDER};
    use std::{ffi::c_void, io, ptr, time::{Duration, Instant}};
    type Handle = *mut c_void;
    #[link(name = "winhttp")]
    extern "system" {
        fn WinHttpOpen(agent: *const u16, access: u32, proxy: *const u16, bypass: *const u16, flags: u32) -> Handle;
        fn WinHttpConnect(session: Handle, host: *const u16, port: u16, reserved: u32) -> Handle;
        fn WinHttpSetTimeouts(handle: Handle, resolve: i32, connect: i32, send: i32, receive: i32) -> i32;
        fn WinHttpOpenRequest(connect: Handle, verb: *const u16, path: *const u16, version: *const u16, referer: *const u16, accept: *const *const u16, flags: u32) -> Handle;
        fn WinHttpSetOption(request: Handle, option: u32, buffer: *mut c_void, length: u32) -> i32;
        fn WinHttpSendRequest(request: Handle, headers: *const u16, header_length: u32, body: *const c_void, body_length: u32, total_length: u32, context: usize) -> i32;
        fn WinHttpReceiveResponse(request: Handle, reserved: *mut c_void) -> i32;
        fn WinHttpQueryHeaders(request: Handle, level: u32, name: *const u16, buffer: *mut c_void, length: *mut u32, index: *mut u32) -> i32;
        fn WinHttpReadData(request: Handle, buffer: *mut c_void, count: u32, read: *mut u32) -> i32;
        fn WinHttpCloseHandle(handle: Handle) -> i32;
    }
    fn wide(s: &str) -> Vec<u16> { s.encode_utf16().chain(Some(0)).collect() }
    fn error(action: &str) -> String { format!("ZHR download HTTPS {action} failed: {}", io::Error::last_os_error()) }
    struct Owned(Handle);
    impl Owned {
        fn checked(handle: Handle, action: &str) -> Result<Self, String> { if handle.is_null() { Err(error(action)) } else { Ok(Self(handle)) } }
    }
    impl Drop for Owned { fn drop(&mut self) { unsafe { WinHttpCloseHandle(self.0); } } }
    pub fn get(asset:Asset, progress:&mut impl FnMut(String))->Result<Vec<u8>,String> {
        let path=format!("{FOLDER}{}",asset.name);
        let agent = wide("GameNetworkHelper/0.7.165 ZHR");
        let session = Owned::checked(unsafe { WinHttpOpen(agent.as_ptr(), 4, ptr::null(), ptr::null(), 0) }, "session")?;
        if unsafe { WinHttpSetTimeouts(session.0, 15000, 15000, 30000, 30000) } == 0 { return Err(error("timeouts")); }
        let host = wide("www.siljo-planet.net");
        let connect = Owned::checked(unsafe { WinHttpConnect(session.0, host.as_ptr(), 443, 0) }, "connect")?;
        let verb = wide("GET");let path = wide(&path);
        let request = Owned::checked(unsafe { WinHttpOpenRequest(connect.0, verb.as_ptr(), path.as_ptr(), ptr::null(), ptr::null(), ptr::null(), 0x00800000) }, "request")?;
        let mut disable = 3u32; // Keep the default TLS checks and disable redirects.
        if unsafe { WinHttpSetOption(request.0, 63, &mut disable as *mut _ as *mut c_void, 4) } == 0 { return Err(error("redirect policy")); }
        if unsafe { WinHttpSendRequest(request.0, ptr::null(), 0, ptr::null(), 0, 0, 0) } == 0 { return Err(error("send")); }
        if unsafe { WinHttpReceiveResponse(request.0, ptr::null_mut()) } == 0 { return Err(error("receive")); }
        let mut status = 0u32;let mut length = 4u32;
        if unsafe { WinHttpQueryHeaders(request.0, 19 | 0x20000000, ptr::null(), &mut status as *mut _ as *mut c_void, &mut length, ptr::null_mut()) } == 0 { return Err(error("HTTP status")); }
        if status!=200 {return Err(format!("Download of {} returned HTTP {status}.",asset.name))}
        let start=Instant::now();
        let mut bytes=Vec::with_capacity(asset.size);
        let mut chunk=[0u8;32768];
        let mut last=0;
        loop {
            if start.elapsed()>Duration::from_secs(300) {return Err("ZHR download timed out. Click Patch to retry.".into())}
            let mut read=0u32;
            if unsafe {WinHttpReadData(request.0,chunk.as_mut_ptr().cast(),chunk.len() as u32,&mut read)}==0 {
                return Err(error("response body"));
            }
            if read==0 {break}
            if read as usize>chunk.len() || bytes.len()+read as usize>asset.size {
                return Err(format!("{} exceeds its expected size.",asset.name));
            }
            bytes.extend_from_slice(&chunk[..read as usize]);
            let pct=bytes.len()*100/asset.size;
            if pct!=last {
                progress(format!("Downloading {}… {pct}%",asset.name));
                last=pct;
            }
        }
        Ok(bytes)
    }
}

#[cfg(windows)]
pub fn launch(path:&str,host:bool,args:Vec<String>)->Result<String,String>{
    let exe=resolve(path)?;
    let cwd=exe.parent().ok_or("Missing game folder")?;
    let child=std::process::Command::new(&exe).current_dir(cwd)
        .env("GNH_LAN_SLOT",if host {"1"} else {"2"}).args(args).spawn()
        .map_err(|e|format!("GNH LAN launch failed: {e}"))?;
    let (local,peer)=addresses(host);
    Ok(format!("ZHR GNH-LAN64 PID {}. Game {local}, GNH {peer}. Open Multiplayer > Network.",child.id()))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_verified_files_are_published() {
        let dir=std::env::temp_dir().join(format!("gnh-asset-test-{}",std::process::id()));
        fs::create_dir(&dir).unwrap();
        let original=dir.join(GAME);
        fs::write(&original,b"original").unwrap();
        let file=Asset{name:"sample.bin",size:3,digest:"ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"};
        assert!(!present(&original,file).unwrap());
        for body in [b"ab".as_slice(), b"abd", b"abcd"] {
            assert!(stage(&original,file,body).is_err());
            assert!(!dir.join(file.name).exists());
        }
        stage(&original,file,b"abc").unwrap();
        assert!(present(&original,file).unwrap());
        fs::write(dir.join(file.name),b"custom").unwrap();
        assert!(stage(&original,file,b"abc").is_err());
        assert!(present(&original,file).is_err());
        assert_eq!(fs::read(dir.join(file.name)).unwrap(),b"custom");
        assert_eq!(fs::read(&original).unwrap(),b"original");
        assert_eq!(fs::read_dir(&dir).unwrap().count(),2);
        fs::remove_dir_all(dir).unwrap();
    }
}
