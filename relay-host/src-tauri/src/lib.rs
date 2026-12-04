mod caddy;
mod storage;

use rand::{distributions::Alphanumeric, Rng};
use reqwest::blocking::Client;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{
    collections::HashMap,
    fs::{self, File, OpenOptions},
    io::{self, copy},
    net::ToSocketAddrs,
    path::{Path, PathBuf},
    process::{Command, Stdio},
    time::Duration,
};

const APP_VERSION: &str = env!("CARGO_PKG_VERSION");
const PAYLOAD_VERSION: &str = "0.3.7";
const CREATE_NO_WINDOW: u32 = 0x08000000;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default)]
struct RelayConfig {
    relay_key: String,
    relay_name: String,
    hostname: String,
    udp_port: u16,
    port_min: u16,
    port_max: u16,
    manager_token: String,
    upnp: bool,
    relay_ttl: u64,
    mode: String,
    test_http_port: u16,
    test_node_port: u16,
    test_udp_port: u16,
    test_manager_port: u16,
    test_port_min: u16,
    test_port_max: u16,
}
impl Default for RelayConfig {
    fn default() -> Self { Self {
        relay_key: "remote-1".into(), relay_name: "Siljo Relay".into(), hostname: "relay.example.com".into(),
        udp_port: 3011, port_min: 2300, port_max: 2399, manager_token: String::new(), upnp: true,
        relay_ttl: 86400, mode: "test".into(), test_http_port: 18080, test_node_port: 13010,
        test_udp_port: 13011, test_manager_port: 18765, test_port_min: 3300, test_port_max: 3399,
    }}
}
#[derive(Serialize)]
struct InitResponse {
    root: String,
    config: RelayConfig,
    version: &'static str,
    installed: bool,
    data_backup: Option<String>,
}
#[derive(Serialize)] struct ActionResponse { ok:bool, lines:Vec<String> }
#[derive(Clone, Copy)] struct Ports { http:u16, https:Option<u16>, node:u16, udp:u16, manager:u16, min:u16, max:u16, test:bool }
#[derive(Serialize, Deserialize, Default)] struct ProcessState { pids: HashMap<String,u32> }
#[derive(Serialize, Deserialize, Default, Clone)] struct NetworkState { public_ip:String, public_ip_public:bool, upnp_ok:bool }
#[derive(Serialize)] struct HostStatus {
    online:bool, running:bool, node_ok:bool, manager_ok:bool, caddy_ok:bool, active_rooms:u64,
    upnp_enabled:bool, upnp_ok:bool, public_ip:String, public_ip_public:bool, mode:String
}

fn app_root() -> Result<PathBuf, String> {
    storage::data_root()
}

fn payload(root: &Path, relative: &str) -> PathBuf {
    let directory = root.join("payload");
    let directory = if storage::installed() { directory.join(PAYLOAD_VERSION) } else { directory };
    if relative.is_empty() { directory } else { p(&directory, relative) }
}

fn install_payload(root: &Path) -> Result<(), String> {
    if !storage::installed() || payload(root, "").is_dir() {
        return Ok(());
    }
    let source = storage::exe_dir()?.join("payload");
    let stage = p(root, "payload/staging");
    if stage.exists() {
        fs::remove_dir_all(&stage).map_err(|error| error.to_string())?;
    }
    copy_tree(&source, &stage).map_err(|error| format!("Copy Relay Host payload: {error}"))?;
    fs::rename(&stage, payload(root, "")).map_err(|error| format!("Install Relay Host payload: {error}"))
}

fn write_json(path: &Path, value: &impl Serialize) -> Result<(), String> {
    let stage = path.with_extension("new");
    let bytes = serde_json::to_vec_pretty(value).map_err(|error| error.to_string())?;
    fs::write(&stage, bytes).and_then(|()| fs::rename(stage, path))
        .map_err(|error| format!("Write {}: {error}", path.display()))
}

