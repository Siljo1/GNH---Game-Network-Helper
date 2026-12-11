/* Exercise the real catalog, saved role settings and launch dispatch. */
const assert = require('node:assert/strict');
const { fixture, ui } = require('./check-game-additions.cjs');
const id = 'stardew_valley';
const executable = String.raw`D:\Games\Stardew Valley\Stardew Valley.exe`;

(async () => {
  const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
  const ts = require('./typescript-api.cjs');
  const forum = { exports: {} }; vm.createContext(forum);
  vm.runInContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/forum-help.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, forum);
  assert.equal(forum.exports.forumHelpUrl('direct_game', id), 'https://www.siljo-planet.net/thread/guide-stardew-valley.920');
  const profile = ui.profiles[id];
  assert.equal(profile.name, 'Stardew Valley');
  assert.equal(profile.support, 'tested', 'Maintainer-confirmed shared play and paired 0.7.129 counters');
  assert.equal(profile.protocol, 'udp');
  assert.equal(profile.ports, '24642');
  assert.equal(ui.defaultConfig.direct_game_executables[id], executable);
  assert.equal(ui.defaultConfig.direct_game_ports[id], '24642');
  assert.equal(ui.defaultConfig.direct_upnp_enabled[id], false);

  for (const role of ['host', 'join']) {
    const f = fixture(id);
    f.context.setDirectRoleValue(role);
    f.context.updateDirectProfileUi();
    assert.equal(f.context.directLocalBasePort(), 24642);
    assert.equal(f.context.directConnectToken('join'), '127.0.0.1:24642');
    assert.equal(f.el.directGameArguments.value, '');
    assert.equal(f.context.simpleDirectPlayerInstructions(id, profile, false), profile.note);
    const saved = f.context.formToConfig();
    assert.equal(saved.direct_protocol, 'udp');
    assert.equal(saved.direct_udp_ports, '24642');
    assert.equal(saved.direct_local_base_port, 24642);
    // A leftover dedicated-server flag cannot turn the farm client into a server.
    f.context.config.direct_use_dedicated_server = { [id]: true, [`${id}:${role}`]: true };
    assert.equal(f.context.useDedicatedServer(id, role), false);
    assert.equal(f.el.useDedicatedServerField.hidden, true);
    await f.context.launchDirectPrograms(role);
    assert.equal(f.calls.length, 1, 'Launch the game directly without game-file patching or route injection');
    assert.equal(f.calls[0].method, 'plain');
    assert.equal(f.calls[0].args[0], executable);
    assert.deepEqual(Array.from(f.calls[0].args[2]), []);
    assert.equal(f.context.gameThumbUrl(id), 'https://www.siljo-planet.net/ab/public/assets/game_thumbs/gnh/Stardew_Valley.webp');
    assert.equal(f.context.assets.directStoreLinks[id].label, 'GOG');
    assert.equal(f.context.assets.directStoreLinks[id].url, 'https://www.gog.com/en/game/stardew_valley');
    assert.equal(f.context.assets.pcGamingWikiUrls[id], 'https://www.pcgamingwiki.com/wiki/Stardew_Valley');
    assert.equal(f.context.assets.directEngineModLinks[id], undefined);
  }
  console.log('PASS: Stardew HOST/JOIN use native UDP 24642 on localhost, preserve the selected executable, disable dedicated hosting, launch without injected arguments or patches, and expose the supplied store/wiki/thumbnail.');
})().catch(error => { console.error(error); process.exitCode = 1; });
