/* Compile the production launch policy, reporter and elevated supervisor. */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { spawnSync } = require('node:child_process');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'src-tauri/src/main.rs'), 'utf8');
function item(marker) {
  const start = source.indexOf(marker); assert.ok(start >= 0, marker);
  const opening = source.indexOf('{', start); let depth = 1, end = opening + 1;
  while (depth && end < source.length) {
    if (source[end] === '{') depth++;
    if (source[end] === '}') depth--;
    end++;
  }
  assert.equal(depth, 0, marker); return source.slice(start, end);
}
const launcher = item('fn launch_ut2004_join_program(');
assert.ok(launcher.includes('game_elevation::start(|| game_elevation::spawn(&mut command)'));
assert.ok(launcher.includes('let road_rash = road_rash_launch::is_route(&route_label, game_port);'));
assert.ok(launcher.includes('&route_label, game_port, helper_port, host_mode)'));
assert.ok(launcher.includes('host_mode && !road_rash_launch::is_route(&route_label, game_port)'));
const broker = item('fn run_direct_route_elevated_broker(');
assert.ok(broker.includes('return supervise_road_rash_elevated_game(request_path, &request, child)'));
assert.ok(broker.indexOf('request.host_mode && !road_rash_route') < broker.indexOf('command.spawn()'));
assert.ok(broker.indexOf('checked_add(2)') < broker.indexOf('command.spawn()'));
const request = item('struct DirectRouteElevatedBrokerRequest {').replace(/\s*#\[serde\([^\n]*\)\]/g, '');
const moduleInstaller = item('unsafe fn install_ut2004_route_hooks_for_module(');
const datagramRule = moduleInstaller.match(/let datagram_only_route = [\s\S]*?;/);
const connectRule = moduleInstaller.match(/if ([^\r\n]+) \{\s*install\(imports\.connect,/);
assert.ok(datagramRule && connectRule, 'main executable connect import selection');
const elevation = fs.readFileSync(path.join(root, 'src-tauri/src/game_elevation.rs'), 'utf8');
const elevationWindows = elevation.indexOf('#[cfg(windows)]');
const elevationTests = elevation.indexOf('#[cfg(test)]');
assert.ok(elevationWindows > 0 && elevationTests > elevationWindows);
const production = [
  '#![allow(dead_code, non_snake_case)]',
  'use std::{path::PathBuf, fs, ffi::c_void, time::{Instant, Duration}};',
  'mod game_elevation {', elevation.slice(0, elevationWindows), elevation.slice(elevationTests), '}',
  `#[path=${JSON.stringify(path.join(root, 'src-tauri/src/road_rash_launch.rs'))}] mod road_rash_launch;`,
  `#[path=${JSON.stringify(path.join(root, 'src-tauri/src/route_hook_reporter.rs'))}] mod route_hook_reporter;`,
  'use route_hook_reporter::RouteHookReporter;', request,
  item('fn supervise_road_rash_elevated_game('),
  source.match(/^const ROAD_RASH_DISCOVERY_PORT: u16 = [^\r\n]+;/m)[0],
  source.match(/^const MYTH3_LAN_PORT: u16 = [^\r\n]+;/m)[0],
  'fn main_module_uses_connect(module_label: &str, game_port: u16) -> bool {',
  datagramRule[0], connectRule[1], '}',
].join('\n');
const fixture = fs.readFileSync(path.join(__dirname, 'tests/road-rash-launch.rs'), 'utf8');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'gnh-road-rash-'));
try {
  const input = path.join(temp, 'checks.rs'), binary = path.join(temp, 'checks' + (process.platform === 'win32' ? '.exe' : ''));
  fs.writeFileSync(input, production + '\n' + fixture);
  const args = ['--edition=2021', '--test', input, '-o', binary];
  if (process.env.GNH_RUST_SYSROOT) args.push('--sysroot', process.env.GNH_RUST_SYSROOT);
  for (const [command, argv] of [[process.env.GNH_RUSTC || 'rustc', args], [binary, ['--test-threads=1']]]) {
    const result = spawnSync(command, argv, { encoding: 'utf8', timeout: 60000 });
    if (result.error) throw result.error;
    process.stdout.write(result.stdout || ''); process.stderr.write(result.stderr || '');
    if (result.status !== 0) { process.exitCode = 1; break; }
  }
} finally { fs.rmSync(temp, { recursive: true, force: true }); }