fn p(root:&Path, rel:&str)->PathBuf { root.join(rel.replace('/', &std::path::MAIN_SEPARATOR.to_string())) }
fn ensure_layout(root:&Path)->Result<(),String>{
    for d in ["config","logs","runtime","state","generated"] { fs::create_dir_all(p(root,d)).map_err(|e|format!("Create {d}: {e}"))?; }
    Ok(())
}
fn config_path(root:&Path)->PathBuf{p(root,"config/relay-host.json")}
fn state_path(root:&Path)->PathBuf{p(root,"state/processes.json")}
fn network_state_path(root:&Path)->PathBuf{p(root,"state/network.json")}
fn generate_token_inner()->String{ rand::thread_rng().sample_iter(&Alphanumeric).take(48).map(char::from).collect() }
fn load_cfg(root:&Path)->Result<RelayConfig,String>{
    ensure_layout(root)?; let path=config_path(root);
    if !path.exists(){ let mut c=RelayConfig::default(); c.manager_token=generate_token_inner(); save_cfg(root,&c)?; return Ok(c); }
    let raw=fs::read_to_string(&path).map_err(|e|format!("Read config: {e}"))?;
    let mut c:RelayConfig=serde_json::from_str(&raw).map_err(|e|format!("Parse config: {e}"))?;
    if c.manager_token.trim().is_empty(){c.manager_token=generate_token_inner();save_cfg(root,&c)?;} Ok(c)
}
fn save_cfg(root:&Path,c:&RelayConfig)->Result<(),String>{
    ensure_layout(root)?;
    write_json(&config_path(root), c)
}
fn ports(c:&RelayConfig)->Ports{
    if c.mode.eq_ignore_ascii_case("test") { Ports{http:c.test_http_port,https:None,node:c.test_node_port,udp:c.test_udp_port,manager:c.test_manager_port,min:c.test_port_min,max:c.test_port_max,test:true} }
    else { Ports{http:80,https:Some(443),node:3010,udp:c.udp_port,manager:8765,min:c.port_min,max:c.port_max,test:false} }
}
#[cfg(windows)] fn hide(c:&mut Command){ use std::os::windows::process::CommandExt; c.creation_flags(CREATE_NO_WINDOW); }
#[cfg(not(windows))] fn hide(_c:&mut Command){}
fn run_cmd(cmd:&mut Command)->Result<String,String>{ let program=cmd.get_program().to_string_lossy().to_string(); hide(cmd); let o=cmd.output().map_err(|e|format!("Cannot start {program}: {e}"))?; let mut t=String::from_utf8_lossy(&o.stdout).to_string(); t.push_str(&String::from_utf8_lossy(&o.stderr)); if o.status.success(){Ok(t)}else{Err(format!("{program} exited with {}: {}",o.status,t.trim()))} }
fn client()->Result<Client,String>{Client::builder().user_agent(concat!("GnhRelayHost/", env!("CARGO_PKG_VERSION"))).timeout(Duration::from_secs(40)).build().map_err(|e|e.to_string())}
fn download(url:&str,out:&Path)->Result<(),String>{
    if let Some(d)=out.parent(){fs::create_dir_all(d).map_err(|e|e.to_string())?;} let mut r=client()?.get(url).send().map_err(|e|format!("Download {url}: {e}"))?;
    if !r.status().is_success(){return Err(format!("Download {url}: HTTP {}",r.status()));} let mut f=File::create(out).map_err(|e|e.to_string())?; copy(&mut r,&mut f).map_err(|e|e.to_string())?; Ok(())
}
fn unzip(src:&Path,dst:&Path)->Result<(),String>{
    fs::create_dir_all(dst).map_err(|e|e.to_string())?; let f=File::open(src).map_err(|e|e.to_string())?; let mut z=zip::ZipArchive::new(f).map_err(|e|e.to_string())?;
    for i in 0..z.len(){let mut e=z.by_index(i).map_err(|e|e.to_string())?; let Some(name)=e.enclosed_name() else{continue}; let out=dst.join(name); if e.is_dir(){fs::create_dir_all(&out).map_err(|e|e.to_string())?;}else{if let Some(d)=out.parent(){fs::create_dir_all(d).map_err(|e|e.to_string())?;}let mut f=File::create(&out).map_err(|e|e.to_string())?;io::copy(&mut e,&mut f).map_err(|e|e.to_string())?;}}
    Ok(())
}
fn ensure_python(root:&Path,lines:&mut Vec<String>)->Result<PathBuf,String>{
    let dir=p(root,"runtime/python"); let exe=dir.join("python.exe"); if exe.exists(){lines.push(format!("Python: {}",exe.display()));return Ok(exe)}
    let v="3.13.15"; let zip=p(root,&format!("runtime/python-{v}.zip")); download(&format!("https://www.python.org/ftp/python/{v}/python-{v}-embeddable-amd64.zip"),&zip)?;
    if dir.exists(){fs::remove_dir_all(&dir).map_err(|e|e.to_string())?;} unzip(&zip,&dir)?; let _=fs::remove_file(&zip);
    for ent in fs::read_dir(&dir).map_err(|e|e.to_string())?{let q=ent.map_err(|e|e.to_string())?.path();if q.extension().and_then(|x|x.to_str())==Some("_pth"){let mut raw=fs::read_to_string(&q).unwrap_or_default();if !raw.contains("..\\..\\payload\\relay"){raw.push_str("\n..\\..\\payload\\relay\n");fs::write(&q,raw).map_err(|e|e.to_string())?;}break;}}
    if !exe.exists(){return Err("Portable Python archive did not contain python.exe".into())} lines.push(format!("Python downloaded: {}",exe.display())); Ok(exe)
}
fn ensure_node(root:&Path,lines:&mut Vec<String>)->Result<(PathBuf,PathBuf),String>{
    let dir=p(root,"runtime/node"); let node=dir.join("node.exe");let npm=dir.join("npm.cmd");if node.exists()&&npm.exists(){lines.push(format!("Node: {}",node.display()));return Ok((node,npm))}
    let idx:Value=client()?.get("https://nodejs.org/dist/index.json").send().and_then(|r|r.error_for_status()).map_err(|e|e.to_string())?.json().map_err(|e|e.to_string())?;
    let mut v="v24.21.0".to_string(); if let Some(a)=idx.as_array(){for x in a{if x.get("lts").map(|v|!v.is_null()&&v.as_bool()!=Some(false)).unwrap_or(false)&&x.get("files").and_then(|v|v.as_array()).map(|a|a.iter().any(|x|x.as_str()==Some("win-x64-zip"))).unwrap_or(false){if let Some(s)=x.get("version").and_then(|v|v.as_str()){v=s.into();break}}}}
    let z=p(root,&format!("runtime/node-{v}.zip"));let tmp=p(root,"runtime/node-extract"); if tmp.exists(){let _=fs::remove_dir_all(&tmp);}download(&format!("https://nodejs.org/dist/{v}/node-{v}-win-x64.zip"),&z)?;unzip(&z,&tmp)?;
    if dir.exists(){let _=fs::remove_dir_all(&dir);}fs::create_dir_all(&dir).map_err(|e|e.to_string())?;let first=fs::read_dir(&tmp).map_err(|e|e.to_string())?.filter_map(Result::ok).find(|e|e.path().is_dir()).ok_or("Node ZIP layout unexpected")?; copy_tree(&first.path(),&dir)?;let _=fs::remove_dir_all(&tmp);let _=fs::remove_file(&z);
    if !node.exists()||!npm.exists(){return Err("Portable Node archive did not contain node.exe/npm.cmd".into())}lines.push(format!("Node downloaded: {}",node.display()));Ok((node,npm))
}
fn copy_tree(src:&Path,dst:&Path)->Result<(),String>{fs::create_dir_all(dst).map_err(|e|e.to_string())?;for ent in fs::read_dir(src).map_err(|e|e.to_string())?{let ent=ent.map_err(|e|e.to_string())?;let from=ent.path();let to=dst.join(ent.file_name());if from.is_dir(){copy_tree(&from,&to)?}else{fs::copy(&from,&to).map_err(|e|e.to_string())?;}}Ok(())}
fn ensure_npm(root: &Path, node: &Path, lines: &mut Vec<String>) -> Result<(), String> {
    let directory = payload(root, "pcem-relay");
    if directory.join("node_modules/ws").exists() {
        lines.push("PCem Node dependencies: OK".into());
        return Ok(());
    }
    let npm_cli = p(root, "runtime/node/node_modules/npm/bin/npm-cli.js");
    if !npm_cli.exists() {
        return Err(format!("Portable npm CLI is missing: {}", npm_cli.display()));
    }
    let mut command = Command::new(node);
    command
        .arg(npm_cli)
        .current_dir(directory)
        .args(["ci", "--omit=dev", "--ignore-scripts", "--cache"])
        .arg(p(root, "runtime/npm-cache"));
    run_cmd(&mut command).map_err(|error| format!("npm ci failed: {error}"))?;
    lines.push("PCem Node dependencies installed.".into());
    Ok(())
}

