/* Compile the actual HOST worker scheduling block without Tauri or router access. */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
function fixture(source) {
  const launch = source.indexOf('fn launch_dosbox_screen_mirror(');
  const start = source.indexOf('        if !screen_mirror_upnp::ports(', launch);
  const end = source.indexOf('        Ok(format!("DOSBox Screen Mirror helper started:', start);
  if (launch < 0 || start < 0 || end < 0) throw Error('Could not locate the Screen Mirror worker scheduling block.');
  const policy = JSON.stringify(path.join(root, 'src-tauri/src/screen_mirror_upnp.rs'));
  return `#![allow(dead_code)]
use std::net::Ipv4Addr;
use std::sync::{Arc, atomic::{AtomicBool, AtomicUsize, Ordering}};
use std::thread::JoinHandle;
#[path = ${policy}] mod policy;
static CALLS: AtomicUsize = AtomicUsize::new(0);
mod screen_mirror_upnp {
    pub use super::policy::ports;
    pub fn run(_: super::Arc<super::AtomicBool>, _: u16, _: super::Ipv4Addr, report: impl Fn(String)) {
        super::CALLS.fetch_add(1, super::Ordering::SeqCst);
        report("test-only mapping worker".into());
    }
}
#[derive(Clone)] struct App;
struct Runtime { stop: Arc<AtomicBool>, handles: Vec<JoinHandle<()>> }
struct Settings { screen_mirror_upnp_enabled: bool, udp_relay_host: String, udp_relay_port: u16 }
fn detect_upnp_internal_ipv4(_: &str, _: u16) -> Result<Ipv4Addr, String> { Ok(Ipv4Addr::LOCALHOST) }
fn emit_bridge_simple(_: &App, _: &str, _: String) {}
fn schedule(runtime: &mut Runtime, app: &App, role: &str, input: u16, settings: Settings) {
${source.slice(start, end)}
}
#[test] fn host_schedules_a_real_thread_and_join_or_disabled_does_not() {
    for (role,enabled,count) in [("host",true,1), ("join",true,0), ("host",false,0)] {
        let mut runtime = Runtime { stop: Arc::new(AtomicBool::new(false)), handles: Vec::new() };
        let settings = Settings { screen_mirror_upnp_enabled: enabled, udp_relay_host: String::new(), udp_relay_port: 3011 };
        schedule(&mut runtime, &App, role, 55280, settings);
        assert_eq!(runtime.handles.len(), count);
        for handle in runtime.handles { handle.join().unwrap(); }
    }
    assert_eq!(CALLS.load(Ordering::SeqCst), 1);
}
`;
}
module.exports = { fixture };
if (require.main === module) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'gnh-upnp-compile-'));
  try {
    const input = path.join(temp, 'upnp_spawn.rs'), binary = path.join(temp, process.platform === 'win32' ? 'check.exe' : 'check');
    fs.writeFileSync(input, fixture(fs.readFileSync(path.join(root, 'src-tauri/src/main.rs'), 'utf8')));
    const args = ['--edition=2021', '--test', input, '-o', binary];
    if (process.env.GNH_RUST_SYSROOT) args.push('--sysroot', process.env.GNH_RUST_SYSROOT);
    const compiled = spawnSync(process.env.GNH_RUSTC || 'rustc', args, { encoding: 'utf8' });
    if (compiled.error) throw compiled.error;
    if (compiled.status !== 0) throw Error(compiled.stderr || compiled.stdout || 'Rust compilation failed.');
    const tested = spawnSync(binary, [], { encoding: 'utf8' });
    if (tested.error) throw tested.error;
    if (tested.status !== 0) throw Error(tested.stderr || tested.stdout || 'Worker tests failed.');
    process.stdout.write(tested.stdout);
    console.log('PASS: actual Screen Mirror worker scheduling compiles; no router commands executed.');
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
}
