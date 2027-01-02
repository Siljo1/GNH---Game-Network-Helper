/* Load the real catalog without constructing a WebView or executing native code. */
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict');
function loadUi(root = path.resolve(__dirname, '..')) {
  const ts = require('./typescript-api.cjs');
  const source = fs.readFileSync(path.join(root, 'src/main.ts'), 'utf8');
  const parsed = ts.createSourceFile('main.ts', source, ts.ScriptTarget.Latest, true);
  const statements = [];
  for (const node of parsed.statements) {
    if (ts.isExpressionStatement(node) && node.getText(parsed).startsWith('document.querySelector')) break;
    if (!ts.isImportDeclaration(node)) statements.push(node.getText(parsed));
  }
  const context = { console };
  vm.createContext(context);
  vm.runInContext(ts.transpileModule(statements.join('\n') + '\nglobalThis.catalog = { profiles: directProfiles, defaultConfig };', {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText, context);
  return context.catalog;
}
module.exports = { loadUi };
if (require.main === module) {
  const root = path.resolve(__dirname, '..');
  const { profiles, defaultConfig } = loadUi();
  assert.ok(Object.keys(profiles).length >= 262);
  assert.equal(profiles.toca2_ipx.protocol, 'ipxwrapper');
  assert.equal(profiles.toca2_ipx.ipxLobbyKey, 'toca2');
  assert.equal(profiles.toca2_ipx.ipxLegacyPort, 55256);
  assert.equal(defaultConfig.direct_server_arguments.wheel_of_time, 'Arena_01.wot -server');
  for (const role of ['host','join']) for (const mode of ['ingame','dedicated']) {
    assert.equal(defaultConfig.direct_game_arguments['wheel_of_time:'+mode+':'+role], '');
  }
  for (const [id,ports] of Object.entries({
    cnc_generals_zero_hour_remastered: '8086,8088', red_alert3: '8086-8095',
    soldat: '23073', opensoldat: '23073', midnight_club_la: '31000',
  })) {
    assert.equal(profiles[id].protocol,'udp',id);
    assert.equal(profiles[id].ports,ports,id);
    assert.equal(profiles[id].tunnelReady,true,id);
  }
  assert.equal(profiles.red_alert3.localBasePort,40000);
  assert.equal(profiles.cnc_generals_zero_hour_remastered.connectAddress, 'Open Network in ZHR');
  assert.doesNotMatch(profiles.cnc_generals_zero_hour_remastered.note,/127\.0\.0\.[12]|Options\.ini/);
  assert.match(profiles.cnc_generals_zero_hour_remastered.note,/Patch.*LAN list/);
  assert.equal(profiles.openkeeper.protocol,'mixed');
  assert.equal(profiles.openkeeper.ports,'7575-7578');
  assert.equal(profiles.soldat.localBasePort,40000);
  assert.equal(profiles.soldat.connectAddress,'127.0.0.1:40000');
  assert.equal(profiles.opensoldat.localBasePort,23073);
  const ids = new Set();
  for (const [id, game] of Object.entries(profiles)) {
    assert.ok(!ids.has(id)); ids.add(id);
    assert.ok(game.name && ['udp','tcp','mixed','directplay','ipxwrapper','native','native_room'].includes(game.protocol), id);
    assert.equal(game.support, 'tested', id);
    for (const mode of ['inGameSupport','dedicatedSupport']) if (game[mode]) assert.equal(game[mode], 'tested', id + ' ' + mode);
  }
  for (const [id, protocol, port] of [
    ['emulator_mesen','tcp','2000'], ['emulator_mesen_s','tcp','2000'],
    ['emulator_project64','tcp','6400'], ['emulator_dolphin','udp','2626'],
    ['emulator_kega_fusion','udp','5394'],
  ]) {
    assert.equal(profiles[id].protocol, protocol); assert.equal(profiles[id].ports, port);
    assert.equal(profiles[id].support, 'tested', id);
    assert.ok(defaultConfig.direct_game_executables[id].endsWith('.exe'));
  }
  assert.equal(defaultConfig.screen_mirror_upnp_enabled, false);
  // A profile removed from the UI must not leave a Rust module declaration
  // behind. Check source files as well as the dispatch table before building.
  const modulesRoot = path.join(root, 'src-tauri/src/games/profiles');
  const registry = fs.readFileSync(path.join(modulesRoot, 'mod.rs'), 'utf8');
  const modules = new Set([...registry.matchAll(/^pub mod (\w+);/gm)].map(m => m[1]));
  for (const name of modules) {
    assert.ok(fs.existsSync(path.join(modulesRoot, `${name}.rs`)) || fs.existsSync(path.join(modulesRoot, name, 'mod.rs')), `Missing Rust module: ${name}`);
  }
  for (const match of registry.matchAll(/(\w+)::PROFILE => Some\((\w+)::SPEC\)/g)) {
    assert.equal(match[1], match[2]);
    assert.ok(modules.has(match[1]), `Unregistered Rust module: ${match[1]}`);
  }
  const nativeDefaults = JSON.parse(fs.readFileSync(path.join(root, 'src-tauri/src/default_config.json'), 'utf8'));
  assert.deepEqual(JSON.parse(JSON.stringify(defaultConfig)), nativeDefaults, 'Frontend and native defaults differ');
  for (const retired of ['toca2', 'alpha_centauri', 'alpha_centauri_alien_crossfire', 'emulator_xemu', 'emulator_xenia', 'turok2']) {
    assert.ok(!profiles[retired] && !modules.has(retired), `Retired profile: ${retired}`);
    for (const config of [defaultConfig, nativeDefaults]) {
      for (const value of Object.values(config)) {
        if (value && typeof value === 'object') assert.ok(!Object.keys(value).some(key => key.split(':')[0] === retired), `Retired default: ${retired}`);
      }
    }
  }
  const ts = require('./typescript-api.cjs');
  const forumContext = { exports: {} };
  vm.createContext(forumContext);
  vm.runInContext(ts.transpileModule(fs.readFileSync(path.join(root, 'src/forum-help.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, forumContext);
  for (const [id, thread] of Object.entries({
    pcem: 'guide-pcem.827',
    emulator_mesen: 'guide-nintendo-nes.825',
    emulator_mesen_s: 'guide-nintendo-snes.826',
    emulator_project64: 'guide-nintendo-64.823',
    emulator_dolphin: 'guide-nintendo-gamecube-wii.824',
    emulator_kega_fusion: 'guide-sega-genesis-32x.828',
    terraria: 'guide-terraria.865',
    worms_world_party_remastered: 'guide-worms-world-party-remastered.866',
  })) {
    assert.equal(forumContext.exports.forumHelpUrl(id === 'pcem' ? 'pcem' : 'direct_game', id), `https://www.siljo-planet.net/thread/${thread}`);
  }
  console.log(`PASS: ${ids.size} game/emulator profiles; ${modules.size} Rust modules exist; retired profiles removed; forum guide links match; native ports and paths preserved.`);
}