fn firewall(c:&RelayConfig,lines:&mut Vec<String>)->Result<(),String>{
    if !storage::is_admin(){return Err("Administrator privileges are required to configure Windows Firewall.".into())}
    let q=ports(c);
    let mut rules=vec![
        (format!("Siljo Relay {} Caddy",c.relay_key),"TCP".to_string(),q.http.to_string()),
        (format!("Siljo Relay {} UDP",c.relay_key),"UDP".to_string(),q.udp.to_string()),
        (format!("Siljo Relay {} Games TCP",c.relay_key),"TCP".to_string(),format!("{}-{}",q.min,q.max)),
        (format!("Siljo Relay {} Games UDP",c.relay_key),"UDP".to_string(),format!("{}-{}",q.min,q.max))
    ];
    if let Some(https)=q.https{rules.push((format!("Siljo Relay {} HTTPS",c.relay_key),"TCP".to_string(),https.to_string()));}
    for (name,proto,port) in rules{
        let rule_name=format!("name={name}");
        let protocol=format!("protocol={proto}");
        let localport=format!("localport={port}");
        let mut del=Command::new("netsh.exe");
        del.arg("advfirewall").arg("firewall").arg("delete").arg("rule").arg(&rule_name)
            .stdout(Stdio::null()).stderr(Stdio::null());
        hide(&mut del);
        let _=del.status();
        let mut x=Command::new("netsh.exe");
        x.arg("advfirewall").arg("firewall").arg("add").arg("rule").arg(&rule_name).arg("dir=in").arg("action=allow").arg(&protocol).arg(&localport);
        run_cmd(&mut x).map_err(|e|format!("Firewall {name}: {e}"))?;
    }
    lines.push("Windows Firewall rules prepared.".into()); Ok(())
}
fn upnp(root:&Path,c:&RelayConfig,action:&str,lines:&mut Vec<String>)->Result<(),String>{
    if !c.upnp{return Ok(())}
    let py=p(root,"runtime/python/python.exe");let script=payload(root,"relay/upnp_igd.py");let q=ports(c);
    let mut maps=vec![(q.http,"TCP") ,(q.udp,"UDP")];if let Some(x)=q.https{maps.push((x,"TCP"));}
    let mut net=load_network_state(root); let mut all_ok=true;
    for (port,proto) in maps{
        let mut x=Command::new(&py);
        x.arg(&script).arg(action).arg("--port").arg(port.to_string()).arg("--protocol").arg(proto).arg("--description").arg("Siljo Relay Host");
        match run_cmd(&mut x){
            Ok(t)=>{
                lines.push(format!("UPnP {action} {port}/{proto}: {}",t.trim()));
                if action=="map"{
                    if let Ok(v)=serde_json::from_str::<Value>(t.trim()){
                        if let Some(ip)=v.get("external_ip").and_then(|x|x.as_str()){if !ip.is_empty(){net.public_ip=ip.to_string();}}
                        if let Some(b)=v.get("external_ip_public").and_then(|x|x.as_bool()){net.public_ip_public=b;}
                    }
                }
            },
            Err(e)=>{all_ok=false;lines.push(format!("UPnP {action} {port}/{proto}: {e}"));},
        }
    }
    if action=="map"{net.upnp_ok=all_ok;let _=save_network_state(root,&net);}
    Ok(())
}
fn render_caddy(root:&Path,c:&RelayConfig)->Result<PathBuf,String>{let q=ports(c);let tpl=if q.test{payload(root,"caddy/Caddyfile.test.template")}else{payload(root,"caddy/Caddyfile.template")};if !tpl.exists(){return Err(format!("Caddy template is missing: {}",tpl.display()))}let mut s=fs::read_to_string(&tpl).map_err(|e|format!("Read Caddy template {}: {e}",tpl.display()))?;if q.test{s=s.replace("__TEST_HTTP_PORT__",&q.http.to_string())}else{if c.hostname.trim().is_empty()||c.hostname=="relay.example.com"{return Err("Set the public hostname before starting Production mode.".into())}s=s.replace("__RELAY_HOSTNAME__",c.hostname.trim());}s=s.replace("__NODE_PORT__",&q.node.to_string()).replace("__MANAGER_PORT__",&q.manager.to_string());let path=p(root,"state/Caddyfile");fs::write(&path,s).map_err(|e|format!("Write generated Caddyfile {}: {e}",path.display()))?;Ok(path)}
fn php_string(value: &str) -> String {
    value.replace('\\', "\\\\").replace('\'', "\\'")
}

