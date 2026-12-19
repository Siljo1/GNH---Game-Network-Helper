'use strict';
const assert = require('node:assert/strict');
const { fixture, ui } = require('./check-game-additions.cjs');
const cases = [
  ['borderlands_pre_sequel', 'Borderlands - The Pre-Sequel', String.raw`D:\Games\Borderlands - The Pre-Sequel\Binaries\Win32\BorderlandsPreSequel.exe`, '261640/Borderlands_The_PreSequel', 'Borderlands:_The_Pre-Sequel'],
  ['borderlands', 'Borderlands (Classic)', String.raw`D:\Games\Borderlands\Binaries\Borderlands.exe`, '729040/Borderlands_Game_of_the_Year_Enhanced', 'Borderlands'],
  ['borderlands_2', 'Borderlands 2', String.raw`D:\Games\Borderlands 2\Binaries\Win32\Borderlands2.exe`, '49520/Borderlands_2', 'Borderlands_2'],
  ['borderlands_3', 'Borderlands 3', String.raw`D:\Games\Borderlands 3\OakGame\Binaries\Win64\Borderlands3.exe`, '397540/Borderlands_3', 'Borderlands_3']
];
(async () => {
  for (const [i, [id, title, exe, store, wiki]] of cases.entries()) {
    const ports = i === 3 ? '7777,8675,14001' : '7777,14001';
    const profile = ui.profiles[id];
    assert.equal(profile.name, title);
    assert.equal(profile.support, 'tested');
    assert.equal(profile.ports, ports);
    assert.equal(ui.defaultConfig.direct_game_executables[id], exe);
    assert.equal(ui.defaultConfig.direct_game_ports[id], ports);
    for (const role of ['host', 'join']) {
      const { context: c, el, calls } = fixture(id);
      c.setDirectRoleValue(role);
      c.updateDirectProfileUi();
      assert.equal(c.useDedicatedServer(id, role), false);
      assert.equal(c.directLocalBasePort(), 7777);
      assert.equal(el.directUdpPorts.disabled, true);
      assert.match(c.simpleDirectPlayerInstructions(id,profile,false), /LAN/);
      const cfg = c.formToConfig();
      assert.equal(cfg.direct_protocol, 'udp');
      assert.equal(cfg.direct_udp_ports, ports);
      assert.equal(cfg.direct_local_base_port, 7777);
      assert.equal(c.gameThumbUrl(id), 'https://www.siljo-planet.net/ab/public/assets/game_thumbs/gnh/Borderlands'+i+'.webp');
      assert.equal(c.assets.directStoreLinks[id].url, 'https://store.steampowered.com/app/'+store+'/');
      assert.equal(c.assets.pcGamingWikiUrls[id], 'https://www.pcgamingwiki.com/wiki/'+wiki);
      await c.launchDirectPrograms(role);
      assert.equal(calls.length, 1);
      const call = calls[0];
      assert.equal(call.method,'launch_captured_lan_program');
      assert.equal(call.args.path, exe);
      assert.equal(call.args.profile, id);
      assert.deepEqual(Array.from(call.args.args), []);
      assert.equal(call.args.gamePort, 14001);
      assert.equal(call.args.helperPort, 40140);
      el.directGameExe.value = String.raw`E:\Games\Custom Path\game.exe`;
      el.directGameArguments.value = '-windowed';
      await c.launchDirectPrograms(role);
      assert.equal(calls[1].args.path, el.directGameExe.value);
      assert.deepEqual(Array.from(calls[1].args.args), ['-windowed']);
    }
  }
  console.log('PASS: all four Borderlands profiles, both LAN roles, URLs, thumbnails, default and custom launches, port plans.');
})().catch(err => {console.error(err); process.exitCode = 1;});
