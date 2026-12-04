/* Compile the production P2P sender/reassembler with an injected UDP send fault. */
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const sourceArg = process.argv.indexOf('--source');
const source = fs.readFileSync(sourceArg < 0
  ? path.join(root, 'src-tauri/src/main.rs') : path.resolve(process.argv[sourceArg + 1]), 'utf8');

function item(marker) {
  const start = source.indexOf(marker);
  if (start < 0) throw Error(`Missing production item: ${marker}`);
  const opening = source.indexOf('{', start);
  let level = 1, end = opening + 1;
  // These selected Rust functions/structs have no brace characters in literals.
  while (level && end < source.length) {
    if (source[end] === '{') level++;
    if (source[end] === '}') level--;
    end++;
  }
  if (level) throw Error(`Unbalanced production item: ${marker}`);
  return source.slice(start, end);
}

function initialSend() {
  const begin = '// GNH_RELIABLE_INITIAL_SEND_BEGIN';
  const end = '// GNH_RELIABLE_INITIAL_SEND_END';
  if (source.includes(begin)) return source.slice(source.indexOf(begin) + begin.length, source.indexOf(end));
  // Allows running this regression against the unmodified 0.7.082 source.
  const lane = item('fn spawn_gnh_p2p_lane(');
  const loop = lane.indexOf('for _ in 0..128 {');
  const start = lane.indexOf('if gnh_p2p_send_payload(', loop);
  if (loop < 0 || start < 0) throw Error('Initial reliable-send branch not found.');
  const opening = lane.indexOf('{', start);
  let level = 1, finish = opening + 1;
  while (level && finish < lane.length) {
    if (lane[finish] === '{') level++;
    if (lane[finish] === '}') level--;
    finish++;
  }
  return lane.slice(start, finish);
}

const constants = ['GNH_P2P_DATA_MAGIC', 'GNH_P2P_MAX_DATAGRAM', 'GNH_P2P_DATA_HEADER_LEN',
  'GNH_P2P_FRAGMENT_PAYLOAD', 'GNH_P2P_MAX_PAYLOAD'].map(name => {
  const result = source.match(new RegExp(`^const ${name}[^\\r\\n]*;`, 'm'));
  if (!result) throw Error(`Missing production constant: ${name}`);
  return result[0];
}).join('\n');
const production = constants + '\n' + [
  'struct GnhP2pAssembly {', 'struct GnhP2pPendingReliable {',
  'fn gnh_p2p_send_payload(', 'fn gnh_p2p_accept_fragment(',
].map(item).join('\n') + `
fn initial_send(peer: &mut Peer, socket: &UdpSocket, id: u32, outgoing: &Outgoing) {
    let addr: SocketAddr = "127.0.0.1:43210".parse().unwrap();
    let session_tag = 7; let local_token = 11;
    let app = (); let namespace_thread = "TEST";
    let mut reliable_initial_send_failures = 0_u64;
    ${initialSend()}
}
`;
const fixture = fs.readFileSync(path.join(__dirname, 'tests/p2p-reliable.rs'), 'utf8');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'gnh-p2p-regression-'));
try {
  const input = path.join(temp, 'regression.rs');
  const binary = path.join(temp, 'regression' + (process.platform === 'win32' ? '.exe' : ''));
  fs.writeFileSync(input, fixture.replace('/* PRODUCTION_ITEMS */', production));
  const args = ['--edition=2021', '--test', input, '-o', binary];
  if (process.env.GNH_RUST_SYSROOT) args.push('--sysroot', process.env.GNH_RUST_SYSROOT);
  for (const [cmd, argv] of [[process.env.GNH_RUSTC || 'rustc', args], [binary, []]]) {
    const result = spawnSync(cmd, argv, { encoding: 'utf8', timeout: 60000 });
    if (result.error) throw result.error;
    process.stdout.write(result.stdout || '');
    process.stderr.write(result.stderr || '');
    if (result.status !== 0) { process.exitCode = 1; break; }
  }
} finally { fs.rmSync(temp, { recursive: true, force: true }); }