fn write_snippet(root: &Path, c: &RelayConfig) -> Result<(), String> {
    let q = ports(c);
    let suffix = if q.test { "-test" } else { "" };
    let enabled = !q.test;
    let host = if c.hostname == "relay.example.com" && q.test { "<TEST-PC-IP-OR-HOST>" } else { &c.hostname };
    let base = if q.test { format!("http://{host}:{}", q.http) } else { format!("https://{host}") };
    let websocket = if q.test { format!("ws://{host}:{}/pcem", q.http) } else { format!("wss://{host}/pcem") };
    let text = format!(
        "// Generated by GNH Relay Host\n'{}{suffix}' => [\n    'enabled' => {enabled},\n    'name' => '{}',\n    'host' => '{host}',\n    'ws_url' => '{websocket}',\n    'udp_port' => {},\n    'port_min' => {},\n    'port_max' => {},\n    'manager_url' => '{base}/relay-admin',\n    'manager_token' => '{}',\n    'health_url' => '{base}/relay-health',\n    'activity_url' => '{base}/relay-activity',\n],\n",
        c.relay_key, php_string(&c.relay_name), q.udp, q.min, q.max, php_string(&c.manager_token)
    );
    fs::write(p(root, "generated/relay-node-config.php.txt"), text).map_err(|error| error.to_string())
}

fn load_state(root:&Path)->ProcessState{fs::read_to_string(state_path(root)).ok().and_then(|s|serde_json::from_str(&s).ok()).unwrap_or_default()}
fn save_state(root:&Path,s:&ProcessState)->Result<(),String>{write_json(&state_path(root), s)}
fn load_network_state(root:&Path)->NetworkState{fs::read_to_string(network_state_path(root)).ok().and_then(|s|serde_json::from_str(&s).ok()).unwrap_or_default()}
fn save_network_state(root:&Path,s:&NetworkState)->Result<(),String>{write_json(&network_state_path(root), s)}
fn quick_client()->Result<Client,String>{Client::builder().no_proxy().user_agent("GnhRelayHost-status").timeout(Duration::from_millis(700)).build().map_err(|e|e.to_string())}
fn node_status(port: u16) -> (bool, u64) {
    let Some(value) = quick_client().ok()
        .and_then(|client| client.get(format!("http://127.0.0.1:{port}/health")).send().ok())
        .and_then(|response| response.error_for_status().ok())
        .and_then(|response| response.json::<Value>().ok())
    else { return (false, 0) };
    let valid = value["service"].as_str() == Some("siljo-pcem-relay")
        && value["ok"].as_bool() == Some(true) && value["udpDataPlane"].as_bool() == Some(true);
    (valid, value["rooms"].as_object().map_or(0, |rooms| rooms.len() as u64))
}

