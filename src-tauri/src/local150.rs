use std::{fs, path::Path, io::Write};
use sha2::{Digest,Sha256};
const ORIGINAL: &str = "5a5b708e6f98d282442413350fd6d5d00a506f8b834e86843891a73f2d82c287";
const PATCHED: &str = "87887dc08c52120b34544c1f2b98fb59f853a823bdc05116c7ef414f78231175";
const EDITS: &[(usize,u8)] = &[(286, 7), (309, 178), (361, 144), (768, 46), (769, 105), (770, 112), (771, 99), (772, 102), (773, 103), (776, 24), (777, 1), (781, 128), (782, 5), (785, 2), (789, 24), (790, 5), (804, 32), (807, 96), (153177, 144), (153178, 144), (156127, 29), (156128, 18), (156129, 3), (156130, 0)];
const TAIL: &[u8] = &[83, 86, 87, 85, 81, 129, 236, 0, 3, 0, 0, 232, 0, 0, 0, 0, 91, 141, 60, 36, 104, 4, 1, 0, 0, 87, 106, 0, 139, 131, 72, 65, 254, 255, 255, 208, 61, 245, 0, 0, 0, 15, 131, 154, 0, 0, 0, 133, 192, 15, 132, 146, 0, 0, 0, 141, 52, 71, 57, 254, 15, 134, 135, 0, 0, 0, 131, 238, 2, 102, 131, 62, 92, 116, 6, 102, 131, 62, 47, 117, 233, 131, 198, 2, 137, 247, 141, 179, 234, 0, 0, 0, 185, 15, 0, 0, 0, 102, 243, 165, 141, 180, 36, 32, 2, 0, 0, 141, 4, 36, 80, 106, 64, 86, 141, 131, 232, 0, 0, 0, 80, 141, 131, 218, 0, 0, 0, 80, 141, 131, 202, 0, 0, 0, 80, 139, 131, 104, 65, 254, 255, 255, 208, 133, 192, 116, 54, 131, 248, 60, 115, 49, 137, 193, 139, 188, 36, 32, 3, 0, 0, 15, 183, 22, 133, 210, 116, 14, 131, 250, 127, 119, 28, 136, 23, 131, 198, 2, 71, 73, 117, 235, 198, 7, 0, 129, 196, 0, 3, 0, 0, 89, 93, 95, 94, 91, 176, 1, 194, 16, 0, 129, 196, 0, 3, 0, 0, 89, 93, 95, 94, 91, 233, 199, 128, 251, 255, 144, 78, 0, 101, 0, 116, 0, 119, 0, 111, 0, 114, 0, 107, 0, 0, 0, 72, 0, 111, 0, 115, 0, 116, 0, 73, 0, 80, 0, 0, 0, 0, 0, 71, 0, 70, 0, 111, 0, 114, 0, 99, 0, 101, 0, 67, 0, 111, 0, 111, 0, 112, 0, 46, 0, 105, 0, 110, 0, 105];

fn hash(b: &[u8]) -> String { format!("{:x}", Sha256::digest(b)) }
fn root<'a>(exe: &'a Path, name: &str) -> Result<&'a Path,String> {
    if !exe.is_absolute() || !exe.is_file() || !exe.file_name().and_then(|n| n.to_str()).unwrap_or_default().eq_ignore_ascii_case(name) {
        return Err(format!("Select the installed {name}."));
    }
    exe.parent().ok_or_else(|| "Missing game directory".into())
}
fn fresh(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    let mut f = fs::OpenOptions::new().create_new(true).write(true).open(path)?;
    f.write_all(bytes)?;
    f.sync_all()
}
fn replace(path: &Path, bytes: &[u8]) -> Result<(),String> {
    let temp = path.with_extension(format!("{}.gnh-tmp",std::process::id()));
    fresh(&temp,bytes).map_err(|e|e.to_string())?;
    if fs::read(&temp).ok().as_deref()!=Some(bytes) {
        let _=fs::remove_file(temp);
        return Err("Temporary file verification failed".into());
    }
    fs::rename(&temp,path).map_err(|e|{let _=fs::remove_file(temp);e.to_string()})
}
pub fn gforce(path:String, patch:bool)->Result<String,String>{
    let dir=root(Path::new(path.trim()),"Gforce.exe")?;
    let dll=dir.join("coop_dll.dll");
    let mut data=fs::read(&dll).map_err(|e|format!("coop_dll.dll: {e}"))?;
    if hash(&data)==PATCHED {
        if patch {return Ok("G-Force already patched.".into());}
        crate::games::new_game_launch::prepare("gforce",Path::new(path.trim()),false,40000)?;
        return Ok("GForceCoop.ini: HostIP=127.0.0.1:40000".into());
    }
    if hash(&data)!=ORIGINAL {return Err("Unknown coop_dll.dll SHA-256. No changes made.".into());}
    if !patch {return Err("Close G-Force and click Patch before JOIN.".into());}
    let backup=dir.join("coop_dll.dll.gnh-original");
    if !backup.exists(){fresh(&backup,&data).map_err(|e|e.to_string())?;}
    if fs::read(&backup).map_err(|e|e.to_string())?!=data {return Err("Backup mismatch. DLL unchanged.".into());}
    for &(i,v) in EDITS {data[i]=v;}
    data.extend_from_slice(TAIL);
    data.resize(334336,0);
    if hash(&data)!=PATCHED || hash(&fs::read(&dll).map_err(|e|e.to_string())?)!=ORIGINAL {
        return Err("DLL verification failed.".into());
    }
    replace(&dll,&data)?;
    Ok("G-Force patched. Backup: coop_dll.dll.gnh-original".into())
}

