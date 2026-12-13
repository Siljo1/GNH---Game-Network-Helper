'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const script = path.join(root, 'src-tauri/src/updater_download.ps1');
const powershell = process.env.GNH_POWERSHELL || (process.platform === 'win32' ? 'powershell.exe' : 'pwsh');
const contents = fs.readFileSync(script, 'utf8');
const policy = contents.split('# GNH_DOWNLOAD_ENTRYPOINT')[0];
assert.notEqual(policy, contents, 'Missing updater script entrypoint.');
const native = fs.readFileSync(path.join(root, 'src-tauri/src/main.rs'), 'utf8');
const begin = native.indexOf('fn download_and_apply_update_blocking(');
const block = native.slice(begin, native.indexOf('\n#[tauri::command]', begin));
assert.ok(block.includes('include_str!("updater_download.ps1")'));
const hashCheck = block.indexOf('eq_ignore_ascii_case(manifest.sha256.trim())');
const installerCheck = block.indexOf('validate_nsis_installer(&installer_path)');
const launch = block.indexOf('ShellExecuteW(');
assert.ok(hashCheck >= 0 && installerCheck > hashCheck && launch > installerCheck);

function run(args, env = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(powershell, ['-NoLogo', '-NoProfile', '-NonInteractive', ...args], {
      env: { ...process.env, ...env }, windowsHide: true,
    });
    let stdout = '', stderr = '';
    const timer = setTimeout(() => { child.kill(); reject(new Error('Updater fixture timed out.')); }, 20000);
    child.stdout.on('data', data => { stdout += data; });
    child.stderr.on('data', data => { stderr += data; });
    child.on('error', error => { clearTimeout(timer); reject(error); });
    child.on('close', code => { clearTimeout(timer); resolve({ code, stdout: stdout.trim(), stderr }); });
  });
}
const quote = value => "'" + value.replaceAll("'", "''") + "'";
const bytes = Buffer.concat([Buffer.from('MZ\0fixture\xff\0', 'binary'), crypto.randomBytes(8192)]);
const digest = crypto.createHash('sha256').update(bytes).digest('hex');
let origin;
const requests = [];
const server = http.createServer((request, response) => {
  const uri = new URL(request.url, origin);
  requests.push(uri.pathname);
  if (uri.pathname === '/download') { response.writeHead(200, { 'Content-Length': bytes.length }); response.end(bytes); return; }
  if (uri.pathname === '/truncated') { response.writeHead(200, { 'Content-Length': bytes.length + 1024, Connection: 'close' }); response.end(bytes); return; }
  const redirect = uri.pathname.match(/^\/redirect\/(301|302|303|307|308)$/);
  if (redirect) { response.writeHead(Number(redirect[1]), { Location: '/download?token=fixture' }); response.end(); return; }
  const chain = uri.pathname.match(/^\/chain\/(\d+)$/);
  if (chain) { response.writeHead(302, { Location: Number(chain[1]) > 1 ? '/chain/' + (Number(chain[1]) - 1) : '/download' }); response.end(); return; }
  if (uri.pathname === '/loop') { response.writeHead(302, { Location: '/loop' }); response.end(); return; }
  if (uri.pathname === '/missing-location') { response.writeHead(302); response.end(); return; }
  if (uri.pathname === '/bad-scheme') { response.writeHead(302, { Location: 'file:///local.exe' }); response.end(); return; }
  if (uri.pathname === '/remote-http') { response.writeHead(302, { Location: 'http://localhost.example.invalid/setup.exe' }); response.end(); return; }
  if (uri.pathname === '/credentials') { response.writeHead(302, { Location: origin.replace('://', '://user:pass@') + '/download' }); response.end(); return; }
  if (uri.pathname === '/fragment') { response.writeHead(302, { Location: '/download#fragment' }); response.end(); return; }
  response.writeHead(404); response.end('missing');
});

(async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'gnh updater fixture '));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
  let number = 0;
  const download = async route => {
    const destination = path.join(directory, `GNH installer [${++number}].exe`);
    const result = await run(['-Command', contents], { GNH_UPDATE_PACKAGE_URL: origin + route, GNH_UPDATE_PACKAGE_PATH: destination });
    return { ...result, destination };
  };
  try {
    for (const route of ['/download', ...[301, 302, 303, 307, 308].map(code => '/redirect/' + code), '/chain/5']) {
      const result = await download(route);
      assert.equal(result.code, 0, route + ': ' + result.stderr);
      assert.equal(result.stdout, digest, route);
      assert.deepEqual(fs.readFileSync(result.destination), bytes, route);
    }
    for (const route of ['/chain/6', '/loop', '/missing-location', '/bad-scheme', '/remote-http', '/credentials', '/fragment', '/missing', '/truncated']) {
      const result = await download(route);
      assert.notEqual(result.code, 0, route);
      assert.ok(!fs.existsSync(result.destination), route + ' left a partial installer');
    }
    const existing = path.join(directory, 'existing installer.exe');
    fs.writeFileSync(existing, 'keep this file');
    const result = await run(['-Command', contents], { GNH_UPDATE_PACKAGE_URL: origin + '/download', GNH_UPDATE_PACKAGE_PATH: existing });
    assert.notEqual(result.code, 0);
    assert.equal(fs.readFileSync(existing, 'utf8'), 'keep this file');

    const initial = '[Uri]::new(' + quote('https://github.com/example/releases/download/1/setup.exe') + ')';
    const cases = [
      "Assert-GnhDownloadUri -Uri ([Uri]::new('https://release-assets.githubusercontent.com/asset?token=fixture')) -InitialUri " + initial + ' -PreviousUri ' + initial,
      "try { Assert-GnhDownloadUri -Uri ([Uri]::new('http://127.0.0.1/setup.exe')) -InitialUri " + initial + ' -PreviousUri ' + initial + "; throw 'unexpected acceptance' } catch { if ($_.Exception.Message -eq 'unexpected acceptance') { throw } }",
    ];
    for (const code of cases) {
      const checked = await run(['-Command', policy + '\n' + code + '\nexit 0']);
      assert.equal(checked.code, 0, checked.stderr || code);
    }
    console.log('PASS: updater follows 301/302/303/307/308 and five-hop redirects; exact binary/hash and paths with spaces/brackets; rejects loops, six hops, invalid destinations, missing Location, HTTP errors and HTTPS downgrade; preserves existing files and Rust SHA-256/NSIS checks.');
  } finally {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(directory, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