fn quick_manager_status(port: u16, token: &str) -> (bool, u64) {
    let Ok(client) = quick_client() else { return (false, 0) };
    let Ok(response) = client.get(format!("http://127.0.0.1:{port}/health")).bearer_auth(token).send() else {
        return (false, 0);
    };
    if !response.status().is_success() {
        return (false, 0);
    }
    match response.json::<Value>() {
        Ok(value) => (value["ok"].as_bool() == Some(true), value["relay_count"].as_u64().unwrap_or(0)),
        Err(_) => (false, 0),
    }
}

fn owned_pid(root: &Path, state: &ProcessState, name: &str) -> Option<u32> {
    let path = match name {
        "node" => p(root, "runtime/node/node.exe"),
        "manager" => p(root, "runtime/python/python.exe"),
        "caddy" => caddy::executable(root),
        _ => return None,
    };
    state.pids.get(name).copied().filter(|&pid| storage::matches_process(pid, &path))
}

fn running(root: &Path, state: &ProcessState) -> bool {
    ["node", "manager", "caddy"].iter().any(|name| owned_pid(root, state, name).is_some())
}

fn logfile(root:&Path,name:&str)->Result<(File,File),String>{let f=OpenOptions::new().create(true).append(true).open(p(root,&format!("logs/{name}.log"))).map_err(|e|e.to_string())?;let e=f.try_clone().map_err(|e|e.to_string())?;Ok((f,e))}
fn spawn_hidden(mut c:Command,out:File,err:File)->Result<u32,String>{hide(&mut c);c.stdout(Stdio::from(out)).stderr(Stdio::from(err));c.spawn().map(|p|p.id()).map_err(|e|e.to_string())}
fn kill_pid(pid:u32){
    let mut c=Command::new("taskkill.exe");
    c.arg("/PID").arg(pid.to_string()).arg("/T").arg("/F")
        .stdout(Stdio::null()).stderr(Stdio::null());
    hide(&mut c);
    let _=c.status();
}
fn stop_manager_relays(port:u16,token:&str,lines:&mut Vec<String>){
    let Ok(c)=Client::builder().no_proxy().timeout(Duration::from_secs(7)).build() else{return};
    let url=format!("http://127.0.0.1:{port}/health");
    let Ok(resp)=c.get(&url).bearer_auth(token).send() else{return};
    let Ok(v)=resp.json::<Value>() else{return};
    let Some(obj)=v.get("relays").and_then(|x|x.as_object()) else{return};
    let keys:Vec<String>=obj.keys().cloned().collect();
    for k in keys{
        if let Ok(pn)=k.parse::<u16>(){
            let body=serde_json::json!({"port":pn});
            let stop=format!("http://127.0.0.1:{port}/stop");
            if c.post(stop).bearer_auth(token).json(&body).send().map(|r|r.status().is_success()).unwrap_or(false){
                lines.push(format!("Stopped active game relay port {pn} before manager shutdown."));
            }
        }
    }
}

fn normalize_config(config: &mut RelayConfig) -> Result<(), String> {
    config.relay_key = config.relay_key.trim().to_ascii_lowercase();
    config.hostname = config.hostname.trim().to_ascii_lowercase();
    config.manager_token = config.manager_token.trim().to_owned();
    if config.relay_key.is_empty() || config.relay_key.len() > 32
        || !config.relay_key.bytes().all(|value| value.is_ascii_alphanumeric() || matches!(value, b'-' | b'_'))
    {
        return Err("Use a relay key of up to 32 letters, digits, hyphens or underscores.".into());
    }
    if config.hostname.len() > 253 || !config.hostname.split('.').all(|label| {
        !label.is_empty() && label.len() <= 63 && !label.starts_with('-') && !label.ends_with('-')
            && label.bytes().all(|value| value.is_ascii_alphanumeric() || value == b'-')
    }) {
        return Err("Enter a hostname without a scheme, port or path.".into());
    }
    if !matches!(config.mode.as_str(), "test" | "production") {
        return Err("Select Test or Production mode.".into());
    }
    if config.manager_token.is_empty() || !config.manager_token.bytes().all(|value| value.is_ascii_graphic()) {
        return Err("Enter or generate a manager token without spaces.".into());
    }
    let q = ports(config);
    let tcp_ports = [Some(q.http), q.https, Some(q.node), Some(q.manager)];
    let tcp_in_range = tcp_ports.iter().flatten().any(|port| *port >= q.min && *port <= q.max);
    let duplicate_tcp_ports = tcp_ports.iter().enumerate().any(|(index, port)| {
        port.is_some() && tcp_ports[index + 1..].contains(port)
    });
    if q.min == 0 || q.min > q.max || q.udp == 0 || tcp_ports.contains(&Some(0))
        || tcp_in_range || duplicate_tcp_ports || (q.min..=q.max).contains(&q.udp)
    {
        return Err("Choose valid, non-overlapping relay and game ports.".into());
    }
    Ok(())
}

