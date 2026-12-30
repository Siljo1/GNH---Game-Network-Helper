/* Exercise actual launch/config functions: Anniversary must use both Road Rash hooks. */
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..'), ts = require('./typescript-api.cjs');
const { loadUi } = require('./audit-game-catalog.cjs');
const ui = loadUi(root);
const captures = JSON.parse(fs.readFileSync(path.join(__dirname, 'tests/captured-native-ports.json'), 'utf8'));
for (const capture of captures) {
  const profile = ui.profiles[capture.profile];
  assert.equal(profile.protocol, capture.protocol, capture.profile);
  assert.equal(profile.ports, String(capture.port), capture.profile);
  assert.equal(profile.localBasePort, capture.port, capture.profile);
  assert.equal(profile.connectAddress, `127.0.0.1:${capture.port}`, capture.profile);
}
const expected = [
  ['road_rash_30th_anniversary', 'Road Rash 30th Anniversary Edition', 'RoadRash95.exe', 'roadrush30', 'udp', '6995,6996'],
  ['rise_of_the_triad_ludicrous', 'Rise Of The Triad Ludicrous Edition', 'RottEX.exe', 'rottle', 'udp', '5069'],
  ['sin_gold', 'Sin Gold', 'sin.exe', 'sing', 'udp', '27015'],
  ['sin_reloaded', 'SiN Reloaded', 'SiNReloaded.exe', 'sinr', 'udp', '28010'],
  ['blood_refreshed_supply', 'Blood - Refreshed Supply', 'BloodRefreshedSupply.exe', 'bloodrs', 'udp', '5069'],
  ['turok2_remastered', 'Turok 2 - Seeds of Evil', 'Turok2.exe', 'turok2', 'udp', '5069'],
  ['outlaws_remastered', 'Outlaws Plus Handful of Missions Remaster', 'OutlawsAHOM.exe', 'outlawsr', 'udp', '5069'],
];
const source = fs.readFileSync(path.join(root, 'src/main.ts'), 'utf8');
const parsed = ts.createSourceFile('main.ts', source, ts.ScriptTarget.Latest, true);
const names = new Set(['gameDescriptions', 'pcGamingWikiUrls', 'retailStoreLink', 'directStoreLinks', 'gameThumbBaseUrl', 'gameThumbAliases', 'directEngineModLinks', 'extraGameLinks']);
const declarations = parsed.statements.filter(n => ts.isVariableStatement(n) && n.declarationList.declarations.some(d => names.has(d.name.getText(parsed))));
const functionNames = new Set([
  'isRoadRashProfile', 'gameThumbUrl', 'getDirectProfile', 'effectiveDirectPorts', 'directLocalBasePort',
  'firstDirectPort', 'directConnectToken', 'directConnectPortToken', 'expandLaunchArgumentTokens',
  'simpleDirectPlayerInstructions', 'formToConfig', 'configToForm', 'useDedicatedServer', 'matchedJoinRoom',
  'directAutoLaunch', 'gameArgumentsConfigKey', 'defaultGameArgumentsForProfile', 'configuredGameArgumentsFor',
  'migrateLegacyMenuJoinArguments', 'profileUsesDedicatedToggle',
  'configuredDirectPorts', 'saveDirectRoleFields', 'setDirectRoleValue', 'parseWindowsArguments', 'launchDirectPrograms',
  'usesDirectPlayForcedConnectHook', 'usesLegacyDirectPlayIdentityHook', 'usesLegacyDirectPlayUdpIdentityHook',
  'hostRoom', 'markDirectTransportReady', 'startBridge', 'activeDirectSupport', 'updateDirectProfileUi', 'detectedLocalDedicatedServer', 'clearDetectedDedicatedHost',
]);
const functions = parsed.statements.filter(n => ts.isFunctionDeclaration(n) && functionNames.has(n.name?.text));
assert.equal(functions.length, functionNames.size);
const code = ts.transpileModule([...declarations, ...functions].map(n => n.getText(parsed)).join('\n') + '\nglobalThis.assets={gameDescriptions,pcGamingWikiUrls,directStoreLinks,directEngineModLinks,extraGameLinks};', { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
const autoJoinContext={exports:{}};vm.createContext(autoJoinContext);
vm.runInContext(ts.transpileModule(fs.readFileSync(path.join(root,'src/auto-join.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,autoJoinContext);
const crysisContext={exports:{}};vm.createContext(crysisContext);
vm.runInContext(ts.transpileModule(fs.readFileSync(path.join(root,'src/crysis-coop.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,crysisContext);
const clone = value => JSON.parse(JSON.stringify(value));
function fixture(id) {
  const el = new Proxy({}, { get(object, name) { return object[name] ??= { value: '', checked: false, disabled: false, options: [] }; } });
  const calls = [];
  const context = {
    window: { dispatchEvent() {} }, Event,
    crysisCoopArguments: crysisContext.exports.crysisCoopArguments,
    normalizeJoinCode:autoJoinContext.exports.normalizeJoinCode,
    el, config: clone(ui.defaultConfig), directProfiles: clone(ui.profiles), defaultConfig: clone(ui.defaultConfig),
    relayCatalogLoaded: false, relayCatalog: { nodes: {} }, chatOverlayProfiles: new Set(), upnpOffProfiles: new Set(),
    // TypeScript 6 emits strict JS; mirror the app's declared profile state.
    lastDirectProfile: ui.defaultConfig.direct_profile,
    lastDirectIpProfile: ui.defaultConfig.direct_profile,
    lastIpxWrapperProfile: Object.keys(ui.profiles).find(key => ui.profiles[key].protocol === 'ipxwrapper'),
    lastDirectRole: 'host', matchedDirectRoom: null, detectedDedicatedHost: null, dosboxProfiles: [], Promise, console,
    isWindowsGameMode: () => true, activeAppMode: () => 'direct_game',
    normalizeSpecialProfileArguments() {}, profileUsesDedicatedToggle: () => true,
    launchDirectExecutable: async (...args) => { calls.push({ method: 'plain', args }); },
    invoke: async (method, args) => {
      calls.push({ method, args });
      if(method==='resolve_rvgl_launch')return {path:'D:\\Games\\Re-volt RVGL\\packs\\rvgl_win64\\rvgl.exe',args:['-basepath','D:\\Games\\Re-volt RVGL','-prefpath','D:\\Games\\Re-volt RVGL\\save','-packlist','default']};
      return method === 'prepare_captured_game_launch'
        ? args.profile === 'alien_nations' ? 'D:\\Games\\Alien Nations\\AN.exe' : args.profile === 'crysis' ? 'D:\\Games\\Crysis\\Bin32\\Crysis.exe' : args.profile === 'delta_force_bhd_coop' ? 'D:\\Games\\Delta Force Black Hawk Down\\Coop\\' + (args.host ? 'Jointops_64Hz.exe' : 'Jointops.exe') : args.path
        : '';
    }, log() {},
    updateLoggingUi() {}, isEmulatorProfile: value => value.startsWith('emulator_'),
    saveConfig: async () => { context.config = context.formToConfig(); },
    bridgeRunning: false, setStatus() {}, updateButtons() {}, syncChatOverlay: async () => {},
    refreshGameInfo() {}, refreshAutomaticQuakeMode() {},
    quakeModeForConfig: () => 'netquake', windowsModeForProfile: p => p.protocol === 'ipxwrapper' ? 'ipxwrapper' : 'direct_game',
    populateDirectProfileOptions: selected => { el.directProfile.value = selected; },
    quakeMode: () => el.quakeMode.value || 'netquake',
  };
  vm.createContext(context); vm.runInContext(code, context);
  context.configToForm({ ...context.config, direct_profile: id, direct_role: 'host',
    direct_udp_ports: ui.profiles[id].ports, app_mode: 'direct_game' });
  return { context, el, calls };
}
async function check() {
  for (const id of ['red_alert3', 'cnc_generals_zero_hour_remastered']) {
    for (const role of ['host', 'join']) {
      const { context, el, calls } = fixture(id);
      context.setDirectRoleValue(role);
      el.launchDirectGame.checked = false;
      await assert.rejects(context.startBridge(), /automatic/i);
      assert.equal(calls.length, 0);
      el.launchDirectGame.checked = true;
      await context.startBridge();
      assert.equal(calls[0].method, 'start_bridge');
      assert.equal(calls[0].args.cfg.direct_role, role);
      assert.equal(calls[0].args.cfg.direct_profile, id);
      assert.equal(calls[0].args.cfg.direct_game_executables[id], el.directGameExe.value);
      context.pendingDirectReady = new Set();
      assert.equal(context.markDirectTransportReady('Direct IP UDP tunnel registered'), true);
      await context.launchDirectPrograms(role);
      assert.equal(calls.length, 2);
      if (id === 'red_alert3') {
        assert.equal(calls[1].method, 'launch_ra3_game');
        assert.equal(calls[1].args.host, role === 'host');
      } else {
        assert.equal(calls[1].method, 'launch_zhr_game');
        assert.ok(calls[1].args.path.endsWith('ZeroHourRemastered64.exe'));
        assert.equal(calls[1].args.host,role==='host');
        assert.equal(calls[0].args.cfg.direct_upnp_enabled[id],false);
      }
    }
  }
  // G-Force JOIN prepares the patched files during bridge setup, before auto-launch.
  const gforce = fixture('gforce');
  gforce.context.setDirectRoleValue('join');
  await gforce.context.startBridge();
  assert.deepEqual(gforce.calls.map(call => call.method), ['join_gforce', 'start_bridge']);
  assert.equal(gforce.calls[0].args.path, gforce.el.directGameExe.value);

  // The GNH code must not depend on OpenKeeper having opened the game ports.
  for (const suffix of ['.bat', '-GNH.exe']) for (const confirm of [true, false]) {
    const { context, el, calls } = fixture('openkeeper');
    el.directGameExe.value = el.directGameExe.value.replace(/\.bat$/i, suffix);
    el.launchDirectGame.checked = true;
    Object.assign(context, {
      joinRoomBusy: false, sessionTransitioning: false, pendingDirectLaunchRole: null,
      pendingDirectReady: new Set(), generateRoomCode: () => 'ABCDEF',
      resetBridgeForNewSession: async () => {}, resetDirectTransportReadiness: () => {},
      showHostRoomDialog: async code => {
        assert.equal(code, 'ABCDEF');
        assert.equal(calls.length, 0);
        return confirm;
      }
    });
    await context.hostRoom();
    assert.deepEqual(calls.map(call => call.method), confirm ? ['start_bridge'] : []);
    if (!confirm) continue;
    assert.equal(calls[0].args.cfg.room_code, 'ABCDEF');
    assert.equal(context.pendingDirectLaunchRole, 'host');
    assert.equal(context.markDirectTransportReady('Direct IP UDP tunnel registered'), false);
    assert.equal(context.markDirectTransportReady('Direct TCP helper transport connected'), true);
    await context.launchDirectPrograms('host');
    assert.deepEqual(calls.map(call => call.method), ['start_bridge', 'openkeeper_host_ready', 'plain']);
    assert.ok(calls[2].args[0].endsWith('OpenKeeper' + suffix));
  }
  const x = fixture('sin_gold');
  const additions=[
   ['bmw_m3_challenge','mixed','34297,34298,34347',55010,'BMWM3'],
   ['zero_ad','udp','20595',0,'0AD'],['juiced','udp','8666,8667',55011,'Juiced'],
   ['fear2','udp','27888',55012,'Fear2'],['daikatana','udp','27992',55013,'Daikatana'],
   ['delta_force_bhd','udp','17479,21575',55014,'DeltaForceBHD'],['midnight_club2','udp','9741',55015,'MidnightClub2'],
   ['toca_race_driver2','udp','10975,10976',55016,'TocaRD2'],['toca_race_driver3','udp','3658,40777',55017,'TocaRD3'],
   ['vampire_redemption','directplay','2300-2400,27960',0,'Vampire'],
  ];
  for(const [id,protocol,ports,route,thumb] of additions){
   const profile=ui.profiles[id];assert.equal(profile.protocol,protocol);assert.equal(profile.ports,ports);
   assert.equal(x.context.gameThumbUrl(id),`https://www.siljo-planet.net/ab/public/assets/game_thumbs/gnh/${thumb}.webp`);
   assert.ok(x.context.assets.gameDescriptions[id].length>60);
   assert.ok(ui.defaultConfig.direct_game_executables[id].endsWith('.exe'));
   for(const role of ['host','join']){
    const f=fixture(id);f.context.setDirectRoleValue(role);await f.context.launchDirectPrograms(role);
    if(id==='zero_ad') {
     assert.equal(f.context.directLocalBasePort(),20595);
     assert.equal(f.context.directConnectToken('join'),'127.0.0.1:20595');
     assert.equal(f.context.formToConfig().direct_local_base_port,20595);
    }
    assert.equal(f.calls.length,1,id+' '+role);
    assert.equal(f.calls[0].method,route?'launch_ut2004_join_program':protocol==='directplay'?'launch_legacy_directplay_join_program':'plain');
    if(route){assert.equal(f.calls[0].args.gamePort,route);assert.equal(f.calls[0].args.hostMode,role==='host');assert.equal(f.calls[0].args.routeLabel,profile.name);}
   }
  }
  const capturedAdditions = [
    ['timeshift', 'TimeShift\\bin', 'TimeShift.exe', 'TimeShift', 'udp', '7777', 40000, 55024],
    ['darkwood', 'Darkwood', 'Darkwood.exe', 'Darkwood', 'mixed', '7777,7778', 7777, 0],
    ['delta_force_bhd_coop', 'Delta Force Black Hawk Down\\Coop', 'Jointops_64Hz.exe', 'DeltaForceBHD', 'udp', '32768', 40000, 55023],
    ['cultures2', 'Cultures 2', 'Cultures2.exe', 'Cultures2', 'udp', '2302-2400', 40000, 55019],
    ['alien_nations', 'Alien Nations', 'Alien Nations - Launcher.exe', 'AlienNations', 'directplay', '2300-2400', 2300, 0],
    ['gforce', 'G-force', 'Gforce.exe', 'Gforce', 'udp', '44139', 40000, 0],
    ['hidden_dangerous2', 'Hidden and Dangerous 2', 'HD2_SabreSquadron.exe', 'Had2', 'udp', '2302,31567-31570', 40000, 55020],
    ['amnesia_dark_descent', 'Amnesia - The Dark Descent', 'Amnesia_coop.exe', 'Amnesia', 'udp', '27960', 27960, 0],
    ['jericho', 'Clive Barkers Jericho\\bin', 'Jericho.exe', 'Jericho', 'udp', '28100,28199', 40000, 55021],
    ['crysis', 'Crysis', 'CrysisCoop.exe', 'Crysis', 'tcp', '64288', 64288, 0],
  ];
  for (const [id, folder, exe, thumb, protocol, ports, helper, route] of capturedAdditions) {
    const profile=ui.profiles[id], selected=`D:\\Games\\${folder}\\${exe}`;
    assert.equal(profile.protocol,protocol,id);assert.equal(profile.ports,ports,id);
    assert.equal(profile.support,'tested',id);
    assert.equal(ui.defaultConfig.direct_game_executables[id],selected,id);
    assert.equal(x.context.gameThumbUrl(id),`https://www.siljo-planet.net/ab/public/assets/game_thumbs/gnh/${thumb}.webp`,id);
    assert.ok(x.context.assets.gameDescriptions[id].length>60,id);
    assert.ok(x.context.assets.pcGamingWikiUrls[id].startsWith('https://www.pcgamingwiki.com/wiki/'),id);
    for (const role of ['host','join']) {
      const f=fixture(id);f.context.setDirectRoleValue(role);
      assert.equal(f.context.directLocalBasePort(),helper,id);
      const saved=f.context.formToConfig();
      await f.context.launchDirectPrograms(role);
      const launch=f.calls.at(-1), prepared=['alien_nations','crysis','delta_force_bhd_coop'].includes(id) || (id === 'gforce' && role === 'host');
      assert.equal(f.calls.length,prepared?2:1,id+' '+role);
      assert.equal(launch.method,route?'launch_ut2004_join_program':protocol==='directplay'?'launch_legacy_directplay_join_program':'plain',id);
      const launchedPath=launch.method==='plain'?launch.args[0]:launch.args.path;
      assert.equal(launchedPath,id==='alien_nations'?'D:\\Games\\Alien Nations\\AN.exe':id==='crysis'?'D:\\Games\\Crysis\\Bin32\\Crysis.exe':id==='delta_force_bhd_coop'&&role==='join'?'D:\\Games\\Delta Force Black Hawk Down\\Coop\\Jointops.exe':selected,id);
      assert.equal(saved.direct_game_executables[id],selected,id+' selected launcher stays saved');
      if(prepared) {
        assert.equal(f.calls[0].method,'prepare_captured_game_launch');
        assert.equal(f.calls[0].args.host,role==='host');
        assert.equal(f.calls[0].args.helperPort,helper);
      }
      if(route) {
        assert.equal(launch.args.gamePort,route);assert.equal(launch.args.helperPort,helper);
        assert.equal(launch.args.hostMode,role==='host');assert.equal(launch.args.routeLabel,profile.name);
      }
      if(id==='alien_nations') {
        assert.equal(launch.args.forceAllTcp,true);assert.equal(launch.args.redirectUdp,true);
        assert.equal(launch.args.processWideConnectFallback,true);
      }
      if(id==='crysis') {
        const args=Array.from(launch.args[2]);
        for(const [name,value] of [['-mod','Coop'],['+coop_relay_enable','1'],['+coop_direct','0'],['+coop_cloud','0'],['+coop_relay',`ws://127.0.0.1:${role==='host'?64287:64289}/`]]) {
          assert.equal(args[args.indexOf(name)+1],value);assert.equal(args.filter(arg=>arg===name).length,1);
        }
        assert.ok(args.includes('-dx9'));assert.equal(args.includes('+sv_port'),role==='host');
        assert.equal(f.context.directConnectToken('join'),'127.0.0.1:64288');
        assert.ok(f.context.simpleDirectPlayerInstructions(id,profile,false).includes('co-op code'));
      }
      if(['cultures2','hidden_dangerous2'].includes(id)) assert.equal(f.context.directConnectToken('join'), '127.0.0.1');
      if(id==='delta_force_bhd_coop') assert.equal(x.context.assets.directStoreLinks[id].url,x.context.assets.directStoreLinks.delta_force_bhd.url);
      if(id==='amnesia_dark_descent') assert.equal(f.context.directConnectToken('join'),'127.0.0.1:27960');
    }
  }
  for(const role of ['host','join']) {
    const f=fixture('skyrim_together_reborn');f.context.setDirectRoleValue(role);
    await f.context.launchDirectPrograms(role);
    const launches=f.calls.filter(c=>c.method==='plain');
    assert.equal(launches.length,role==='host'?2:1);
    assert.match(launches.at(-1).args[0],/SkyrimTogether\.exe$/);
    if(role==='host'){
      assert.match(launches[0].args[0],/SkyrimTogetherServer\.exe$/);
      const waited=f.calls.findIndex(c=>c.method==='wait_for_udp_ports');
      assert.ok(waited>0 && waited<f.calls.length-1,'server readiness before client');
      assert.deepEqual(Array.from(f.calls[waited].args.ports),[10578]);
    }
    assert.equal(f.context.directConnectToken(role),role==='host'?'127.0.0.1:10578':'127.0.0.1:40000');
    assert.ok(f.context.simpleDirectPlayerInstructions('skyrim_together_reborn',ui.profiles.skyrim_together_reborn,true).includes('Together menu'));
  }
  for(const [id,thumb]of [['timeshift','TimeShift'],['darkwood','Darkwood'],['skyrim_together_reborn','Skyrim']]){
    assert.equal(ui.profiles[id].support,'tested');
    assert.ok(x.context.assets.directEngineModLinks[id].url.startsWith('https://'));
    assert.equal(x.context.gameThumbUrl(id),`https://www.siljo-planet.net/ab/public/assets/game_thumbs/gnh/${thumb}.webp`);
    assert.ok(ui.defaultConfig.direct_game_executables[id].endsWith('.exe'));
    assert.equal(ui.defaultConfig.direct_game_arguments[id+':host'],'');
    assert.equal(ui.defaultConfig.direct_game_arguments[id+':join'],'');
  }
  for (const id of ['alien_nations','gforce','amnesia_dark_descent','jericho','crysis','delta_force_bhd_coop']) {
    assert.match(x.context.assets.directEngineModLinks[id].url,/^https:\/\/(github\.com|www\.moddb\.com)\//,id);
  }
  for(const [id,key,port,thumb] of [['dark_angael','dark_angael',55273,'Dark_Angael'],['kknd2_krossfire','kknd2',55274,'kknd2'],['hidden_dangerous','had',55275,'had']]){
   const profile=ui.profiles[id];assert.equal(profile.protocol,'ipxwrapper');assert.equal(profile.ipxLobbyKey,key);
   assert.equal(profile.ipxLegacyPort,port);assert.equal(x.context.gameThumbUrl(id),`https://www.siljo-planet.net/ab/public/assets/game_thumbs/${thumb}.webp`);
  }

  for (const [id, folder, exe, thumb, protocol, ports] of expected) {
    const profile = ui.profiles[id];
    assert.equal(ui.defaultConfig.direct_game_executables[id], `D:\\Games\\${folder}\\${exe}`);
    assert.equal(profile.protocol, protocol); assert.equal(profile.ports, ports); assert.equal(profile.support, 'tested');
    assert.equal(x.context.gameThumbUrl(id), `https://www.siljo-planet.net/ab/public/assets/game_thumbs/gnh/${thumb}.webp`);
    assert.ok(x.context.assets.gameDescriptions[id].length > 60);
    assert.ok(x.context.assets.pcGamingWikiUrls[id].startsWith('https://www.pcgamingwiki.com/wiki/'));
    assert.ok(x.context.assets.directStoreLinks[id].url.startsWith('https://www.gog.com/en/game/'));
    for (const role of ['host', 'join']) {
      const f = fixture(id); await f.context.launchDirectPrograms(role);
      if (id === 'road_rash_30th_anniversary') {
        assert.equal(f.calls.length, 1); assert.equal(f.calls[0].method, 'launch_ut2004_join_program');
        assert.equal(f.calls[0].args.gamePort, 6995); assert.equal(f.calls[0].args.helperPort, 40000);
        assert.equal(f.calls[0].args.hostMode, role === 'host');
        assert.equal(f.calls[0].args.routeLabel, profile.name);
      } else if (role === 'join') {
        assert.equal(f.calls[0].method, 'launch_captured_lan_program');
        assert.equal(f.calls[0].args.profile, id);
        assert.equal(f.calls[0].args.gamePort, Number(ports));
        assert.equal(f.calls[0].args.helperPort, Number(ports));
      } else assert.equal(f.calls[0].method, 'plain');
    }
    if (id !== 'road_rash_30th_anniversary') {
      const f = fixture(id);
      assert.equal(f.context.directConnectToken('join'), `127.0.0.1:${ports}`);
      assert.equal(profile.localBasePort, Number(ports));
      assert.equal(profile.connectAddress, `127.0.0.1:${ports}`);
      f.el.directUdpPorts.value = '54321';
      const saved = f.context.formToConfig(); assert.equal(saved.direct_udp_ports, '54321');
      assert.equal(f.context.directConnectToken('join'), `127.0.0.1:${ports}`);
      assert.equal(saved.captured_lan_defaults_v1, true);
      if (id === 'sin_gold') assert.ok(f.context.simpleDirectPlayerInstructions(id, profile, false).includes('LAN lobby/server browser'));
      if (id === 'turok2_remastered') assert.ok(f.context.simpleDirectPlayerInstructions(id, profile, false).includes('UDP 54321'));
      f.el.directUdpPorts.value = ''; f.context.configToForm(saved); assert.equal(f.el.directUdpPorts.value, '54321');
      f.context.configToForm({ ...saved, direct_game_ports: {}, direct_udp_ports: '54322' });
      assert.equal(f.el.directUdpPorts.value, '54322');
      assert.equal(f.el.directGameExe.value, ui.defaultConfig.direct_game_executables[id]);
      await f.context.launchDirectPrograms('join');
      assert.equal(f.calls[0].method, 'launch_captured_lan_program');
      assert.equal(f.calls[0].args.gamePort, 54322);
      assert.equal(f.calls[0].args.helperPort, Number(ports));
    }
  }
  const terrariaId = 'terraria';
  const wormsId = 'worms_world_party_remastered';
  for (const [id, protocol, ports, exe, thumb, store, wiki] of [
    [terrariaId, 'tcp', '7777', 'Terraria.exe', 'Terraria', 'terraria', 'Terraria'],
    [wormsId, 'mixed', '17011,17012', 'w2.exe', 'WormsWPR', 'worms_world_party_remastered', 'Worms_World_Party_Remastered'],
  ]) {
    const profile = ui.profiles[id];
    assert.equal(profile.protocol, protocol);
    assert.equal(profile.ports, ports);
    assert.equal(profile.support, 'tested');
    assert.equal(x.context.gameThumbUrl(id), `https://www.siljo-planet.net/ab/public/assets/game_thumbs/gnh/${thumb}.webp`);
    assert.equal(x.context.assets.directStoreLinks[id].url, `https://www.gog.com/en/game/${store}`);
    assert.equal(x.context.assets.pcGamingWikiUrls[id], `https://www.pcgamingwiki.com/wiki/${wiki}`);
    for (const role of ['host', 'join']) {
      const f = fixture(id);
      // Exercise in-game Terraria hosting independently of the imported HOST
      // default; the dedicated launch is checked separately below.
      if (id === terrariaId) f.context.config.direct_use_dedicated_server[`${id}:host`] = false;
      await f.context.launchDirectPrograms(role);
      assert.equal(f.calls.length, 1);
      if (id === wormsId) {
        assert.equal(f.calls[0].method, 'launch_worms_remastered');
        assert.equal(path.win32.basename(f.calls[0].args.path), exe);
        assert.equal(f.calls[0].args.host, role === 'host');
      } else {
        assert.equal(f.calls[0].method, 'plain');
        assert.equal(path.win32.basename(f.calls[0].args[0]), exe);
        assert.equal(f.calls[0].args[1], 'Game');
      }
    }
  }
  const terraria = fixture(terrariaId);
  assert.equal(terraria.context.useDedicatedServer(terrariaId, 'host'), true);
  assert.equal(path.win32.basename(terraria.el.directServerExe.value), 'TerrariaServer.exe');
  terraria.context.config.direct_use_dedicated_server[terrariaId] = true;
  terraria.context.configToForm({ ...terraria.context.config, direct_profile: terrariaId, app_mode: 'direct_game' });
  terraria.el.directServerExe.value = 'D:\\Games\\Terraria\\TerrariaServer.exe';
  assert.equal(terraria.context.directConnectToken('join'), '127.0.0.1:7777');
  await terraria.context.launchDirectPrograms('host');
  assert.deepEqual(clone(terraria.calls.map(call => call.args.slice(0, 3))), [
    [terraria.el.directServerExe.value, 'Dedicated server', ['-config', 'serverconfig.txt', '-port', '7777']],
    [terraria.el.directGameExe.value, 'Game', []],
  ]);
  terraria.calls.length = 0;
  await terraria.context.launchDirectPrograms('join');
  assert.deepEqual(terraria.calls.map(call => call.args[1]), ['Game']);
  assert.deepEqual(clone(terraria.calls[0].args[2]), ['-join', '127.0.0.1', '-port', '7777']);
  const runningHost = fixture(terrariaId);
  runningHost.el.roomCode.value = 'LOCAL1';
  runningHost.el.directServerExe.value = 'D:\\Games\\Terraria\\TerrariaServer.exe';
  runningHost.context.config.direct_use_dedicated_server[`${terrariaId}:host`] = false;
  const invokeHost = runningHost.context.invoke;
  runningHost.context.invoke = async (method, args) => {
    await invokeHost(method, args);
    if (method === 'detect_dedicated_server') return true;
    return null;
  };
  await runningHost.context.startBridge();
  assert.equal(runningHost.calls[0].method, 'detect_dedicated_server');
  assert.equal(runningHost.calls[0].args.ports, '7777');
  assert.equal(runningHost.calls[0].args.targetIp, '127.0.0.1');
  assert.deepEqual(clone(runningHost.calls[0].args.knownImages), ['TerrariaServer.exe']);
  assert.equal(runningHost.calls[1].args.cfg.direct_use_dedicated_server[`${terrariaId}:host`], true);
  assert.equal(runningHost.context.config.direct_use_dedicated_server[`${terrariaId}:host`], false);
  assert.equal(runningHost.el.useDedicatedServer.checked, true);
  await runningHost.context.launchDirectPrograms('host');
  assert.deepEqual(runningHost.calls.filter(call => call.method === 'plain').map(call => call.args[1]), ['Game']);
  runningHost.context.clearDetectedDedicatedHost();
  assert.equal(runningHost.el.useDedicatedServer.checked, false);

  const hexenHost = fixture('hexen2');
  hexenHost.el.roomCode.value = 'LOCAL2';
  hexenHost.context.config.direct_use_dedicated_server['hexen2:host'] = false;
  hexenHost.el.directGameArguments.value = '-window';
  hexenHost.context.invoke = async (method, args) => {
    hexenHost.calls.push({ method, args });
    return method === 'detect_dedicated_server';
  };
  await hexenHost.context.startBridge();
  assert.equal(hexenHost.calls[0].args.ports, '26901');
  assert.equal(hexenHost.calls[1].args.cfg.direct_udp_ports, '26901');
  assert.equal(hexenHost.context.config.direct_game_arguments['hexen2:ingame:host'], '-window');
  hexenHost.context.clearDetectedDedicatedHost();
  assert.equal(hexenHost.el.directUdpPorts.value, '26900');
  assert.equal(hexenHost.el.directGameArguments.value, '-window');

  const dedicatedJoin = fixture('quake3');
  const savedJoin = { ...dedicatedJoin.context.defaultConfig, direct_role: 'join', direct_profile: 'quake3',
    app_mode: 'direct_game', room_code: 'JOIN01', direct_use_dedicated_server: { 'quake3:join': false },
    direct_game_arguments: { quake3: '', 'quake3:ingame:join': '-window' } };
  dedicatedJoin.context.config = savedJoin;
  dedicatedJoin.context.configToForm(savedJoin);
  assert.equal(dedicatedJoin.el.useDedicatedServer.checked, false);
  dedicatedJoin.context.matchedDirectRoom = { profileId: 'quake3', roomCode: 'JOIN01', dedicated: true, ports: '27960' };
  dedicatedJoin.el.directGameArguments.value = dedicatedJoin.context.configuredGameArgumentsFor();
  dedicatedJoin.context.updateDirectProfileUi();
  assert.equal(dedicatedJoin.el.useDedicatedServer.checked, true);
  assert.equal(dedicatedJoin.el.dedicatedRoomModeHint.textContent, 'This room uses a dedicated server.');
  await dedicatedJoin.context.launchDirectPrograms('join');
  assert.deepEqual(clone(dedicatedJoin.calls[0].args[2]), ['+connect', '127.0.0.1:40000']);
  assert.equal(dedicatedJoin.context.formToConfig().direct_use_dedicated_server['quake3:join'], false);
  assert.equal(dedicatedJoin.context.formToConfig().direct_game_arguments['quake3:ingame:join'], '-window');
  dedicatedJoin.context.config.direct_game_arguments['quake3:dedicated:join'] = '-windowed +connect {connect}';
  assert.equal(dedicatedJoin.context.configuredGameArgumentsFor(), '-windowed +connect {connect}');
  dedicatedJoin.context.matchedDirectRoom.dedicated = false;
  dedicatedJoin.context.config.direct_use_dedicated_server['quake3:join'] = true;
  assert.equal(dedicatedJoin.context.useDedicatedServer(), false);
  assert.equal(dedicatedJoin.context.configuredGameArgumentsFor(), '-window');
  dedicatedJoin.context.matchedDirectRoom.dedicated = null;
  assert.equal(dedicatedJoin.context.useDedicatedServer(), true);
  const worms = fixture(wormsId);
  assert.equal(worms.context.formToConfig().direct_udp_ports, '17011,17012');
  assert.match(worms.context.simpleDirectPlayerInstructions(wormsId, ui.profiles[wormsId], false), /Local Network/);
  assert.equal(ui.profiles.atomic_bomberman_remake_2, undefined);
  // Both original roles must still arm the same hook after adding the new ID.
  for (const role of ['host', 'join']) {
    const f = fixture('road_rash'); await f.context.launchDirectPrograms(role);
    assert.equal(f.calls[0].method, 'launch_ut2004_join_program');
    assert.equal(f.calls[0].args.gamePort, 6995); assert.equal(f.calls[0].args.hostMode, role === 'host');
  }
  const unchanged = fixture('quake3'); unchanged.el.directUdpPorts.value = '54321';
  assert.equal(unchanged.context.formToConfig().direct_udp_ports, '27960');
  for (const role of ['host', 'join']) {
    const custom = fixture('custom');
    custom.context.setDirectRoleValue(role);
    custom.el.directUdpPorts.value = ' 12345,12350-12352 ';
    const saved = custom.context.formToConfig();
    assert.equal(saved.direct_protocol, 'mixed');
    assert.equal(saved.direct_udp_ports, '12345,12350-12352');
    custom.context.configToForm(saved);
    assert.equal(custom.el.directUdpPorts.value, saved.direct_udp_ports);
    custom.context.configToForm({ ...saved, direct_profile: 'custom_tcp' });
    assert.equal(custom.el.directProfile.value, 'custom');
    assert.equal(custom.el.directUdpPorts.value, saved.direct_udp_ports);
  }
  for (const [id, port] of [
    ['sin_reloaded', '28010'],
    ['rise_of_the_triad_ludicrous', '5069'],
    ['outlaws_remastered', '5069'],
  ]) {
    const game = fixture(id);
    const cfg = { ...game.context.config, direct_profile: id, direct_role: 'join', app_mode: 'direct_game',
      direct_udp_ports: port, direct_game_arguments: {
        [id]: `connect 127.0.0.1:${port}`,
        [`${id}:join`]: 'connect {connect}',
        [`${id}:host`]: '-windowed',
        'sin_gold:join': '+connect {connect}',
      } };
    assert.equal(game.context.migrateLegacyMenuJoinArguments(cfg), true);
    assert.deepEqual(clone(cfg.direct_game_arguments), {
      [`${id}:host`]: '-windowed',
      'sin_gold:join': '+connect {connect}',
    });
    game.context.configToForm(cfg);
    assert.match(game.context.simpleDirectPlayerInstructions(id, ui.profiles[id], false), /LAN lobby/);
    await game.context.launchDirectPrograms('join');
    assert.equal(game.calls[0].method, 'launch_captured_lan_program');
    assert.equal(game.calls[0].args.helperPort, Number(port));
    assert.deepEqual(clone(game.calls[0].args.args), []);
    game.context.setDirectRoleValue('host');
    assert.equal(game.el.directGameArguments.value, '-windowed');
    cfg.direct_game_arguments[`${id}:join`] = '-custom';
    assert.equal(game.context.migrateLegacyMenuJoinArguments(cfg), false);
    assert.equal(cfg.direct_game_arguments[`${id}:join`], '-custom');
  }
  const sinGold = fixture('sin_gold');
  sinGold.context.configToForm({ ...sinGold.context.config, direct_profile: 'sin_gold', direct_role: 'join',
    app_mode: 'direct_game', direct_udp_ports: '27015', direct_game_arguments: { sin_gold: 'connect 127.0.0.1:27015' } });
  await sinGold.context.launchDirectPrograms('join');
  assert.deepEqual(clone(sinGold.calls[0].args.args), ['+connect', '127.0.0.1:27015']);
  for (const id of ['blood_refreshed_supply', 'turok2_remastered']) {
    const game = fixture(id);
    game.context.setDirectRoleValue('join');
    assert.equal(game.el.directGameArguments.value, '');
  }
  const roles = fixture('sin_gold');
  roles.context.configToForm({ ...roles.context.config, direct_profile: 'sin_gold', direct_role: 'host',
    direct_udp_ports: '27015', app_mode: 'direct_game', direct_game_arguments: { sin_gold: '-windowed connect 127.0.0.1:27015' } });
  assert.equal(roles.el.directGameArguments.value, '-windowed');
  roles.el.launchDirectGame.checked = false;
  roles.el.directUdpPorts.value = '54321';
  roles.context.setDirectRoleValue('join');
  assert.equal(roles.el.directGameArguments.value, '-windowed connect 127.0.0.1:27015');
  assert.equal(roles.el.launchDirectGame.checked, true);
  assert.equal(roles.el.directUdpPorts.value, '27015');
  roles.el.directGameArguments.value = '';
  roles.el.directUdpPorts.value = '54322';
  const savedRoles = roles.context.formToConfig();
  roles.context.configToForm(savedRoles);
  assert.equal(roles.el.directGameArguments.value, '');
  assert.equal(roles.el.directUdpPorts.value, '54322');
  roles.el.roomCode.value = 'TEST01';
  roles.context.matchedDirectRoom = { profileId: 'sin_gold', roomCode: 'TEST01', dedicated: false, ports: '54323' };
  roles.el.directUdpPorts.value = roles.context.configuredDirectPorts();
  await roles.context.startBridge();
  assert.equal(roles.calls.at(-1).args.cfg.direct_udp_ports, '54323');
  assert.equal(roles.context.config.direct_game_ports['sin_gold:join'], '54322');
  roles.context.setDirectRoleValue('host');
  assert.equal(roles.el.directGameArguments.value, '-windowed');
  assert.equal(roles.el.launchDirectGame.checked, false);
  assert.equal(roles.el.directUdpPorts.value, '54321');
  const dedicated = fixture('custom');
  for (const [id, profile] of Object.entries(ui.profiles)) {
    const cfg = { ...dedicated.context.defaultConfig, direct_profile: id, direct_role: 'join', app_mode: 'direct_game',
      direct_udp_ports: profile.ports, direct_use_dedicated_server: { [`${id}:join`]: true, [`${id}:host`]: false } };
    dedicated.context.configToForm(cfg);
    dedicated.context.updateDirectProfileUi();
    const inGameOnly = profile.protocol === 'native_room' || Boolean(profile.inGameHostOnly);
    assert.equal(dedicated.el.dedicatedServerField.hidden, inGameOnly, id);
    assert.equal(dedicated.el.useDedicatedServerField.hidden, inGameOnly, id);
    assert.equal(dedicated.el.useDedicatedServer.checked, !inGameOnly, id);
    assert.equal(dedicated.el.dedicatedServerProgramRow.hidden, true, id);
    dedicated.context.setDirectRoleValue('host');
    dedicated.context.updateDirectProfileUi();
    assert.equal(dedicated.el.useDedicatedServer.checked, false, id);
  }
  console.log('PASS: HOST/JOIN settings; listening dedicated server reuse; dedicated JOIN applies room mode; Terraria, Worms, Atomic, Road Rash and lobby routing.');
}
module.exports = { fixture, ui };
if (require.main === module) check().catch(error => { console.error(error); process.exitCode = 1; });
