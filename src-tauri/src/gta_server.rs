use std::fs::{self,OpenOptions};
use std::io::{ErrorKind,Write};
use std::path::Path;

static FILES: &[(&str,&[u8])] = &[
    ("resources/gta3_freeroam/client.js",include_bytes!("gta_server_files/resources/gta3_freeroam/client.js")),
    ("resources/gta3_freeroam/meta.xml",include_bytes!("gta_server_files/resources/gta3_freeroam/meta.xml")),
    ("resources/gta3_freeroam/race_routes.json",include_bytes!("gta_server_files/resources/gta3_freeroam/race_routes.json")),
    ("resources/gta3_freeroam/server.js",include_bytes!("gta_server_files/resources/gta3_freeroam/server.js")),
    ("resources/gta3_missions/client.js",include_bytes!("gta_server_files/resources/gta3_missions/client.js")),
    ("resources/gta3_missions/meta.xml",include_bytes!("gta_server_files/resources/gta3_missions/meta.xml")),
    ("resources/gta3_missions/server.js",include_bytes!("gta_server_files/resources/gta3_missions/server.js")),
    ("resources/iv_freeroam/client.js",include_bytes!("gta_server_files/resources/iv_freeroam/client.js")),
    ("resources/iv_freeroam/meta.xml",include_bytes!("gta_server_files/resources/iv_freeroam/meta.xml")),
    ("resources/iv_freeroam/race_routes.json",include_bytes!("gta_server_files/resources/iv_freeroam/race_routes.json")),
    ("resources/iv_freeroam/server.js",include_bytes!("gta_server_files/resources/iv_freeroam/server.js")),
    ("resources/sa_missions/client.js",include_bytes!("gta_server_files/resources/sa_missions/client.js")),
    ("resources/sa_missions/meta.xml",include_bytes!("gta_server_files/resources/sa_missions/meta.xml")),
    ("resources/sa_missions/race_routes.json",include_bytes!("gta_server_files/resources/sa_missions/race_routes.json")),
    ("resources/sa_missions/server.js",include_bytes!("gta_server_files/resources/sa_missions/server.js")),
    ("resources/vc_missions/client.js",include_bytes!("gta_server_files/resources/vc_missions/client.js")),
    ("resources/vc_missions/meta.xml",include_bytes!("gta_server_files/resources/vc_missions/meta.xml")),
    ("resources/vc_missions/race_routes.json",include_bytes!("gta_server_files/resources/vc_missions/race_routes.json")),
    ("resources/vc_missions/server.js",include_bytes!("gta_server_files/resources/vc_missions/server.js")),
    ("server-gta3-missions.xml",include_bytes!("gta_server_files/server-gta3-missions.xml")),
    ("server-gta3.xml",include_bytes!("gta_server_files/server-gta3.xml")),
    ("server-iv-bombdabase2.xml",include_bytes!("gta_server_files/server-iv-bombdabase2.xml")),
    ("server-iv-dealbreaker.xml",include_bytes!("gta_server_files/server-iv-dealbreaker.xml")),
    ("server-iv-hangmansnoose.xml",include_bytes!("gta_server_files/server-iv-hangmansnoose.xml")),
    ("server-iv.xml",include_bytes!("gta_server_files/server-iv.xml")),
    ("server-sa.xml",include_bytes!("gta_server_files/server-sa.xml")),
    ("server-vc.xml",include_bytes!("gta_server_files/server-vc.xml")),
];

fn plain_dir(dir:&Path) -> Result<(),String> {
    let m=fs::symlink_metadata(dir).map_err(|e|format!("{}: {e}",dir.display()))?;
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        if m.file_attributes() & 0x400 != 0 {return Err(format!("Select a regular directory: {}",dir.display()));}
    }
    if !m.is_dir() {return Err(format!("Not a directory: {}",dir.display()));}
    Ok(())
}

pub fn install(server_exe:&str) -> Result<String,String> {
    let exe=Path::new(server_exe);
    if !exe.is_absolute() || !exe.file_name().is_some_and(|s|s.eq_ignore_ascii_case("Server.exe")) {
        return Err("Select GTA Connected Server.exe first.".into());
    }
    let root=exe.parent().ok_or("Missing server directory")?;
    if !exe.is_file() && !root.file_name().is_some_and(|s|s.eq_ignore_ascii_case("Server")) {
        return Err("Choose an existing Server.exe or a folder named Server.".into());
    }
    fs::create_dir_all(root).map_err(|e|format!("{}: {e}",root.display()))?;
    plain_dir(root)?;
    let mut added=0;
    for &(relative,data) in FILES {
        let mut path=root.to_path_buf();
        let mut parts=relative.split('/').peekable();
        while let Some(part)=parts.next() {
            path.push(part);
            if parts.peek().is_some() {
                if let Err(e)=fs::create_dir(&path) {
                    if e.kind()!=ErrorKind::AlreadyExists {return Err(format!("{}: {e}",path.display()));}
                }
                plain_dir(&path)?;
            }
        }
        let mut file=match OpenOptions::new().write(true).create_new(true).open(&path) {
            Ok(f)=>f,
            Err(e) if e.kind()==ErrorKind::AlreadyExists && path.is_file()=>continue,
            Err(e)=>return Err(format!("{}: {e}",path.display())),
        };
        if let Err(e)=file.write_all(data).and_then(|_|file.sync_all()) {
            drop(file);
            let _=fs::remove_file(&path);
            return Err(format!("{}: {e}",path.display()));
        }
        added+=1;
    }
    let hint=if exe.is_file(){""}else{" Server.exe is missing. Install GTA Connected Server before hosting."};
    Ok(format!("Added {added} files. Kept {} existing files in {}.{hint}",FILES.len()-added,root.display()))
}