fn locked<T>(action: impl FnOnce(&Path) -> Result<T, String>) -> Result<T, String> {
    let root = app_root()?;
    ensure_layout(&root)?;
    let _guard = storage::action_lock(&root)?;
    action(&root)
}

async fn worker<T: Send + 'static>(
    action: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(action).await.map_err(|error| error.to_string())?
}

#[tauri::command]
async fn initialize() -> Result<InitResponse, String> {
    worker(|| {
        let backup = storage::prepare_data_root(|root| running(root, &load_state(root)))?;
        locked(|root| {
            Ok(InitResponse {
                root: root.display().to_string(),
                config: load_cfg(root)?,
                version: APP_VERSION,
                installed: storage::installed(),
                data_backup: backup.map(|path| path.display().to_string()),
            })
        })
    }).await
}

#[tauri::command]
async fn save_config(mut config: RelayConfig) -> Result<RelayConfig, String> {
    worker(move || locked(|root| {
        normalize_config(&mut config)?;
        let previous = load_cfg(root)?;
        if previous != config {
            if running(root, &load_state(root)) {
                return Err("Stop the relay before changing its settings.".into());
            }
            save_cfg(root, &config)?;
        }
        Ok(config)
    })).await
}

#[tauri::command]
fn generate_token() -> String { generate_token_inner() }

#[tauri::command]
fn open_root() -> Result<(), String> {
    let root = app_root()?;
    Command::new("explorer.exe").arg(root).spawn().map_err(|error| error.to_string())?;
    Ok(())
}

fn status(root: &Path, c: &RelayConfig, state: &ProcessState) -> HostStatus {
    let q = ports(c);
    let net = load_network_state(root);
    let (node_ok, node_rooms) = if owned_pid(root, state, "node").is_some() { node_status(q.node) } else { (false, 0) };
    let (manager_ok, managed_rooms) = if owned_pid(root, state, "manager").is_some() {
        quick_manager_status(q.manager, &c.manager_token)
    } else {
        (false, 0)
    };
    let caddy_ok = owned_pid(root, state, "caddy").is_some() && caddy_listening(q.http);
    HostStatus {
        online: node_ok && manager_ok && caddy_ok,
        running: running(root, state),
        node_ok, manager_ok, caddy_ok, active_rooms: node_rooms + managed_rooms,
        upnp_enabled: c.upnp, upnp_ok: net.upnp_ok, public_ip: net.public_ip,
        public_ip_public: net.public_ip_public, mode: c.mode.clone(),
    }
}

fn caddy_listening(port: u16) -> bool {
    let address = std::net::SocketAddr::from(([127, 0, 0, 1], port));
    std::net::TcpStream::connect_timeout(&address, Duration::from_millis(200)).is_ok()
}

#[tauri::command]
async fn get_status() -> Result<HostStatus, String> {
    worker(|| {
        let root = app_root()?;
        let config = load_cfg(&root)?;
        Ok(status(&root, &config, &load_state(&root)))
    }).await
}

#[tauri::command]
async fn check_caddy() -> Result<caddy::Status, String> {
    worker(|| Ok(caddy::check(&app_root()?))).await
}

#[tauri::command]
async fn download_caddy() -> Result<ActionResponse, String> {
    worker(|| locked(|root| {
        if running(root, &load_state(root)) {
            return Err("Stop the relay before updating Caddy.".into());
        }
        Ok(ActionResponse { ok: true, lines: vec![caddy::download(root)?] })
    })).await
}

fn require_caddy(root: &Path) -> Result<PathBuf, String> {
    let executable = caddy::executable(root);
    if !executable.is_file() {
        return Err("Caddy is missing. Use Download Caddy before preparing or starting the relay.".into());
    }
    Ok(executable)
}

fn prepare(root: &Path) -> Result<ActionResponse, String> {
    if !storage::is_admin() {
        return Err("Open Relay Host as administrator to prepare Windows Firewall.".into());
    }
    if running(root, &load_state(root)) {
        return Err("Stop the relay before preparing its runtime.".into());
    }
    require_caddy(root)?;
    let mut config = load_cfg(root)?;
    normalize_config(&mut config)?;
    let mut lines = vec![format!("Data folder: {}", root.display())];
    install_payload(root)?;
    ensure_python(root, &mut lines).map_err(|error| format!("Prepare Python runtime: {error}"))?;
    let (node, _) = ensure_node(root, &mut lines).map_err(|error| format!("Prepare Node runtime: {error}"))?;
    ensure_npm(root, &node, &mut lines).map_err(|error| format!("Prepare Node dependencies: {error}"))?;
    render_caddy(root, &config)?;
    write_snippet(root, &config)?;
    firewall(&config, &mut lines)?;
    upnp(root, &config, "map", &mut lines)?;
    lines.push("Preparation complete. You can start Relay Host.".into());
    Ok(ActionResponse { ok: true, lines })
}

