'use strict';
// Run the actual event listener in isolation. A control ping may arrive after
// a valid direct sample and carries its own non-game-path counters.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('./typescript-api.cjs');
const source = fs.readFileSync(path.join(__dirname, '../src/main.ts'), 'utf8');
const ast = ts.createSourceFile('main.ts', source, ts.ScriptTarget.Latest, true);
let fn;
function find(node) {
  if (ts.isCallExpression(node) && node.expression.getText(ast) === 'listen'
      && node.arguments[0]?.text === 'bridge-event') fn = node.arguments[1];
  ts.forEachChild(node, find);
}
find(ast);
assert.ok(fn);
const out = ts.transpileModule('const onEvent = '+fn.getText(ast)+';', { compilerOptions: { target: ts.ScriptTarget.ES2022 } });
let mode = 'ipxwrapper';
const el = Object.fromEntries('peerCount linkMode capPackets relayTx relayRx relayRtt injected dropped'.split(' ').map(key => [key, {}]));
el.directConnectAddress = {dataset:{}};
const context = {el, log(){}, setStatus(){}, updateButtons(){}, activeAppMode:()=>mode, bridgeRunning:true,
  screenMirrorState:null, sessionTransitioning:false, pendingDirectLaunchRole:null};
const listener = vm.runInNewContext(out.outputText+'\nonEvent;', context);
function send(kind, values={}) {
  listener({payload:{kind, message:'test', peers:0, link_mode:'RELAY', cap_packets:0,
    relay_tx:0,relay_rx:0,relay_rtt_ms:0,injected:0,dropped:0,...values}});
}
const direct={peers:2, link_mode:'DIRECT P2P', relay_tx:27, relay_rx:18, relay_rtt_ms:24};
send('ipx-path', direct);
send('status');
send('stats',{relay_rtt_ms:240});
send('hook-status');
assert.equal(el.linkMode.textContent, 'DIRECT P2P');
assert.equal(el.relayRtt.textContent, '24');
assert.equal(el.relayTx.textContent, '27');
assert.equal(el.relayRx.textContent, '18');
assert.equal(el.peerCount.textContent, '2');
send('ipx-path', {peers:2, link_mode:'RELAY'});
assert.equal(el.linkMode.textContent, 'RELAY');
assert.equal(el.relayRtt.textContent, '—');
send('stopped');
assert.equal(el.linkMode.textContent, '—');
mode='pcem';
send('stats',{relay_rtt_ms:77});
send('ipx-path',direct);
assert.equal(el.relayRtt.textContent,'77');
assert.equal(el.linkMode.textContent,'RELAY');
console.log('PASS: IPXWrapper path, data and RTT survive status and signaling updates. Other modes ignore IPX path events.');