pub fn gta(path:String, config:String)->Result<u16,String>{
    use quick_xml::{Reader,events::Event};
    let dir=root(Path::new(path.trim()),"Server.exe")?;
    let name=Path::new(&config);
    if name.file_name()!=Some(name.as_os_str()) || !config.to_ascii_lowercase().ends_with(".xml"){
        return Err("Select an XML file in the server directory.".into());
    }
    let xml=fs::read_to_string(dir.join(name)).map_err(|e|e.to_string())?;
    let mut reader=Reader::from_str(&xml);
    let mut depth=0;
    loop {
        match reader.read_event().map_err(|e|e.to_string())? {
            Event::Start(s) if depth==1 && s.name().as_ref().eq_ignore_ascii_case(b"port")=>{
                let value=match reader.read_event().map_err(|e|e.to_string())? {
                    Event::Text(t)=>t,
                    _=>return Err("Expected numeric XML port.".into())
                };
                let text=std::str::from_utf8(value.as_ref()).map_err(|e|e.to_string())?;
                return text.trim().parse::<u16>().ok().filter(|v|(22000..=22010).contains(v))
                    .ok_or_else(||"Expected GTA Connected port 22000–22010.".into());
            },
            Event::Start(_)=>depth+=1,
            Event::End(_)=>depth-=1,
            Event::Eof=>return Err("No server port in XML.".into()),
            _=>{}
        }
    }
}

// Warm the filesystem cache without rewriting levels or starting a game.
pub fn preload(path:String)->Result<String,String>{
    let bin=root(Path::new(path.trim()),"FarCry.exe")?;
    let levels=bin.parent().ok_or("Missing Far Cry root")?.join("Levels");
    let mut count=0;
    for entry in fs::read_dir(levels).map_err(|e|e.to_string())?.flatten(){
        if !entry.file_type().is_ok_and(|t|t.is_dir()) ||
            !entry.file_name().to_string_lossy().to_ascii_lowercase().starts_with("mp_"){continue;}
        let mut loaded=false;
        for f in fs::read_dir(entry.path()).map_err(|e|e.to_string())?.flatten(){
            if !f.file_type().is_ok_and(|t|t.is_file()) ||
                !f.path().extension().and_then(|n|n.to_str()).is_some_and(|x|x.eq_ignore_ascii_case("pak")){continue;}
            let mut input=fs::File::open(f.path()).map_err(|e|e.to_string())?;
            std::io::copy(&mut input,&mut std::io::sink()).map_err(|e|e.to_string())?;
            loaded=true;
        }
        if loaded {count+=1;}
    }
    Ok(format!("Far Cry: warmed {count} multiplayer map folders (expected 17)."))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn verify_local_profiles(){
        let dir=std::env::temp_dir().join(format!("gnh-150-{}",std::process::id()));
        fs::create_dir(&dir).unwrap();
        let server=dir.join("Server.exe");
        fs::write(&server,[]).unwrap();
        let read=||gta(server.to_string_lossy().into_owned(),"server.xml".into());
        for port in [22000,22002,22010,22011] {
            fs::write(dir.join("server.xml"),format!("<server><!-- <port>22005</port> --><port>{port}</port></server>")).unwrap();
            assert_eq!(read().ok(),if port<=22010{Some(port)}else{None});
        }
        let game=dir.join("GForce.exe");
        fs::write(&game,[]).unwrap();
        fs::write(dir.join("coop_dll.dll"),b"unknown").unwrap();
        assert!(gforce(game.to_string_lossy().into_owned(),true).is_err());
        assert_eq!(fs::read(dir.join("coop_dll.dll")).unwrap(),b"unknown");
        assert!(!dir.join("coop_dll.dll.gnh-original").exists());
        fs::remove_dir_all(dir).unwrap();
    }
}
