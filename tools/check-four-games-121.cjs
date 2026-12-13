/* Exercise the actual new profiles, role/config transitions and launch dispatch. */
const assert = require('node:assert/strict');
const { fixture, ui } = require('./check-game-additions.cjs');
const cases = [
  ['penumbra_overture', 'Penumbra: Overture', String.raw`D:\Games\Penumbra Collection\Overture\overture.exe`, '7777', 40000, 'overture', 'Penumbra:_Overture', 'the_penumbra_collection', 'https://github.com/QuasiInteractive/penumbra-overture-coop'],
  ['thief2_metal_age', 'Thief 2 - The Metal Age', String.raw`D:\Games\Thief 2 - The Metal Age\Thief2MP.exe`, '5198', 40000, 'thief2', 'Thief_II:_The_Metal_Age', 'thief_2_the_metal_age', 'https://github.com/Xanfre/T2Fix'],
  ['gothic_coop', 'Gothic', String.raw`D:\Games\Gothic\system\GothicMod.exe`, '1234', 1234, 'gothic1', 'Gothic', 'gothic', 'https://github.com/Gothic-Workshop/GothicCoop'],
  ['gothic2_coop', 'Gothic 2', String.raw`D:\Games\Gothic 2 Gold\system\Gothic2.exe`, '1234', 1234, 'gothic2', 'Gothic_II', 'gothic_2_gold_edition', 'https://github.com/Gothic-Workshop/GothicCoop'],
];
(async () => {
  for (const [id, title, exe, ports, base, thumb, wiki, store, mod] of cases) {
    const p = ui.profiles[id]; assert(p, id);
    assert.equal(p.name, title); assert.equal(p.protocol, 'udp'); assert.equal(p.ports, ports);
    assert.equal(p.localBasePort, base); assert.equal(p.support, 'tested'); assert.equal(p.inGameHostOnly, true);
    assert.equal(ui.defaultConfig.direct_game_executables[id], exe); assert.equal(ui.defaultConfig.direct_game_ports[id], ports);
    assert.equal(ui.defaultConfig.direct_upnp_enabled[id], false);
    for (const role of ['host', 'join']) {
      const f = fixture(id); f.context.setDirectRoleValue(role); f.context.updateDirectProfileUi();
      assert.equal(f.context.useDedicatedServer(), false); assert.equal(f.el.useDedicatedServerField.hidden, true);
      assert.equal(f.el.directGameArguments.value, ''); assert.equal(f.context.directLocalBasePort(), base);
      const config = f.context.formToConfig(); assert.equal(config.direct_udp_ports, ports); assert.equal(config.direct_local_base_port, base);
      assert.equal(f.context.simpleDirectPlayerInstructions(id, p, false), p.note);
      // A stale dedicated-room hint cannot turn a campaign executable into a headless server.
      f.context.config.direct_use_dedicated_server = { [id]: true, [`${id}:${role}`]: true };
      assert.equal(f.context.useDedicatedServer(id, role), false);
      await f.context.launchDirectPrograms(role);
      if (id === 'penumbra_overture') {
        assert.equal(f.calls.length, 2); assert.equal(f.calls[0].method, 'prepare_captured_game_launch');
        assert.equal(f.calls[0].args.profile, id); assert.equal(f.calls[0].args.host, role === 'host');
        assert.equal(f.calls[0].args.helperPort, base); assert.equal(f.calls[1].method, 'plain');
      } else if (id === 'thief2_metal_age') {
        assert.equal(f.calls.length, 1); const c = f.calls[0]; assert.equal(c.method, 'launch_ut2004_join_program');
        assert.equal(c.args.routeLabel, title); assert.equal(c.args.gamePort, 55027); assert.equal(c.args.helperPort, 40000);
        assert.equal(c.args.hostMode, role === 'host'); assert.equal(c.args.path, exe);
      } else {
        assert.equal(f.calls.length, 1); assert.equal(f.calls[0].method, 'plain'); assert.equal(f.calls[0].args[0], exe);
        assert.equal(f.context.directConnectToken('join'), '127.0.0.1:1234');
      }
      assert.equal(f.context.gameThumbUrl(id), `https://www.siljo-planet.net/ab/public/assets/game_thumbs/gnh/${thumb}.webp`);
      assert.equal(f.context.assets.directStoreLinks[id].url, `https://www.gog.com/en/game/${store}`);
      assert.equal(f.context.assets.directEngineModLinks[id].url, mod);
      assert.equal(f.context.assets.pcGamingWikiUrls[id], `https://www.pcgamingwiki.com/wiki/${wiki}`);
    }
  }
  console.log('PASS: four tested profiles, independent paths/ports, role persistence, loopback endpoints, mod/store/wiki/thumbnails, Penumbra config preparation and isolated Thief DP8 launches.');
})().catch(error => { console.error(error); process.exitCode = 1; });