#[tauri::command]
async fn prepare_host() -> Result<ActionResponse, String> {
    worker(|| locked(prepare)).await
}

fn publish_status_address(port: u16) -> Result<(), String> {
    if storage::installed() {
        write_json(&storage::exe_dir()?.join("status.json"), &serde_json::json!({ "manager_port": port }))?;
    }
    Ok(())
}

fn clear_status_address() {
    if storage::installed() {
        if let Ok(dir) = storage::exe_dir() {
            let _ = fs::remove_file(dir.join("status.json"));
        }
    }
}

fn start(root: &Path) -> Result<ActionResponse, String> {
    let mut c = load_cfg(root)?;
    normalize_config(&mut c)?;
    let q = ports(&c);
    let mut state = load_state(root);
    if running(root, &state) {
        return Err("Relay processes are already running. Stop them before starting again.".into());
    }
    state.pids.clear();

    let caddy = require_caddy(root)?;
    let py = p(root, "runtime/python/python.exe");
    let node = p(root, "runtime/node/node.exe");
    let script = payload(root, "pcem-relay/pcem-relay-server.js");
    let manager = payload(root, "relay/relay_manager.py");
    for (name, path) in [("Python", &py), ("Node", &node), ("Node relay", &script),
        ("relay manager", &manager)] {
        if !path.is_file() {
            return Err(format!("{name} is missing. Run Prepare Relay Host first."));
        }
    }
    if !payload(root, "pcem-relay/node_modules/ws/package.json").is_file() {
        return Err("Node dependencies are missing. Run Prepare Relay Host first.".into());
    }
    let config_file = render_caddy(root, &c)?;
    write_snippet(root, &c)?;
    let mut lines = Vec::new();
    upnp(root, &c, "map", &mut lines)?;

    let mut node_command = Command::new(node);
    node_command.arg(script).current_dir(payload(root, "pcem-relay"))
        .env("PCEM_RELAY_HOST", "127.0.0.1").env("PCEM_RELAY_PORT", q.node.to_string())
        .env("GNH_RELAY_HOST_MODE", &c.mode)
        .env("PCEM_UDP_HOST", "0.0.0.0").env("PCEM_UDP_PORT", q.udp.to_string())
        .env("SILJO_RELAY_KEY", if q.test { format!("{}-test", c.relay_key) } else { c.relay_key.clone() })
        .env("SILJO_RELAY_NAME", &c.relay_name)
        .env("GAME_NETWORK_ACTIVITY_FILE", p(root, "state/activity_game_network_rooms.json"));

    let mut manager_command = Command::new(py);
    manager_command.arg(manager).args(["--host", "127.0.0.1", "--port"])
        .arg(q.manager.to_string()).arg("--relay-ttl").arg(c.relay_ttl.to_string())
        .arg("--log").arg(p(root, "logs/relay-manager-internal.log"))
        .env("SILJO_RELAY_MANAGER_TOKEN", &c.manager_token)
        .env("SILJO_IPX_RELAY_BACKEND", "dosbox")
        .env("SILJO_DOSBOX_EXE", payload(root, "dosbox/DOSBox.exe"))
        .env("SILJO_DOSBOX_CONF", payload(root, "dosbox/IPXServer.conf"))
        .env("SILJO_UPNP", if c.upnp { "1" } else { "0" })
        .env("GNH_RELAY_HOST_MODE", &c.mode)
        .env("GNH_RELAY_HOST_NODE_PORT", q.node.to_string())
        .env("GNH_RELAY_HOST_CADDY_PORT", q.http.to_string())
        .env("GNH_RELAY_HOST_GAME_MIN", q.min.to_string())
        .env("GNH_RELAY_HOST_GAME_MAX", q.max.to_string());

    let mut caddy_command = Command::new(caddy);
    caddy_command.args(["run", "--config"]).arg(config_file).args(["--adapter", "caddyfile"])
        .current_dir(root)
        .env("XDG_DATA_HOME", p(root, "state/caddy-data"))
        .env("XDG_CONFIG_HOME", p(root, "state/caddy-config"));

    let outcome = (|| {
        for (name, command) in [("node", node_command), ("manager", manager_command), ("caddy", caddy_command)] {
            let (out, err) = logfile(root, name)?;
            let pid = spawn_hidden(command, out, err)
                .map_err(|error| format!("Start {name}: {error}"))?;
            state.pids.insert(name.into(), pid);
            save_state(root, &state)?;
            lines.push(format!("Started {name} (PID {pid})."));
        }
        let deadline = std::time::Instant::now() + Duration::from_secs(8);
        while std::time::Instant::now() < deadline {
            if status(root, &c, &state).online {
                if let Err(error) = publish_status_address(q.manager) {
                    lines.push(format!("Could not publish local status for GNH: {error}"));
                }
                lines.push("Relay running.".into());
                return Ok(());
            }
            std::thread::sleep(Duration::from_millis(300));
        }
        Err("Relay services failed to become ready. Open the logs folder and check node.log, manager.log and caddy.log.".into())
    })();
    if let Err(error) = outcome {
        let _ = stop_services(root, &c, &state, &mut lines);
        return Err(error);
    }
    Ok(ActionResponse { ok: true, lines })
}

