//! Native equivalent of the supplied network_run.bat for GNH IPX/NullModem.
//! Arguments are passed directly to DOSBox; no Windows shell evaluates them.
use std::{collections::HashMap, fs, io::Write, path::{Path, PathBuf}, process::{Child, Command, ExitStatus}, sync::{Arc, atomic::{AtomicBool, AtomicU64, Ordering}}, thread::JoinHandle, time::{SystemTime, UNIX_EPOCH}};

pub fn parse_ini(text: &str) -> HashMap<String, String> {
    let mut values = HashMap::new();
    for raw in text.trim_start_matches('\u{feff}').lines() {
        let line = raw.trim();
        if line.is_empty() || line.starts_with([';', '#']) { continue; }
        if let Some((key, value)) = line.split_once('=') {
            values.insert(key.trim().to_ascii_uppercase(), value.trim().to_string());
        }
    }
    values
}

pub fn network_mode(values: &HashMap<String, String>) -> String {
    values.get("NETWORK_MODE").map(|s| s.trim().to_ascii_lowercase())
        .filter(|s| !s.is_empty()).unwrap_or_else(|| "nullmodem".into())
}

/// Upgrade only the previous DD2 boot INI; keep its paths, disk geometry and formatting.
pub fn migrate_legacy_dd2_profile(key: &str, path: &Path) -> Result<bool, String> {
    if !key.eq_ignore_ascii_case("dd2") { return Ok(false); }
    let text=fs::read_to_string(path).map_err(|e|format!("Could not read DD2 profile {}: {e}",path.display()))?;
    let values=parse_ini(&text);
    if values.get("BOOT_IMAGE_MODE").map(String::as_str)!=Some("1") || network_mode(&values)!="none" { return Ok(false); }
    let mut updated=String::with_capacity(text.len());
    for line in text.split_inclusive('\n') {
        if let Some((name,value))=line.split_once('=') {
            if name.trim().trim_start_matches('\u{feff}').eq_ignore_ascii_case("NETWORK_MODE") && value.trim().eq_ignore_ascii_case("none") {
                let start=value.len()-value.trim_start().len();let end=value.trim_end().len();
                updated.push_str(name);updated.push('=');updated.push_str(&value[..start]);updated.push_str("ipx");updated.push_str(&value[end..]);continue;
            }
        }
        updated.push_str(line);
    }
    let backup=path.with_extension("ini.gnh-before-ipx");
    match fs::OpenOptions::new().write(true).create_new(true).open(&backup) {
        Ok(mut file)=>file.write_all(text.as_bytes()).map_err(|e|format!("Could not back up DD2 profile: {e}"))?,
        Err(e) if e.kind()==std::io::ErrorKind::AlreadyExists=>{},
        Err(e)=>return Err(format!("Could not back up DD2 profile: {e}")),
    }
    fs::write(path,updated).map_err(|e|format!("Could not update DD2 to the DOSBox IPX profile: {e}"))?;
    Ok(true)
}

pub fn rebase_path(value: &str, root: &Path) -> String {
    let value = value.trim();
    const BASE: &str = r"D:\DosBox";
    if value.get(..BASE.len()).is_some_and(|prefix| prefix.eq_ignore_ascii_case(BASE))
        && (value.len() == BASE.len() || value.as_bytes().get(BASE.len()).is_some_and(|c| *c == b'\\' || *c == b'/')) {
        let mut rebased = root.to_path_buf();
        for part in value[BASE.len()..].split(['\\', '/']).filter(|p| !p.is_empty()) { rebased.push(part); }
        rebased.display().to_string()
    } else { value.to_string() }
}

fn windows_absolute(value: &str) -> bool {
    let bytes = value.as_bytes();
    (bytes.len() >= 3 && bytes[0].is_ascii_alphabetic() && bytes[1] == b':' && matches!(bytes[2], b'\\' | b'/'))
        || value.starts_with(r"\\")
}

