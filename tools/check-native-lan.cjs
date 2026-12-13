/* Compile actual profile modules, AppConfig and the production migration. */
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
const configStruct = item('struct AppConfig {').replace(/\s*#\[serde\([^\n]*\)\]/g, '');
const constant = source.match(/^const DIRECT_TCP_MAX_PAYLOAD[^\n]*;/m)[0];
const beforeConfig = item('fn config_from_value(');
assert.ok(beforeConfig.includes('normalize_captured_lan_config(&mut cfg)'));
const bridge = item('fn start_direct_game_bridge(');
assert.ok(bridge.indexOf('normalize_captured_lan_config(&mut cfg)') < bridge.indexOf('let mut direct_protocol'));
const production = [
  '#![allow(dead_code)]', constant,
  item('fn directplay_header_command('), item('fn directplay_tcp_message_size('),
  item('fn append_u32_le('), item('fn patch_nfs_mw_short_jumps('),
  item('fn append_x86_jcc_rel32_placeholder('), item('fn patch_x86_jcc_rel32('),
  '#[derive(Default, Debug, Clone)]', item('struct ServerArgumentPreset {'),
  '#[derive(Default, Debug, Clone)]', configStruct,
  item('fn normalize_captured_lan_config('),
  `#[path=${JSON.stringify(path.join(root, 'src-tauri/src/games/mod.rs'))}] mod games;`,
  `#[path=${JSON.stringify(path.join(root, 'src-tauri/src/config_cleanup.rs'))}] mod config_cleanup;`,
  `#[path=${JSON.stringify(path.join(root, 'src-tauri/src/dedicated_server.rs'))}] mod dedicated_server;`,
].join('\n');
const fixture = fs.readFileSync(path.join(__dirname, 'tests/native-lan-config.rs'), 'utf8')
  + '\n' + fs.readFileSync(path.join(__dirname, 'tests/survival-130-native.rs'), 'utf8')
  + '\n' + fs.readFileSync(path.join(__dirname, 'tests/coop-132-native.rs'), 'utf8');
// Inner crate attributes must precede imports in the generated crate.
const code = production + '\n' + fixture.replace('/* PRODUCTION_ITEMS */', '');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'gnh-native-lan-'));
try {
  const input = path.join(temp, 'checks.rs'), binary = path.join(temp, 'checks' + (process.platform === 'win32' ? '.exe' : ''));
  fs.writeFileSync(input, code);
  const args = ['--edition=2021', '--test', input, '-o', binary];
  if (process.env.GNH_RUST_SYSROOT) args.push('--sysroot', process.env.GNH_RUST_SYSROOT);
  for (const [command, argv] of [[process.env.GNH_RUSTC || 'rustc', args], [binary, []]]) {
    const result = spawnSync(command, argv, { encoding: 'utf8', timeout: 60000 });
    if (result.error) throw result.error;
    process.stdout.write(result.stdout || ''); process.stderr.write(result.stderr || '');
    if (result.status !== 0) { process.exitCode = 1; break; }
  }
} finally { fs.rmSync(temp, { recursive: true, force: true }); }