#[tauri::command]
async fn start_relay() -> Result<ActionResponse, String> {
    worker(|| locked(start)).await
}

fn stop_services(root: &Path, c: &RelayConfig, state: &ProcessState, lines: &mut Vec<String>) -> Result<(), String> {
    let q = ports(c);
    if owned_pid(root, state, "manager").is_some() {
        stop_manager_relays(q.manager, &c.manager_token, lines);
    }
    for name in ["caddy", "manager", "node"] {
        if let Some(pid) = owned_pid(root, state, name) {
            kill_pid(pid);
            if owned_pid(root, state, name).is_some() {
                return Err(format!("Could not stop {name} (PID {pid}). Open Relay Host as administrator and try again."));
            }
            lines.push(format!("Stopped {name} (PID {pid})."));
        }
    }
    clear_status_address();
    save_state(root, &ProcessState::default())?;
    if payload(root, "relay/upnp_igd.py").is_file() && p(root, "runtime/python/python.exe").is_file() {
        upnp(root, c, "unmap", lines)?;
    }
    Ok(())
}

fn stop(root: &Path) -> Result<ActionResponse, String> {
    let config = load_cfg(root)?;
    let state = load_state(root);
    let mut lines = Vec::new();
    stop_services(root, &config, &state, &mut lines)?;
    lines.push("Relay stopped.".into());
    Ok(ActionResponse { ok: true, lines })
}

#[tauri::command]
async fn stop_relay() -> Result<ActionResponse, String> {
    worker(|| locked(stop)).await
}

pub fn stop_installed_from_installer() -> bool {
    if !storage::installed() {
        return false;
    }
    if storage::data_location().is_ok_and(|root| !root.exists()) {
        return true;
    }
    locked(|root| {
        let state = load_state(root);
        if running(root, &state) {
            stop(root)?;
        }
        Ok(())
    }).is_ok()
}

#[tauri::command]
async fn diagnostics() -> Result<ActionResponse, String> {
    worker(|| {
        let root = app_root()?;
        let c = load_cfg(&root)?;
        let q = ports(&c);
        let state = load_state(&root);
        let info = status(&root, &c, &state);
        let mut lines = vec![
            format!("Data folder: {}", root.display()),
            format!("Mode: {}", c.mode),
            format!("Ports: HTTP {} · Node {} · UDP {} · manager {} · games {}–{}", q.http, q.node, q.udp, q.manager, q.min, q.max),
            format!("Node relay: {} · manager: {} · Caddy: {}", info.node_ok, info.manager_ok, info.caddy_ok),
        ];
        for (name, path) in [("Python", p(&root, "runtime/python/python.exe")), ("Node", p(&root, "runtime/node/node.exe")),
            ("Caddy", caddy::executable(&root)),
            ("DOSBox IPX executable", payload(&root, "dosbox/DOSBox.exe")),
            ("DOSBox IPX config", payload(&root, "dosbox/IPXServer.conf"))] {
            lines.push(format!("{name}: {}", if path.is_file() { "ready" } else { "missing" }));
        }
        if c.upnp && p(&root, "runtime/python/python.exe").is_file() && payload(&root, "relay/upnp_igd.py").is_file() {
            let result = run_cmd(Command::new(p(&root, "runtime/python/python.exe"))
                .arg(payload(&root, "relay/upnp_igd.py")).arg("info"));
            lines.push(match result { Ok(value) => format!("UPnP: {}", value.trim()), Err(error) => format!("UPnP: {error}") });
        }
        if c.hostname != "relay.example.com" {
            let resolved = (c.hostname.as_str(), q.http).to_socket_addrs()
                .is_ok_and(|mut addresses| addresses.next().is_some());
            lines.push(format!("Public hostname resolves: {resolved}"));
        }
        Ok(ActionResponse { ok: true, lines })
    }).await
}

pub fn run() {
    tauri::Builder::default().invoke_handler(tauri::generate_handler![
        initialize, save_config, generate_token, open_root, get_status,
        check_caddy, download_caddy, prepare_host, start_relay, stop_relay, diagnostics
    ])
    .run(tauri::generate_context!())
    .expect("error while running Relay Host");
}