fn value_path(value: &str, root: &Path, cwd: &Path) -> Result<PathBuf, String> {
    let value = value.trim();
    let value = if value.starts_with('"') && value.ends_with('"') && value.len() >= 2 { &value[1..value.len()-1] } else { value };
    if value.contains(['\0', '\n', '\r', '"']) { return Err("A DOSBox path contains an invalid quote or control character.".into()); }
    let value = rebase_path(value, root);
    let path = PathBuf::from(&value);
    Ok(if path.is_absolute() || windows_absolute(&value) { path } else { cwd.join(path) })
}

fn quoted_path(path: &Path) -> String { format!("\"{}\"", path.display()) }

#[derive(Debug)]
pub struct LaunchPlan {
    pub executable: PathBuf,
    pub working_directory: PathBuf,
    pub base_config: Option<PathBuf>,
    pub mode: String,
    pub network_command: String,
    pub dos_commands: Vec<String>,
    mount: Option<PathBuf>,
    images: Vec<PathBuf>,
    flags: Vec<String>,
}

impl LaunchPlan {
    pub fn from_ini(text: &str, root: &Path, expected_mode: &str, server: &str, port: u16) -> Result<Self, String> {
        let root = if root.is_absolute() || windows_absolute(&root.display().to_string()) { root.to_path_buf() }
            else { std::env::current_dir().map_err(|e| format!("Could not resolve the DOSBox folder: {e}"))?.join(root) };
        let root = root.as_path();
        let values = parse_ini(text);
        let mode = network_mode(&values);
        if !matches!(mode.as_str(), "ipx" | "nullmodem") { return Err(format!("Native DOSBox launch requires IPX or NullModem, found {mode}.")); }
        if mode != expected_mode { return Err(format!("DOSBox profile NETWORK_MODE={mode} does not match the active {expected_mode} room.")); }
        if port == 0 || server.is_empty() || server.len() > 253 || server.starts_with('-')
            || !server.bytes().all(|c| c.is_ascii_alphanumeric() || matches!(c, b'.' | b'-' | b'_')) {
            return Err("The active DOSBox proxy address/port is invalid.".into());
        }
        let cwd = root.join("start");
        let get = |key: &str| values.get(key).map(String::as_str).unwrap_or("");
        let required = |key: &str| -> Result<&str, String> {
            let value = get(key); if value.is_empty() { Err(format!("{key} is missing in the DOSBox profile.")) } else { Ok(value) }
        };
        let executable = value_path(required("DOSBOX_EXE")?, root, &cwd)?;
        let base_config = if get("DOSBOX_CONF").is_empty() { None } else { Some(value_path(get("DOSBOX_CONF"), root, &cwd)?) };
        let network_command = if mode == "ipx" { format!("ipxnet connect {server} {port}") }
            else { format!("serial1 nullmodem server:{server} port:{port}") };
        let mut commands = Vec::new(); let mut images = Vec::new(); let mut mount = None;
        if get("BOOT_IMAGE_MODE") == "1" {
            commands.push(network_command.clone());
            for (index, key, size_key) in [(2,"HDD1","HDD1_SIZE"),(3,"HDD2","HDD2_SIZE")] {
                if index == 3 && get(key).is_empty() { continue; }
                let image = value_path(required(key)?, root, &cwd)?;
                let size = required(size_key)?;
                if !size.bytes().all(|c| c.is_ascii_digit() || c == b',') { return Err(format!("{size_key} must contain numeric disk geometry.")); }
                commands.push(format!("imgmount {index} {} -size {size} -t hdd -fs none", quoted_path(&image))); images.push(image);
            }
            commands.push(if get("BOOT_CMD").is_empty() { "boot -l c".into() } else { get("BOOT_CMD").into() });
        } else {
            let directory = value_path(required("MOUNT_C")?, root, &cwd)?;
            commands.push(format!("mount c {}", quoted_path(&directory))); mount = Some(directory);
            if !get("ISO").is_empty() {
                let image = value_path(get("ISO"), root, &cwd)?;
                commands.push(format!("imgmount d {} -t iso", quoted_path(&image))); images.push(image);
            }
            commands.push(network_command.clone()); commands.push("c:".into());
            commands.push(format!("cd {}", if get("CD_C").is_empty() { "." } else { get("CD_C") }));
            commands.push(if get("C1").is_empty() { "dir".into() } else { get("C1").into() });
            for key in ["C2","C3","C4","C5","C6","C7","C8","C9"] {
                if !get(key).is_empty() { commands.push(get(key).to_string()); }
            }
        }
        if commands.iter().any(|s| s.contains(['\0','\r','\n'])) { return Err("A DOSBox command contains an invalid control character.".into()); }
        let mut flags = Vec::new();
        for (key,flag) in [("FULLSCREEN","-fullscreen"),("NOCONSOLE","-noconsole"),("EXIT_ON_END","-exit")] {
            if get(key).is_empty() || get(key) == "1" { flags.push(flag.into()); }
        }
        Ok(Self { executable, working_directory: cwd, base_config, mode, network_command, dos_commands: commands, mount, images, flags })
    }

