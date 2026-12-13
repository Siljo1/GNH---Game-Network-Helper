/* Run the actual profile, role/config, launch and game-info functions. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { fixture, ui } = require('./check-game-additions.cjs');
const root = path.resolve(__dirname, '..');
const ts = require('./typescript-api.cjs');
const id = 'prey_2017_coop';
const profile = ui.profiles[id];
const exe = String.raw`D:\Games\Prey\Chairloader\ChairManager.exe`;

(async () => {
  assert.equal(profile.name, 'Prey (2017)');
  assert.equal(profile.protocol, 'udp');
  assert.equal(profile.ports, '27015');
  assert.equal(profile.localBasePort, 40000);
  assert.equal(profile.connectAddress, '127.0.0.1:40000');
  assert.equal(profile.support, 'tested');
  assert.equal(profile.tunnelReady, true);
  assert.equal(profile.inGameHostOnly, true);
  assert.equal(ui.defaultConfig.direct_game_executables[id], exe);
  assert.equal(ui.defaultConfig.direct_game_ports[id], '27015');
  assert.equal(ui.defaultConfig.direct_upnp_enabled[id], false);

  for (const role of ['host', 'join']) {
    const f = fixture(id);
    f.context.setDirectRoleValue(role);
    f.context.updateDirectProfileUi();
    assert.equal(f.context.useDedicatedServer(), false);
    assert.equal(f.el.useDedicatedServerField.hidden, true);
    assert.equal(f.el.dedicatedServerProgramRow.hidden, true);
    assert.equal(f.el.directGameArguments.value, '');
    assert.equal(f.context.directLocalBasePort(), 40000);
    assert.equal(f.context.directConnectToken(role), role === 'host' ? '127.0.0.1:27015' : '127.0.0.1:40000');
    const config = f.context.formToConfig();
    assert.equal(config.direct_udp_ports, '27015');
    assert.equal(config.direct_local_base_port, 40000);
    await f.context.launchDirectPrograms(role);
    assert.equal(f.calls.length, 1, 'one plain game launch, with no route hook or mod patch');
    assert.equal(f.calls[0].method, 'plain');
    assert.equal(f.calls[0].args[0], exe);
    assert.deepEqual(Array.from(f.calls[0].args[2]), []);
    assert.match(f.context.simpleDirectPlayerInstructions(id, profile, false), /Direct IPv4.*127\.0\.0\.1.*40000/);

    // A generic saved checkbox or stale room annotation cannot start a second
    // Prey process as a fictitious dedicated server.
    f.context.config.direct_use_dedicated_server = { [id]: true, [`${id}:${role}`]: true };
    f.el.roomCode.value = 'PREY01';
    f.context.matchedDirectRoom = { profileId: id, roomCode: 'PREY01', dedicated: true };
    f.context.detectedDedicatedHost = { profileId: id, roomCode: 'PREY01' };
    f.el.directServerExe.value = exe;
    f.calls.length = 0;
    assert.equal(f.context.useDedicatedServer(id, role), false);
    await f.context.launchDirectPrograms(role);
    assert.equal(f.calls.length, 1);
    assert.equal(f.calls[0].method, 'plain');
  }

  const f = fixture(id);
  f.el.directGameArguments.value = '-test-host';
  f.context.setDirectRoleValue('join');
  assert.equal(f.el.directGameArguments.value, '');
  f.el.directGameArguments.value = '-test-join';
  f.context.setDirectRoleValue('host');
  assert.equal(f.el.directGameArguments.value, '-test-host');
  const saved = f.context.formToConfig();
  assert.equal(saved.direct_game_arguments[`${id}:join`], '-test-join');
  assert.equal(saved.direct_game_arguments[`${id}:host`], '-test-host');
  assert.equal(f.context.gameThumbUrl(id), 'https://www.siljo-planet.net/ab/public/assets/game_thumbs/gnh/prey.webp');
  assert.equal(f.context.assets.directStoreLinks[id].url, 'https://www.gog.com/en/game/prey');
  assert.equal(f.context.assets.directEngineModLinks[id].url, 'https://github.com/x0rp01s0n/prey-coop/releases/tag/v0.2.3-protocol247');
  assert.equal(f.context.assets.pcGamingWikiUrls[id], 'https://www.pcgamingwiki.com/wiki/Prey_(2017)');

  // Exercise the real footer refresh and click handler, including changing
  // games/modes so Chairloader never leaks into another game's card.
  const source = fs.readFileSync(path.join(root, 'src/main.ts'), 'utf8');
  const ast = ts.createSourceFile('main.ts', source, ts.ScriptTarget.Latest, true);
  const names = new Set(['setMelonLoaderButton', 'setExtraGameLinkButton', 'setEngineModButton', 'refreshGameInfo']);
  const functions = ast.statements.filter(n => ts.isFunctionDeclaration(n) && names.has(n.name?.text));
  const click = ast.statements.find(n => ts.isExpressionStatement(n)
    && n.getText(ast).startsWith('el.chairloaderBtn.addEventListener('));
  assert.equal(functions.length, names.size);
  assert.ok(click);
  let handler;
  for (const name of ['engineModBtn', 'chairloaderBtn', 'pcGamingWikiBtn']) f.el[name].dataset = {};
  f.el.chairloaderBtn.addEventListener = (_, callback) => { handler = callback; };
  Object.assign(f.context, {
    refreshGameHelp() {}, setDosboxGameVisualSizing() {}, setStoreButton() {}, setServerListButton() {},
    refreshGameVisual() {}, emulatorDescriptions: {}, directEngineModLinks: f.context.assets.directEngineModLinks,
    extraGameLinks: f.context.assets.extraGameLinks,
    shortProfileDescription: id => f.context.assets.gameDescriptions[id],
    gameProtocolLabel: profile => profile.protocol, pcGamingWikiUrl: id => f.context.assets.pcGamingWikiUrls[id],
    dosboxReferenceLabel: () => 'PCGamingWiki ↗', gameStoreLinkForDirect: id => f.context.assets.directStoreLinks[id],
  });
  vm.runInContext(ts.transpileModule([...functions, click].map(n => n.getText(ast)).join('\n'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText, f.context);
  f.context.refreshGameInfo();
  assert.equal(f.el.chairloaderBtn.hidden, false);
  assert.equal(f.el.extraGameLinkBtn.hidden, true);
  assert.equal(f.el.engineModBtn.dataset.url, f.context.assets.directEngineModLinks[id].url);
  f.calls.length = 0;
  await handler();
  assert.equal(f.calls[0].method, 'open_external_url');
  assert.equal(f.calls[0].args.url, 'https://github.com/thelivingdiamond/Chairloader');
  f.el.directProfile.value = 'terraria';
  f.context.refreshGameInfo();
  assert.equal(f.el.chairloaderBtn.hidden, true);
  f.calls.length = 0;
  await handler();
  assert.equal(f.calls.length, 0);
  f.el.directProfile.value = id;
  f.context.refreshGameInfo();
  f.context.activeAppMode = () => 'pcem';
  f.context.refreshGameInfo();
  assert.equal(f.el.chairloaderBtn.hidden, true);
  f.el.chairloaderBtn.hidden = false;
  f.context.setEngineModButton(null);
  assert.equal(f.el.chairloaderBtn.hidden, true);

  console.log('PASS Prey IPv4 UDP profile; role settings and plain launches; no dedicated mode even with stale config; links/thumb; scoped Chairloader footer and click.');
})().catch(error => { console.error(error); process.exitCode = 1; });
