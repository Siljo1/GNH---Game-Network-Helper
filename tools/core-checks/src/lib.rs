#[cfg(all(test, not(windows)))]
#[path = "../../../src-tauri/src/game_elevation.rs"]
mod game_elevation;
#[path="../../../src-tauri/src/longbow2_patch.rs"]mod longbow2_patch;
#[path="../../../src-tauri/src/ggc2_route.rs"]mod ggc2_route;
#[path="../../../src-tauri/src/config_cleanup.rs"]mod config_cleanup;
#[path="../../../src-tauri/src/minecraft_java.rs"]mod minecraft_java;
#[path="../../../src-tauri/src/minecraft_options.rs"]mod minecraft_options;
#[path="../../../src-tauri/src/minecraft_runtime.rs"]mod minecraft_runtime;
#[path="../../../src-tauri/src/minecraft_host.rs"]mod minecraft_host;
#[path="../../../src-tauri/src/rvgl_launch.rs"]mod rvgl_launch;
#[path="../../../src-tauri/src/games/openclonk_reference.rs"]mod openclonk_reference;
fn portable_exe_dir()->Result<std::path::PathBuf,String>{let p=std::env::temp_dir().join(format!("gnh-mc-ui-process-{}",std::process::id())).join("app");std::fs::create_dir_all(&p).map_err(|e|e.to_string())?;Ok(p)}
#[cfg(all(test,target_os="linux"))]mod runtime_test{use super::*;use std::{fs,os::unix::fs::PermissionsExt,sync::{Arc,Mutex},time::{Instant,Duration}};
 fn until(mut f:impl FnMut()->bool){let end=Instant::now()+Duration::from_secs(8);while Instant::now()<end{if f(){return}std::thread::sleep(Duration::from_millis(40));}panic!("owned Minecraft process timed out")}
 struct Stop;impl Drop for Stop{fn drop(&mut self){let _=minecraft_host::stop();}}
 #[test]fn native_gui_args_and_live_operator_changes_reach_owned_stdin(){let app=portable_exe_dir().unwrap();let root=app.parent().unwrap().join("game");fs::create_dir_all(root.join("runtime/bin")).unwrap();let java=root.join("runtime/bin/java");fs::write(&java,r#"#!/usr/bin/env python3
import os,sys,socket,json
from pathlib import Path
if '-version' in sys.argv:
 print('openjdk version "27.0.1"',file=sys.stderr);sys.exit(0)
assert sys.argv[1:4]==['-Xms512M','-Xmx1024M','-jar'] and len(sys.argv)==5,sys.argv
p=dict(l.split('=',1) for l in Path('server.properties').read_text().splitlines() if '=' in l and not l.startswith('#'))
assert p['online-mode']=='true' and p['server-ip']=='127.0.0.1'
s=socket.socket();s.setsockopt(socket.SOL_SOCKET,socket.SO_REUSEADDR,1);s.bind(('127.0.0.1',25565));s.listen()
Path('arguments.json').write_text(json.dumps(sys.argv));print('Done (0.25s)! For help, type "help"',flush=True)
for line in sys.stdin:
 c=line.strip()
 with open('commands.log','a') as f:f.write(c+'\n')
 if c=='stop':Path('saved').write_text('saved-stop');break
s.close()
"#).unwrap();fs::set_permissions(&java,fs::Permissions::from_mode(0o755)).unwrap();let jar=root.join("server.jar");fs::write(&jar,[]).unwrap();fs::write(root.join("server.properties"),"online-mode=true\nlevel-name=world\n").unwrap();let path=jar.to_str().unwrap();let mut o=minecraft_host::state(path).unwrap().options;o.eula_accepted=true;o.operators=vec!["Siljo".into()];minecraft_host::save(path,o).unwrap();assert!(app.join("minecraft-server-options.json").is_file());let logs=Arc::new(Mutex::new(Vec::new()));let events=logs.clone();let _stop=Stop;let args=vec!["-Xms512M".into(),"-Xmx1024M".into()];minecraft_host::start(path,&args,Arc::new(move|l|events.lock().unwrap().push(l))).unwrap();until(||minecraft_host::state(path).unwrap().ready);until(||fs::read_to_string(root.join("commands.log")).unwrap_or_default().contains("op Siljo"));let pid=minecraft_host::state(path).unwrap().pid;minecraft_host::start(path,&args,Arc::new(|_|{})).unwrap();assert_eq!(minecraft_host::state(path).unwrap().pid,pid);let mut current=minecraft_host::state(path).unwrap().options;current.operators=vec!["AnotherPlayer".into()];minecraft_host::save(path,current.clone()).unwrap();until(||fs::read_to_string(root.join("commands.log")).unwrap().contains("deop Siljo\n"));current.motd="Do not apply while running".into();assert!(minecraft_host::save(path,current).is_err());assert!(minecraft_host::console(path,"op Bad\nstop").is_err());minecraft_host::console(path,"list").unwrap();minecraft_host::stop().unwrap();assert_eq!(fs::read_to_string(root.join("saved")).unwrap(),"saved-stop");assert!(!minecraft_host::state(path).unwrap().running);fs::remove_dir_all(app.parent().unwrap()).unwrap();
 }
}

#[cfg(test)]
#[path="../../../src-tauri/src/ipx_metrics.rs"]
mod ipx_metrics;
#[cfg(test)]
#[path="../../../src-tauri/src/ipx_native.rs"]
mod ipx_native;

#[cfg(test)]
#[allow(dead_code)]
#[path="../../../src-tauri/src/zhr_options.rs"]
mod zhr_options;

#[cfg(all(test, not(windows)))]
#[allow(dead_code)]
#[path="../../../src-tauri/src/turbo_rivals.rs"]
mod turbo_rivals;

#[cfg(test)]
#[path="../../../src-tauri/src/gta_server.rs"]
mod gta_server;

#[test]
fn gta_server_only_adds_missing_files() {
    use std::{fs, path::Path};
    fn count(dir: &Path) -> usize {
        fs::read_dir(dir).unwrap().map(|item| {
            let path = item.unwrap().path();
            if path.is_dir() { count(&path) } else { 1 }
        }).sum()
    }
    let base = std::env::temp_dir().join(format!("gnh-gtac-{}-{}", std::process::id(),
        std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));
    fs::create_dir(&base).unwrap();
    let dir = base.join("Server");
    let exe = dir.join("Server.exe");
    let install = || gta_server::install(exe.to_str().unwrap()).unwrap();
    install();
    assert_eq!(count(&dir), 27);
    assert!(!exe.exists());
    let xml = dir.join("server-gta3.xml");
    let js = dir.join("resources/iv_freeroam/server.js");
    let expected = fs::read(&js).unwrap();
    fs::write(&xml, b"custom").unwrap();
    fs::remove_file(&js).unwrap();
    install();
    install();
    assert_eq!(count(&dir), 27);
    assert_eq!(fs::read(&js).unwrap(), expected);
    assert_eq!(fs::read(&xml).unwrap(), b"custom");
    fs::remove_dir_all(&base).unwrap();
}