    pub fn validate_files(&self) -> Result<(), String> {
        for (label, path) in std::iter::once(("DOSBox executable", &self.executable))
            .chain(self.base_config.iter().map(|p| ("DOSBox config",p)))
            .chain(self.images.iter().map(|p| ("DOSBox image",p))) {
            if !path.is_file() { return Err(format!("{label} was not found: {}",path.display())); }
        }
        if let Some(path) = self.mount.as_ref() {
            if !path.is_dir() { return Err(format!("DOSBox mount directory was not found: {}",path.display())); }
        }
        if !self.working_directory.is_dir() { return Err(format!("DOSBox working directory was not found: {}", self.working_directory.display())); }
        Ok(())
    }

    pub fn arguments(&self, runtime_config: Option<&Path>) -> Vec<String> {
        let mut args = Vec::new();
        if let Some(config) = &self.base_config { args.extend(["-conf".into(),config.display().to_string()]); }
        if let Some(config) = runtime_config {
            if self.base_config.is_none() { args.push("-userconf".into()); }
            args.extend(["-conf".into(),config.display().to_string()]);
        }
        for command in &self.dos_commands { args.extend(["-c".into(),command.clone()]); }
        args.extend(self.flags.clone()); args
    }

    pub fn spawn(&self, cache: &Path) -> Result<RunningDosbox, String> {
        self.validate_files()?;
        let runtime_config = if self.mode == "ipx" { Some(RuntimeConfig::create(cache)?) } else { None };
        let args = self.arguments(runtime_config.as_ref().map(|c| c.path.as_path()));
        let mut command = Command::new(&self.executable);
        command.current_dir(&self.working_directory).args(args);
        #[cfg(windows)] {
            use std::os::windows::process::CommandExt;
            if self.flags.iter().any(|flag| flag == "-noconsole") { command.creation_flags(0x08000000); }
        }
        let child = command.spawn().map_err(|e| format!("Could not launch DOSBox {}: {e}",self.executable.display()))?;
        Ok(RunningDosbox { child, runtime_config })
    }
}

pub struct RuntimeConfig { pub path: PathBuf }
impl RuntimeConfig {
    fn create(cache: &Path) -> Result<Self, String> {
        static NEXT: AtomicU64 = AtomicU64::new(0);
        fs::create_dir_all(cache).map_err(|e| format!("Could not create DOSBox runtime cache {}: {e}",cache.display()))?;
        let nanos = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_nanos();
        let path = cache.join(format!("gnh-dosbox-ipx-{}-{nanos}-{}.conf",std::process::id(),NEXT.fetch_add(1,Ordering::Relaxed)));
        let mut file = fs::OpenOptions::new().write(true).create_new(true).open(&path)
            .map_err(|e| format!("Could not create DOSBox IPX runtime config: {e}"))?;
        let guard = Self { path };
        let written = file.write_all(b"[ipx]\r\nipx=true\r\n");
        drop(file);
        written.map_err(|e| format!("Could not write DOSBox IPX runtime config: {e}"))?;
        Ok(guard)
    }
}
impl Drop for RuntimeConfig { fn drop(&mut self) { let _ = fs::remove_file(&self.path); } }

