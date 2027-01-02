/* Actual catalog + actual Join functions; Windows/Tauri/game calls are mocked. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),ts=require('./typescript-api.cjs');
const {loadUi}=require('./audit-game-catalog.cjs');
const ui=loadUi(root), windows=Object.entries(ui.profiles).map(([key,g])=>({key,name:g.name,legacyName:g.legacyName,protocol:g.protocol,ipxKey:g.ipxLobbyKey}));
const dosSource=fs.readFileSync(path.join(root,'src-tauri/src/dosbox_profiles.rs'),'utf8');
const dosbox=[...dosSource.matchAll(/DosboxEmbeddedProfile\s*\{\s*key:\s*"([^"]+)",\s*name:\s*"([^"]+)",\s*ini:\s*r###"([\s\S]*?)"###/g)]
 .map(m=>({key:m[1],name:m[2],network_mode:m[3].match(/^NETWORK_MODE=(\w+)/m)?.[1]||'ipx'}));
const source=fs.readFileSync(path.join(root,'src/main.ts'),'utf8');
const moduleContext={exports:{}};vm.createContext(moduleContext);
vm.runInContext(ts.transpileModule(fs.readFileSync(path.join(root,'src/auto-join.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,moduleContext);
const resolveAutoJoin=moduleContext.exports.resolveAutoJoin;
const lookupRoomWithHostWait=moduleContext.exports.lookupRoomWithHostWait;
const base=extra=>({code:'AB12CD',source:'relay',app_mode:'direct_game',game_key:'',game_name:'Host room',network_mode:'',data_transport:'udp',direct_protocol:'',direct_ports:'',dedicated:null,relay_key:'si',relay_url:'wss://relay.invalid/pcem',...extra});
const result=room=>({code:'AB12CD',rooms:[room],warnings:[]});
let catalogChecks=0;
for(const game of windows){
 if(game.protocol==='native'||game.key==='custom')continue;
 const room=game.protocol==='ipxwrapper'?base({source:'web',app_mode:'web',game_key:game.ipxKey,network_mode:'portforward',relay_key:'',relay_url:''})
  :base({game_key:game.key,direct_protocol:game.protocol});
 const selected=resolveAutoJoin(result(room),'AB12CD',windows,dosbox);
 assert.equal(selected.profile,game.key);assert.equal(selected.mode,game.protocol==='ipxwrapper'?'ipxwrapper':'direct_game');catalogChecks++;
}
// IPXWrapper profiles use Web Lobby keys. Older GNH room codes must still resolve.
const ipxCatalog=windows.filter(game=>game.protocol==='ipxwrapper');
const ipxPorts=ipxCatalog.map(game=>ui.profiles[game.key].ipxLegacyPort);
assert.equal(new Set(ipxPorts).size,ipxCatalog.length,'Duplicate legacy IPX port');
assert.equal(new Set(ipxCatalog.map(game=>game.ipxKey)).size,ipxCatalog.length,'Duplicate IPX key');
assert.equal(ui.profiles.mageslayer.ipxLegacyPort,55229);
for(const [oldKey,current] of Object.entries({
  "lordsofmagic": "lords_magic_se",
  "starwarsracer": "star_wars_racer",
  "worms2": "worms2_plus",
  "stronghold_crusader": "stronghold_crusader_hd",
  "stronghold_crusader_extreme": "stronghold_crusader_extreme_hd",
  "carmageddon2": "carma2",
  "awayteam": "star_trek_away_team",
  "jedi_knight": "jedi_knight_df2",
  "carmageddon3": "carmageddon_tdr2000"
})){
 const game=ipxCatalog.find(item=>item.ipxKey===current);
 assert.ok(game,current);
 const oldRoom=base({source:'web',app_mode:'web',game_key:oldKey,network_mode:'portforward',relay_key:'',relay_url:''});
 const match=resolveAutoJoin(result(oldRoom),'AB12CD',windows,dosbox);
 assert.equal(match.profile,game.key);assert.equal(match.mode,'ipxwrapper');
}
for(const game of windows.filter(item => item.legacyName)){
 for(const label of [game.name,game.legacyName.toUpperCase()]){
  const oldRoom=base({game_name:label,direct_protocol:game.protocol});
  const match=resolveAutoJoin(result(oldRoom),'AB12CD',windows,dosbox);
  assert.equal(match.profile,game.key);assert.equal(match.name,game.name);
  assert.throws(()=>resolveAutoJoin(result({...oldRoom,game_key:'unknown-game'}),'AB12CD',windows,dosbox));
  assert.throws(()=>resolveAutoJoin(result({...oldRoom,game_name:label+' extra'}),'AB12CD',windows,dosbox));
 }
}
for(const game of dosbox){
 if(game.network_mode==='none')continue;
 const mode=game.network_mode==='nullmodem'?'direct':game.network_mode==='screenmirror'?'portforward':'ipx';
 const selected=resolveAutoJoin(result(base({source:'web',app_mode:'web',game_key:game.key,network_mode:mode})),'AB12CD',windows,dosbox);
 assert.equal(selected.profile,game.key);assert.equal(selected.mode,'dosbox');catalogChecks++;
}
const named = {code:'TERRARIA',rooms:[base({code:'TERRARIA',game_key:'terraria',direct_protocol:'tcp',direct_ports:'7777',dedicated:true})],warnings:[]};
assert.equal(resolveAutoJoin(named,' terraria ',windows,dosbox).profile,'terraria');
assert.throws(()=>resolveAutoJoin({...named,rooms:[{...named.rooms[0],game_key:'quake3'}]},'terraria',windows,dosbox),/Terraria HOST/);
assert.throws(()=>resolveAutoJoin({...named,code:'SOMENAME'},'SOMENAME',windows,dosbox));
assert.ok(catalogChecks>100,'catalog fixture was not loaded');
assert.equal(resolveAutoJoin(result(base({app_mode:'pcem',game_name:'Longbow2',network_mode:'ipx'})),'AB12CD',windows,dosbox).mode,'pcem');
const quake=base({game_key:'quake3',game_name:'HOST custom title',direct_protocol:'udp'});
assert.equal(resolveAutoJoin(result(quake),'AB12CD',windows,dosbox).profile,'quake3');
assert.equal(resolveAutoJoin(result(base({game_key:'',game_name:ui.profiles.quake3.name})),'AB12CD',windows,dosbox).profile,'quake3');
for(const bad of [base({game_key:'missing-new-game'}),base({code:'ZZ99ZZ',game_key:'quake3'}),base({game_key:'quake3',direct_ports:'7777; Start-Process bad'}),base({game_key:'quake3',direct_ports:'65536'}),base({game_key:'quake3',direct_ports:'8000-7000'}),base({game_key:'../../file.exe'})])
 assert.throws(()=>resolveAutoJoin(result(bad),'AB12CD',windows,dosbox));
assert.throws(()=>resolveAutoJoin({code:'AB12CD',rooms:[quake,quake],warnings:[]},'AB12CD',windows,dosbox),/more than one room/);
assert.throws(()=>resolveAutoJoin({code:'AB12CD',rooms:[],warnings:[]},'AB12CD',windows,dosbox),/No active HOST/);

const parsed=ts.createSourceFile('main.ts',source,ts.ScriptTarget.Latest,true);
const names=new Set(['retryCruisn','activeAppMode','autoJoinCatalogs','applyAutoJoinSelection','resolveJoinProfileFromCode','joinRoom','joinRoomWithProfileLookup',
 'matchedJoinRoom','detectedLocalDedicatedServer','profileUsesDedicatedToggle','useDedicatedServer','effectiveDirectPorts','configuredDirectPorts']);
const functions=parsed.statements.filter(n=>ts.isFunctionDeclaration(n)&&names.has(n.name?.text)).map(n=>n.getText(parsed)).join('\n');
assert.equal(parsed.statements.filter(n=>ts.isFunctionDeclaration(n)&&names.has(n.name?.text)).length,names.size);
const code=ts.transpileModule(functions,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
const clone=v=>JSON.parse(JSON.stringify(v));
function fixture({mode='direct_game',profile='quake3',reply=result(base({game_key:'morrowind_tes3mp',direct_protocol:ui.profiles.morrowind_tes3mp.protocol,direct_ports:ui.profiles.morrowind_tes3mp.ports})),lookupError=false,cancel=false,native=false,hostDelay=0,clockStep=0,localPorts=ui.profiles[profile].ports,localDedicated=false}={}){
 const paths={...clone(ui.defaultConfig.direct_game_executables),quake3:'D:\\Local\\quake3.exe',morrowind_tes3mp:'E:\\My TES3MP\\tes3mp.exe',atomic_bomberman:'D:\\Local\\BM95.EXE'};
 const config={app_mode:mode,direct_profile:profile,dosbox_profile:'whacky',direct_role:'host',room_code:'AB12CD',game_name:'Old title',relay_key:'si',relay_url:'wss://relay.invalid/pcem',udp_relay_host:'relay.invalid',udp_relay_port:3011,data_transport:'udp',network_mode:'both',
  direct_game_executables:paths,direct_game_arguments:{quake3:'my local args',morrowind_tes3mp:'my client args'},direct_iso_images:{quake3:'D:\\ISO\\local.iso'},direct_server_executables:{quake3:'D:\\Servers\\server.exe'},direct_server_arguments:{quake3:'my server args'},direct_use_dedicated_server:{quake3:false,'hexen2:join':localDedicated},direct_game_ports:{[`${profile}:join`]:localPorts},direct_add_hosts_entries:{quake3:true},direct_upnp_enabled:{quake3:false},chat_overlay_enabled:{atomic_bomberman:true},chat_overlay_nick:'Local name'};
 const el=new Proxy({},{get(t,k){return t[k]??=( {value:'',checked:false,disabled:false});}});
 el.appMode.value=mode;el.directProfile.value=profile;el.directRole.value='host';el.dosboxProfile.value='whacky';el.relayNode.value='si';el.roomCode.value='AB12CD';el.directGameExe.value=paths[profile]||'D:\\Local\\game.exe';el.launchDirectGame.checked=true;el.launchPcem.checked=false;
 el.directUdpPorts.value=localPorts;
 const calls=[],startedPorts=[],startedModes=[],direct=clone(ui.profiles);if(native)direct[profile].protocol='native';
 let elapsed=0; const sleeps=[];
 const context={config:clone(config),el,resolveAutoJoin,
  lookupRoomWithHostWait:(lookup,code,waiting)=>lookupRoomWithHostWait(lookup,code,waiting,{now:()=>elapsed,sleep:async ms=>{sleeps.push(ms);elapsed+=ms;}}),
  directProfiles:direct,dosboxProfiles:clone(dosbox),joinRoomBusy:false,sessionTransitioning:false,bridgeRunning:false,cruisnAttempt:null,pendingDirectLaunchRole:null,matchedDirectRoom:null,detectedDedicatedHost:null,lastDirectRole:'host',quakeMode:()=>'netquake',Promise,Error,console,
  relayCatalog:{nodes:{si:{key:'si',name:'Slovenia',ws_url:'wss://relay.invalid/pcem',host:'relay.invalid',udp_port:3011}}},
  getDirectProfile:id=>direct[id||el.directProfile.value],isWindowsGameMode:()=>['direct_game','ipxwrapper'].includes(el.appMode.value),
  formToConfig:()=>({...clone(context.config),app_mode:el.appMode.value,direct_profile:el.directProfile.value,dosbox_profile:el.dosboxProfile.value,direct_role:el.directRole.value,room_code:el.roomCode.value,direct_protocol:direct[el.directProfile.value].protocol,
   direct_udp_ports:context.config.direct_game_ports[`${el.directProfile.value}:${el.directRole.value}`]||direct[el.directProfile.value].ports}),
  configToForm:c=>{calls.push('select:'+c.app_mode+':'+c.direct_profile);el.appMode.value=c.app_mode;el.directProfile.value=c.direct_profile;el.dosboxProfile.value=c.dosbox_profile;el.directGameExe.value=c.direct_game_executables[c.direct_profile]||'';el.directRole.value=c.direct_role;el.roomCode.value=c.room_code;
   context.lastDirectRole=c.direct_role;el.directUdpPorts.value=context.configuredDirectPorts();},
  selectedRelayNode:()=>context.relayCatalog.nodes[el.relayNode.value],updateAppModeUi(){},refreshDosboxProfileUi(){},updateButtons(){},updateDirectProfileUi(){},resetDirectTransportReadiness(){},clearJoinedPcemRoom(){},
  saveDirectRoleFields(){},configuredGameArgumentsFor:()=>'',
  browseGameExe:async()=>{calls.push('browse');},
  invoke:async(name,args)=>{calls.push(name);if(name==='lookup_room_by_code'){if(lookupError)throw Error('offline');elapsed+=clockStep;return elapsed<hostDelay?{code:reply.code,rooms:[],warnings:[]}:reply;}return null;},
  showJoinRoomDialog:async()=>{calls.push('dialog');return cancel?null:'AB12CD';},
  withBusyOverlay:async(_,action)=>action(),
  resetBridgeForNewSession:async()=>{calls.push('reset');},
  prepareJoinedPcemRoom:code=>{calls.push('pcem-name:'+code);},
  setDirectRoleValue:role=>{el.directRole.value=role;context.lastDirectRole=role;el.directUdpPorts.value=context.configuredDirectPorts();},
  saveConfig:async()=>{context.config=context.formToConfig();calls.push('save');},
  startBridge:async()=>{calls.push('start:'+el.appMode.value+':'+el.directProfile.value);startedPorts.push(context.configuredDirectPorts());startedModes.push(context.useDedicatedServer());return {code:'AB12CD',relay_host:'relay.invalid',relay_port:2300};},
  startDosboxIpxSession:async()=>{calls.push('dosbox:'+el.dosboxProfile.value);return {code:'AB12CD',game_name:'DSJ',network_mode:'screenmirror',relay_host:'host.invalid',relay_port:55280,video_port:55281};},
  launchSelectedDosboxGame:async()=>{calls.push('dosbox-launch');},launchDirectPrograms:async()=>{calls.push('launch');},launchPcem:async()=>{calls.push('pcem-launch');},setStatus(){},log:message=>{calls.push('log:'+message);},
 };
 vm.createContext(context);vm.runInContext(code,context);
 return {context,calls,startedPorts,startedModes,initial:clone(config),sleeps,elapsed:()=>elapsed};
}
async function integration(){
 const maps=['direct_game_executables','direct_game_arguments','direct_game_ports','direct_iso_images','direct_server_executables','direct_server_arguments','direct_add_hosts_entries','direct_upnp_enabled','chat_overlay_enabled'];
 const x=fixture();await x.context.joinRoom();
 assert.equal(x.context.el.directProfile.value,'morrowind_tes3mp');assert.ok(x.calls.includes('start:direct_game:morrowind_tes3mp'));
 assert.equal(x.calls.filter(v=>v==='dialog').length,1);assert.equal(x.calls.filter(v=>v==='reset').length,1);
 assert.ok(x.calls.indexOf('lookup_room_by_code')<x.calls.indexOf('reset'));
 for(const name of maps)assert.deepEqual(clone(x.context.config[name]),x.initial[name],name+' changed');
 assert.equal(x.context.config.chat_overlay_nick,'Local name');assert.equal(x.context.joinRoomBusy,false);
 const same=fixture({reply:result(quake)});await same.context.joinRoom();assert.ok(!same.calls.some(v=>v.startsWith('select:')));assert.ok(same.calls.includes('start:direct_game:quake3'));
 assert.equal(same.calls.filter(v=>v==='lookup_room_by_code').length,1);assert.equal(same.sleeps.length,0);
 for(const profile of ['hexen2','quake3']){
  for(const [dedicated,localDedicated,ports] of [[true,false,'26901'],[false,true,'26900'],[null,true,'26901']]){
   const reply=result(base({game_key:'hexen2',direct_protocol:'udp',direct_ports:ports,dedicated}));
   const join=fixture({profile,localDedicated,reply});await join.context.joinRoom();
   assert.equal(join.context.el.directProfile.value,'hexen2');
   assert.deepEqual(join.startedPorts,[ports]);
   assert.deepEqual(join.startedModes,[dedicated??localDedicated]);
   assert.equal(join.context.config.direct_use_dedicated_server['hexen2:join'],localDedicated);
   assert.equal(join.calls.some(v=>v.startsWith('log:Room code AB12CD: HOST uses ')),dedicated!==null);
  }
 }
 for (const [id, game] of Object.entries(ui.profiles).filter(([id, game]) => game.editablePorts || id === 'custom')) {
  const hostPorts = id === 'custom' ? '54321,54324-54326' : '54321';
  const reply = result(base({ game_key: id, direct_protocol: game.protocol, direct_ports: hostPorts }));
  for (const profile of ['quake3', id]) {
   const join = fixture({ profile, reply, localPorts: '40002' });
   if (id === 'custom') join.context.el.launchDirectGame.checked = false;
   await join.context.joinRoom();
   assert.equal(join.context.el.directProfile.value, id);
   assert.equal(join.context.el.directUdpPorts.value, hostPorts);
   assert.deepEqual(join.startedPorts, [hostPorts]);
   assert.equal(join.calls.filter(v => v.startsWith('select:')).length, profile === id ? 0 : 1);
   for (const name of maps) assert.deepEqual(clone(join.context.config[name]), join.initial[name], name + ' changed');
  }
 }
 const namedReply={code:'TERRARIA',rooms:[base({code:'TERRARIA',game_key:'terraria',direct_protocol:'tcp',direct_ports:'7777',dedicated:true})],warnings:[]};
 const namedJoin=fixture({profile:'quake3',reply:namedReply});
 namedJoin.context.showJoinRoomDialog=async()=> 'TERRARIA';
 await namedJoin.context.joinRoom();
 assert.equal(namedJoin.context.el.directProfile.value,'terraria');
 assert.deepEqual(namedJoin.startedPorts,['7777']);
 assert.ok(namedJoin.calls.indexOf('lookup_room_by_code')<namedJoin.calls.indexOf('reset'));
 const noNamedHost=fixture({reply:{code:'TERRARIA',rooms:[],warnings:[]}});
 noNamedHost.context.showJoinRoomDialog=async()=> 'TERRARIA';
 await assert.rejects(noNamedHost.context.joinRoom(),/No active HOST/);
 assert.ok(!noNamedHost.calls.includes('reset'));
 const namedOffline=fixture({lookupError:true});namedOffline.context.showJoinRoomDialog=async()=> 'TERRARIA';
 await assert.rejects(namedOffline.context.joinRoom(),/selected relay/);assert.ok(!namedOffline.calls.includes('reset'));
 const legacyRoom = fixture({profile:'sin_gold',localPorts:'54322',reply:result(base({game_key:'sin_gold',direct_protocol:'udp'}))});
 await legacyRoom.context.joinRoom();
 assert.deepEqual(legacyRoom.startedPorts,['54322']);
 const legacySwitch = fixture({reply:result(base({game_key:'sin_gold',direct_protocol:'udp'}))});
 await legacySwitch.context.joinRoom();
 assert.deepEqual(legacySwitch.startedPorts,[ui.profiles.sin_gold.ports]);
 const fixedMismatch=fixture({profile:'sin_gold',reply:result({...quake,direct_ports:'54321'})});
 await assert.rejects(fixedMismatch.context.joinRoom(), /do not match HOST ports 54321/);
 assert.deepEqual(fixedMismatch.startedPorts,[]);
 console.log('PASS: Custom Auto and editable profiles use HOST ports with either initial selection; legacy and fixed-port rooms preserve their rules.');
 // Reproduce the user's UPDZHQ / N3GS4B sequence: JOIN performs a lookup,
 // then HOST registers five seconds later. Start only after real HOST metadata.
 for(const game of ['sin_reloaded','turok2_remastered']){
  const room=base({game_key:game,direct_protocol:ui.profiles[game].protocol,direct_ports:ui.profiles[game].ports});
  const delayed=fixture({hostDelay:5000,reply:result(room)});await delayed.context.joinRoom();
  assert.equal(delayed.context.el.directProfile.value,game);
  assert.equal(delayed.elapsed(),5000);assert.equal(delayed.calls.filter(v=>v==='lookup_room_by_code').length,6);
  assert.equal(delayed.calls.filter(v=>v==='reset').length,1);assert.ok(delayed.calls.includes('start:direct_game:'+game));
  assert.ok(delayed.calls.lastIndexOf('lookup_room_by_code')<delayed.calls.indexOf('reset'));
  assert.equal(delayed.calls.filter(v=>v.startsWith('log:HOST room ')).length,1);
  for(const name of maps)assert.deepEqual(clone(delayed.context.config[name]),delayed.initial[name]);
 }
 const ipxGame=windows.find(g=>g.key==='atomic_bomberman');
 const ipx=fixture({reply:result(base({source:'web',app_mode:'web',game_key:ipxGame.ipxKey,network_mode:'portforward'}))});await ipx.context.joinRoom();assert.equal(ipx.context.el.appMode.value,'ipxwrapper');assert.equal(ipx.context.el.directProfile.value,'atomic_bomberman');
 const dos=fixture({reply:result(base({source:'web',app_mode:'web',game_key:'deluxe_ski_jump_2',network_mode:'portforward'}))});await dos.context.joinRoom();assert.ok(dos.calls.includes('dosbox:deluxe_ski_jump_2'));assert.ok(dos.calls.includes('dosbox-launch'));
 const dd2=fixture({reply:result(base({source:'web',app_mode:'web',game_key:'dd2',network_mode:'ipx'}))});await dd2.context.joinRoom();assert.ok(dd2.calls.includes('dosbox:dd2'));assert.ok(dd2.calls.includes('dosbox-launch'));assert.deepEqual(clone(dd2.context.config.direct_game_executables),dd2.initial.direct_game_executables);
 const pcem=fixture({reply:result(base({app_mode:'pcem',network_mode:'ipx',game_name:'Longbow2'}))});await pcem.context.joinRoom();assert.equal(pcem.context.el.appMode.value,'pcem');assert.ok(pcem.calls.includes('pcem-name:AB12CD'));
 for(const [room,expectedCall]of [
  [base({source:'web',app_mode:'web',game_key:ipxGame.ipxKey,network_mode:'portforward'}),'start:ipxwrapper:atomic_bomberman'],
  [base({source:'web',app_mode:'web',game_key:'dd2',network_mode:'ipx'}),'dosbox:dd2'],
  [base({app_mode:'pcem',network_mode:'ipx',game_name:'Longbow2'}),'pcem-name:AB12CD'],
  [base({game_key:'emulator_mesen_s',direct_protocol:'tcp',direct_ports:'2000'}),'start:direct_game:emulator_mesen_s'],
  [base({game_key:'terraria',direct_protocol:'tcp',direct_ports:'7777',dedicated:true}),'start:direct_game:terraria'],
  [base({game_key:'worms_world_party_remastered',direct_protocol:'mixed',direct_ports:'17011,17012'}),'start:direct_game:worms_world_party_remastered'],
 ]){
  const delayed=fixture({hostDelay:5000,reply:result(room)});await delayed.context.joinRoom();
  assert.equal(delayed.elapsed(),5000);assert.ok(delayed.calls.includes(expectedCall),expectedCall);
  assert.equal(delayed.calls.filter(v=>v==='reset').length,1);assert.ok(delayed.calls.lastIndexOf('lookup_room_by_code')<delayed.calls.indexOf('reset'));
 }
 for(const f of [fixture({lookupError:true}),fixture({reply:{code:'AB12CD',rooms:[],warnings:[]}}),fixture({reply:result(base({game_key:'unknown-game'}))})]){
  await f.context.joinRoom();assert.ok(f.calls.includes('start:direct_game:quake3'));assert.ok(!f.calls.some(v=>v.startsWith('select:')));assert.equal(f.context.joinRoomBusy,false);
 }
 const absent=fixture({reply:{code:'AB12CD',rooms:[],warnings:[]}});await absent.context.joinRoom();
 assert.equal(absent.elapsed(),12000);assert.equal(absent.sleeps.length,12);assert.equal(absent.calls.filter(v=>v==='reset').length,1);
 const slow=fixture({clockStep:7000,reply:{code:'AB12CD',rooms:[],warnings:[]}});await slow.context.joinRoom();
 assert.equal(slow.calls.filter(v=>v==='lookup_room_by_code').length,2);assert.equal(slow.sleeps.length,1);
 for(const response of [result(base({code:'ZZ99ZZ',game_key:'quake3'})),{code:'AB12CD',rooms:[quake,quake],warnings:[]}]){
  const terminal=fixture({reply:response});await terminal.context.joinRoom();assert.equal(terminal.sleeps.length,0);
 }
 const cancelled=fixture({cancel:true});await cancelled.context.joinRoom();assert.ok(!cancelled.calls.includes('lookup_room_by_code'));assert.ok(!cancelled.calls.includes('reset'));
 const native=fixture({native:true});await native.context.joinRoom();assert.ok(native.calls.includes('launch'));assert.ok(!native.calls.includes('dialog'));assert.ok(!native.calls.includes('lookup_room_by_code'));
 const double=fixture();const one=double.context.joinRoom(),two=double.context.joinRoom();await Promise.all([one,two]);assert.equal(double.calls.filter(v=>v==='dialog').length,1);assert.equal(double.calls.filter(v=>v==='reset').length,1);
 assert.ok(!source.includes('id="autoJoinBtn"')&&!source.includes('id="autoJoinDialog"'),'unrequested button/dialog added');
 console.log(`PASS: ${catalogChecks} real profiles; five-second delayed HOST selects the correct SiN/Turok profile before any reset/join; bounded wait, immediate ready-room join, local settings, manual fallback, invalid/ambiguous metadata, cancel and double-click preserved.`);
}
integration().catch(error=>{console.error(error);process.exitCode=1;});
