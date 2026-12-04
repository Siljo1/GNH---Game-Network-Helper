/* Exercise the real GNH panel and standalone Relay Host without a website. */
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');
const {JSDOM} = require('jsdom'), ts = require('../node_modules/typescript');
const root = path.resolve(__dirname, '..');
const idle = () => new Promise(resolve => setImmediate(resolve));
function load(dom, relative, invoke) {
  const exports = {}, context = dom.getInternalVMContext();
  const require = name => name === '@tauri-apps/api/core' ? {invoke} : {};
  const source = ts.transpileModule(fs.readFileSync(path.join(root, relative), 'utf8'), {
    compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022},
  }).outputText;
  vm.runInContext('(function(require,exports){' + source + '\n})', context)(require, exports);
  return exports;
}
async function panel(available) {
  const dom = new JSDOM('<button id="relayHostPanelBtn" hidden>Relay Host</button>', {runScripts: 'outside-only'});
  const w = dom.window, calls = [];
  w.HTMLDialogElement.prototype.showModal = function () {this.open = true;};
  const invoke = async method => {
    calls.push(method);
    if (method === 'relay_host_installed') return available;
    if (method === 'get_local_relay_host_status') return {online: true, active_rooms: 2, mode: 'test'};
    if (method === 'open_relay_host') return;
    throw new Error('Unexpected command: ' + method);
  };
  await load(dom, 'src/relay-host-panel.ts', invoke).initRelayHostPanel();
  const button = w.document.getElementById('relayHostPanelBtn');
  assert.equal(button.hidden, !available);
  if (available) {
    button.click(); await idle();
    const dialog = w.document.querySelector('dialog'); assert.equal(dialog.open, true);
    assert.equal(w.document.getElementById('relayHostPanelStatus').textContent, 'Running');
    assert.match(w.document.getElementById('relayHostPanelRooms').textContent, /2 active rooms/);
    w.document.getElementById('relayHostOpenBtn').click(); await idle();
    assert.ok(calls.includes('open_relay_host'));
    w.dispatchEvent(new w.CustomEvent('gnh-account-changed', {detail: {logged_in: false}}));
    w.dispatchEvent(new w.Event('focus'));
    assert.equal(button.hidden, false); assert.equal(dialog.open, true);
  } else assert.equal(w.document.querySelector('dialog'), null);
  assert.ok(calls.every(method => !method.startsWith('website_auth_')));
  dom.window.close();
}
async function standalone() {
  const dom = new JSDOM('<div id="app"></div>', {runScripts: 'outside-only', url: 'https://local.invalid/'});
  const w = dom.window, calls = []; let running = false;
  w.setInterval = () => 0;
  w.fetch = () => {throw new Error('Website must not be required');};
  const config = {relay_key:'test', relay_name:'Test', hostname:'relay.example.com', manager_token:'local-manager-token',
    udp_port:13011, port_min:20000, port_max:20100, upnp:false, relay_ttl:120, mode:'test',
    test_http_port:18080, test_node_port:18081, test_udp_port:13011, test_manager_port:18082, test_port_min:20200, test_port_max:20300};
  const invoke = async method => {
    calls.push(method);
    if (method === 'initialize') return {root:'D:\\GNH\\relay-host\\data', config, version:'test', installed:true, data_backup:null};
    if (method === 'get_status') return {running, online:running, active_rooms:0, mode:'test', public_ip:'', public_ip_public:false,
      node_ok:running, manager_ok:running, caddy_ok:running, upnp_enabled:false, upnp_ok:false};
    if (method === 'check_caddy') return {installed:'test', latest:'test', update_available:false, message:null};
    if (method === 'save_config' || method === 'prepare_host') return {ok:true, lines:[]};
    if (method === 'start_relay') {running = true; return {ok:true, lines:['Relay running.']};}
    if (method === 'stop_relay') {running = false; return {ok:true, lines:['Relay stopped.']};}
    throw new Error('Unexpected command: ' + method);
  };
  load(dom, 'relay-host/src/main.ts', invoke); await idle(); await idle();
  assert.equal(w.document.getElementById('relayHostMain').hidden, false);
  assert.equal(w.document.querySelector('.website-account'), null);
  assert.equal(w.document.getElementById('prepare').disabled, false);
  w.document.getElementById('prepare').click(); await idle(); await idle();
  assert.ok(calls.includes('prepare_host'));
  w.document.getElementById('start').click(); await idle(); await idle();
  assert.equal(running, true); assert.equal(w.document.getElementById('relayStatus').textContent, 'Running');
  w.dispatchEvent(new w.CustomEvent('gnh-account-changed', {detail:{logged_in:false}}));
  w.dispatchEvent(new w.Event('focus')); assert.equal(running, true);
  assert.equal(w.document.getElementById('relayHostMain').hidden, false);
  w.document.getElementById('stop').click(); await idle(); await idle();
  assert.equal(running, false); assert.ok(calls.includes('stop_relay'));
  assert.ok(calls.every(method => !method.startsWith('website_auth_')));
  dom.window.close();
}
(async () => {
  await panel(false); await panel(true); await standalone();
  console.log('PASS: installed Relay Host is available without sign-in; missing installation stays hidden; standalone prepare/start/stop and focus changes work without website calls.');
})().catch(error => {console.error(error); process.exitCode = 1;});