pub struct RunningDosbox { pub child: Child, pub runtime_config: Option<RuntimeConfig> }
impl RunningDosbox {
    pub fn monitor<F: FnOnce(std::io::Result<ExitStatus>) + Send + 'static>(mut self, host: bool, session_stop: Arc<AtomicBool>, on_exit: F) -> JoinHandle<()> {
        std::thread::spawn(move || {
            let result = self.child.wait();
            self.runtime_config.take();
            if host { session_stop.store(true, Ordering::SeqCst); }
            on_exit(result);
        })
    }
}

#[cfg(test)]
#[path = "dosbox_profiles.rs"]
mod test_catalog;

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{Duration, Instant};
    use super::test_catalog as catalog;

    fn example(mode: &str) -> String {
        format!("DOSBOX_EXE=D:\\DosBox\\DOSBox.exe\nDOSBOX_CONF=\nMOUNT_C=D:\\DosBox\\GAMES\nCD_C=worms\nC1=SET NETINFO=1\nC2=worms.bat\nNETWORK_MODE={mode}\n")
    }
    fn plan(text: &str, mode: &str) -> LaunchPlan {
        LaunchPlan::from_ini(text, Path::new("DOSBox root & !"), mode, "127.0.0.2", 43210).unwrap()
    }

    #[test]
    fn every_embedded_network_profile_has_a_native_host_and_join_plan() {
        let mut ipx = 0; let mut serial = 0;
        for profile in catalog::DOSBOX_IPX_PROFILES {
            let values = parse_ini(profile.ini); let mode = network_mode(&values);
            if !matches!(mode.as_str(), "ipx" | "nullmodem") { continue; }
            for _role in ["host", "join"] {
                let built = plan(profile.ini, &mode);
                assert!(built.network_command.contains("127.0.0.2"),"{} ({})",profile.name,profile.key);
                assert_eq!(built.dos_commands.iter().filter(|s| *s == &built.network_command).count(),1);
                assert!(!built.dos_commands.iter().any(|s| s.contains("startserver")));
                if values.get("BOOT_IMAGE_MODE").map(String::as_str)==Some("1") {
                    assert_eq!(built.dos_commands.last().unwrap(),values.get("BOOT_CMD").unwrap());
                } else {
                    assert!(built.dos_commands.contains(values.get("C1").unwrap()),"{}",profile.key);
                }
                for key in ["C2","C3","C4","C5","C6","C7","C8","C9"] {
                    if let Some(command) = values.get(key) { assert!(built.dos_commands.contains(command)); }
                }
            }
            if mode == "ipx" { ipx += 1; } else { serial += 1; }
        }
        assert_eq!((ipx,serial),(76,5));
    }

    #[test]
    fn ipx_config_and_command_order_match_the_supplied_launcher() {
        let mut ini = example("ipx");
        ini.push_str("DOSBOX_CONF=D:\\DosBox\\base.conf\nISO=D:\\DosBox\\GAMES\\disk one.iso\nC9=echo a & b !\n");
        let built = plan(&ini,"ipx"); let root = std::env::current_dir().unwrap().join("DOSBox root & !"); let runtime = Path::new("runtime dir/unique.conf");
        assert_eq!(built.arguments(Some(runtime)), vec![
            "-conf".to_string(),root.join("base.conf").display().to_string(),"-conf".into(),runtime.display().to_string(),
            "-c".into(),format!("mount c \"{}\"",root.join("GAMES").display()),
            "-c".into(),format!("imgmount d \"{}\" -t iso",root.join("GAMES").join("disk one.iso").display()),
            "-c".into(),"ipxnet connect 127.0.0.2 43210".into(),"-c".into(),"c:".into(),"-c".into(),"cd worms".into(),
            "-c".into(),"SET NETINFO=1".into(),"-c".into(),"worms.bat".into(),"-c".into(),"echo a & b !".into(),
            "-fullscreen".into(),"-noconsole".into(),"-exit".into(),
        ]);
    }

    #[test]
    fn default_user_config_and_nullmodem_defaults_are_preserved() {
        let ipx = plan(&example("ipx"),"ipx");
        assert_eq!(&ipx.arguments(Some(Path::new("runtime.conf")))[..3], &["-userconf","-conf","runtime.conf"]);
        let ini = example("")+"FULLSCREEN=0\nNOCONSOLE=0\nEXIT_ON_END=0\nSERVER=203.0.113.99\n";
        let serial = plan(&ini,"nullmodem"); let args = serial.arguments(None);
        assert_eq!(serial.network_command,"serial1 nullmodem server:127.0.0.2 port:43210");
        assert!(!args.iter().any(|s| ["-conf","-userconf","-exit","-fullscreen","-noconsole"].contains(&s.as_str())));
        assert!(!args.iter().any(|s| s.contains("203.0.113.99")));
    }

    #[test]
    fn boot_image_commands_preserve_disk_order_without_mounting_c() {
        let ini = "DOSBOX_EXE=D:\\DosBox\\DOSBox.exe\nNETWORK_MODE=ipx\nBOOT_IMAGE_MODE=1\nHDD1=D:\\DosBox\\one.img\nHDD1_SIZE=512,63,16,1024\nHDD2=D:\\DosBox\\two.img\nHDD2_SIZE=512,63,16,512\n";
        let built = plan(ini,"ipx");
        assert_eq!(built.dos_commands[0],"ipxnet connect 127.0.0.2 43210");
        assert!(built.dos_commands[1].starts_with("imgmount 2 \""));
        assert!(built.dos_commands[2].starts_with("imgmount 3 \""));
        assert_eq!(built.dos_commands[3],"boot -l c");
        assert!(built.mount.is_none());
    }

    #[test]
    fn dd2_uses_the_standard_ipx_plan_with_its_original_daum_and_win95_boot() {
        let ini=catalog::DOSBOX_IPX_PROFILES.iter().find(|p|p.key=="dd2").unwrap().ini;
        let built=plan(ini,"ipx");
        assert!(built.executable.ends_with(Path::new("daum").join("dosbox.exe")));
        assert!(built.base_config.as_ref().unwrap().ends_with(Path::new("Games").join("dd2").join("dd2_base.conf")));
        assert_eq!(built.dos_commands.len(),4);
        assert_eq!(built.dos_commands[0],"ipxnet connect 127.0.0.2 43210");
        assert!(built.dos_commands[1].starts_with("imgmount 2 ") && built.dos_commands[1].ends_with("-size 512,63,16,520 -t hdd -fs none"));
        assert!(built.dos_commands[2].starts_with("imgmount 3 ") && built.dos_commands[2].ends_with("-size 512,63,4,893 -t hdd -fs none"));
        assert_eq!(built.dos_commands[3],"boot -l c");
        assert!(built.mount.is_none());
    }

    #[test]
    fn legacy_dd2_upgrade_changes_only_network_mode_and_keeps_one_original_backup() {
        let root=test_dir("dd2-upgrade");let path=root.join("dd2.ini");
        let current=catalog::DOSBOX_IPX_PROFILES.iter().find(|p|p.key=="dd2").unwrap().ini;
        let legacy=current.replace("NETWORK_MODE=ipx","  network_MODE = none  ").replace('\n',"\r\n");
        let legacy=format!("\u{feff}{legacy}");fs::write(&path,&legacy).unwrap();
        assert!(migrate_legacy_dd2_profile("dd2",&path).unwrap());
        assert_eq!(fs::read_to_string(&path).unwrap(),legacy.replace("  network_MODE = none  ","  network_MODE = ipx  "));
        assert_eq!(fs::read_to_string(path.with_extension("ini.gnh-before-ipx")).unwrap(),legacy);
        assert!(!migrate_legacy_dd2_profile("dd2",&path).unwrap());
        fs::write(&path,current.replace("NETWORK_MODE=ipx","NETWORK_MODE=none")).unwrap();
        assert!(migrate_legacy_dd2_profile("dd2",&path).unwrap());
        assert_eq!(fs::read_to_string(path.with_extension("ini.gnh-before-ipx")).unwrap(),legacy);
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn unrelated_profiles_and_custom_network_modes_are_never_migrated() {
        let root=test_dir("dd2-other");let path=root.join("profile.ini");
        for (key,text) in [("other","BOOT_IMAGE_MODE=1\nNETWORK_MODE=none\n"),("dd2","NETWORK_MODE=none\n"),("dd2","BOOT_IMAGE_MODE=1\nNETWORK_MODE=nullmodem\n"),("dd2","BOOT_IMAGE_MODE=1\nNETWORK_MODE=ipx\n")] {
            fs::write(&path,text).unwrap();assert!(!migrate_legacy_dd2_profile(key,&path).unwrap());assert_eq!(fs::read_to_string(&path).unwrap(),text);
        }
        assert!(!path.with_extension("ini.gnh-before-ipx").exists());fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn parse_quotes_and_rebase_only_the_canonical_root() {
        let values = parse_ini("\u{feff}# comment\n; ignored\nnetwork_mode=IPX\nC1=SET NETINFO=1\n");
        assert_eq!(network_mode(&values),"ipx"); assert_eq!(values["C1"],"SET NETINFO=1");
        let ini = example("ipx").replace("DOSBOX_EXE=D:\\DosBox\\DOSBox.exe","DOSBOX_EXE=\"D:\\DosBox\\DOSBox.exe\"");
        assert_eq!(plan(&ini,"ipx").executable,std::env::current_dir().unwrap().join("DOSBox root & !").join("DOSBox.exe"));
        assert_eq!(rebase_path(r"D:\DosBoxBackup\dosbox.exe",Path::new("other")),r"D:\DosBoxBackup\dosbox.exe");
    }

    #[test]
    fn malformed_or_mismatched_profiles_do_not_generate_a_launch() {
        let root = Path::new("root");
        for mode in ["none","screenmirror","unknown"] { assert!(LaunchPlan::from_ini(&example(mode),root,mode,"127.0.0.2",1).is_err()); }
        assert!(LaunchPlan::from_ini(&example("ipx"),root,"nullmodem","127.0.0.2",1).is_err());
        for server in ["", "127.0.0.2 & whoami", "127.0.0.2\n", "-option", "host name"] {
            assert!(LaunchPlan::from_ini(&example("ipx"),root,"ipx",server,1).is_err());
        }
        assert!(LaunchPlan::from_ini(&example("ipx"),root,"ipx","127.0.0.2",0).is_err());
        assert!(LaunchPlan::from_ini("NETWORK_MODE=ipx",root,"ipx","127.0.0.2",1).is_err());
        let missing = "DOSBOX_EXE=fake.exe\nNETWORK_MODE=ipx\nBOOT_IMAGE_MODE=1\nHDD1=one.img\n";
        assert!(LaunchPlan::from_ini(missing,root,"ipx","127.0.0.2",1).is_err());
    }

    fn test_dir(label: &str) -> PathBuf {
        static NEXT: AtomicU64 = AtomicU64::new(0);
        let base = std::env::var_os("GNH_DOSBOX_TEST_DIR").map(PathBuf::from).unwrap_or_else(|| std::env::temp_dir().join("gnh-dosbox-tests"));
        let path = base.join(format!("{label}-{}-{}",std::process::id(),NEXT.fetch_add(1,Ordering::Relaxed)));
        fs::create_dir_all(&path).unwrap(); path
    }

    #[test]
    fn runtime_configs_are_unique_and_remove_only_their_own_file() {
        let cache = test_dir("configs");
        let first = RuntimeConfig::create(&cache).unwrap(); let first_path = first.path.clone();
        let second = RuntimeConfig::create(&cache).unwrap(); let second_path = second.path.clone();
        assert_ne!(first_path,second_path); assert_eq!(fs::read_to_string(&first_path).unwrap(),"[ipx]\r\nipx=true\r\n");
        drop(first); assert!(!first_path.exists()); assert!(second_path.is_file());
        drop(second); assert!(!second_path.exists()); fs::remove_dir_all(cache).unwrap();
    }

    fn fixture_plan(root: &Path, exe: &Path) -> LaunchPlan {
        fs::create_dir_all(root.join("start")).unwrap(); fs::create_dir_all(root.join("GAMES")).unwrap();
        fs::write(root.join("base.conf"),"[sdl]\nfullscreen=false\n").unwrap();
        let ini = format!("DOSBOX_EXE={}\nDOSBOX_CONF={}\nMOUNT_C={}\nC1=echo hello & !\nNETWORK_MODE=ipx\n",exe.display(),root.join("base.conf").display(),root.join("GAMES").display());
        LaunchPlan::from_ini(&ini,root,"ipx","127.0.0.2",45678).unwrap()
    }

    #[test]
    fn failed_spawn_cleans_runtime_config_and_preserves_user_configuration() {
        let root = test_dir("bad executable & !"); let bad = root.join("not-executable.exe"); fs::write(&bad,"not an executable").unwrap();
        let built = fixture_plan(&root,&bad); let cache = root.join("cache");
        assert!(built.spawn(&cache).is_err());
        assert_eq!(fs::read_dir(&cache).unwrap().count(),0);
        assert_eq!(fs::read_to_string(root.join("base.conf")).unwrap(),"[sdl]\nfullscreen=false\n");
        assert!(!root.join("start/network_run.bat").exists());
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn missing_images_are_rejected_before_any_runtime_file_is_written() {
        let root = test_dir("missing-image"); let exe = root.join("unused.exe"); fs::write(&exe,b"unused").unwrap();
        let mut built = fixture_plan(&root,&exe); built.images.push(root.join("missing.iso"));
        assert!(built.spawn(&root.join("cache")).is_err()); assert!(!root.join("cache").exists());
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    #[ignore = "Run npm run check:dosbox to build the process recorder and verify real child lifetimes"]
    fn actual_child_arguments_exit_status_and_host_join_lifetimes_are_observed() {
        let exe = PathBuf::from(std::env::var_os("GNH_DOSBOX_TEST_EXE").unwrap());
        let output = PathBuf::from(std::env::var_os("GNH_DOSBOX_TEST_DIR").unwrap());
        for host in [true,false] {
            let root = test_dir("process & !"); let built = fixture_plan(&root,&exe);
            let running = built.spawn(&root.join("cache")).unwrap(); let pid = running.child.id();
            let runtime = running.runtime_config.as_ref().unwrap().path.clone();
            let stop = Arc::new(AtomicBool::new(false)); let (tx,rx) = std::sync::mpsc::channel();
            let watcher = running.monitor(host,stop.clone(),move |result| {tx.send(result.unwrap().code()).unwrap();});
            let captured = output.join(format!("{pid}.args")); let deadline = Instant::now()+Duration::from_secs(3);
            while !captured.exists() && Instant::now()<deadline { std::thread::sleep(Duration::from_millis(10)); }
            assert!(captured.exists()); assert!(runtime.is_file()); assert!(!stop.load(Ordering::SeqCst));
            let actual: Vec<_> = fs::read_to_string(&captured).unwrap().lines().map(String::from).collect();
            assert_eq!(actual,built.arguments(Some(&runtime)));
            fs::write(output.join(format!("{pid}.release")),b"exit").unwrap();
            assert_eq!(rx.recv_timeout(Duration::from_secs(3)).unwrap(),Some(17)); watcher.join().unwrap();
            assert_eq!(stop.load(Ordering::SeqCst),host); assert!(!runtime.exists());
            assert_eq!(fs::read_to_string(root.join("base.conf")).unwrap(),"[sdl]\nfullscreen=false\n");
            fs::remove_dir_all(root).unwrap();
        }
    }
}
