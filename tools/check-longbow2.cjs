/* Exercise actual profile/launch code and the opt-in click handler. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {fixture,ui}=require('./check-game-additions.cjs');
const root=path.resolve(__dirname,'..'),ts=require(path.join(root,'node_modules/typescript'));
const source=fs.readFileSync(path.join(root,'src/main.ts'),'utf8');
(async()=>{
 const p=ui.profiles.longbow2;assert.equal(p.name,"Jane's Longbow 2");assert.equal(p.support,'tested');assert.equal(p.protocol,'mixed');assert.equal(p.ports,'26210');assert.equal(p.inGameHostOnly,true);
 assert.equal(ui.defaultConfig.direct_game_executables.longbow2,String.raw`D:\Games\Longbow2\Longbow2x64.exe`);
 for(const role of ['host','join']){
  const f=fixture('longbow2');f.context.setDirectRoleValue(role);f.context.updateDirectProfileUi();
  f.context.config.direct_use_dedicated_server={longbow2:true,[`longbow2:${role}`]:true};
  assert.equal(f.context.useDedicatedServer(),false);assert.equal(f.context.directConnectToken(role),'127.0.0.1:26210');
  await f.context.launchDirectPrograms(role);assert.equal(f.calls.length,1);assert.equal(f.calls[0].method,'launch_ut2004_join_program');
  assert.equal(f.calls[0].args.gamePort,26210);assert.equal(f.calls[0].args.helperPort,40000);assert.equal(f.calls[0].args.hostMode,role==='host');
  assert.equal(f.context.assets.directStoreLinks.longbow2.label,'Retail');assert.equal(f.context.assets.directStoreLinks.longbow2.url,'');
  assert.equal(f.context.assets.directEngineModLinks.longbow2.url,'https://github.com/amalahama/Longbow2x64-Release');
  assert.equal(f.context.assets.pcGamingWikiUrls.longbow2,'https://www.pcgamingwiki.com/wiki/Jane%27s_Longbow_2');
  assert.equal(f.context.gameThumbUrl('longbow2'),'https://www.siljo-planet.net/ab/public/assets/game_thumbs/gnh/longbow2.webp');
 }
 const tree=ts.createSourceFile('main.ts',source,ts.ScriptTarget.Latest,true);
 const listener=tree.statements.find(n=>ts.isExpressionStatement(n)&&n.getText(tree).startsWith('el.longbow2PatchBtn.addEventListener('));assert(listener);
 const calls=[],pending=[];let click;
 const context={el:{directProfile:{value:'longbow2'},directGameExe:{value:ui.defaultConfig.direct_game_executables.longbow2},longbow2PatchBtn:{addEventListener:(name,fn)=>{assert.equal(name,'click');click=fn;}}},bridgeRunning:true,sessionTransitioning:false,log(){},invoke:async(method,args)=>{calls.push({method,args});return 'patched';},withBusyOverlay:(text,fn)=>{const p=fn();pending.push(p);return p;}};
 vm.createContext(context);vm.runInContext(ts.transpileModule(listener.getText(tree),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,context);
 click();assert.equal(calls.length,0);context.bridgeRunning=false;context.sessionTransitioning=true;click();assert.equal(calls.length,0);
 context.sessionTransitioning=false;context.el.directProfile.value='prey_2017_coop';click();assert.equal(calls.length,0);
 context.el.directProfile.value='longbow2';click();await Promise.all(pending);assert.equal(calls.length,1);assert.equal(calls[0].method,'patch_longbow2');assert.equal(calls[0].args.path,ui.defaultConfig.direct_game_executables.longbow2);
 const native=fs.readFileSync(path.join(root,'src-tauri/src/main.rs'),'utf8');assert.equal((native.match(/longbow2_patch::apply\(/g)||[]).length,1);
 assert(source.includes('>Patch</button>'));
 assert(!source.includes('>Patch low ping</button>'));
 assert(native.includes('games::route_contract::validate_helper_port_range(ports.len(), bind_ports, helper_port)?'));
 assert(native.includes('games::profiles::longbow2::tcp_join_listener_port(native_game_adapter, port)'));
 assert(native.includes('async fn patch_longbow2('));assert(native.includes('longbow2::ensure_closed(&executable)'));
 assert(fs.readFileSync(path.join(root,'src/forum-help.ts'),'utf8').includes('\"longbow2\": \"/thread/guide-jane-s-longbow-2.906\"'));
 assert(source.includes('el.longbow2PatchBtn.hidden = profileId !== "longbow2"'));
 assert(native.includes('longbow2::host_target(std::path::Path::new(path),port)'));assert(native.includes('diag.observe(true,payload)'));assert(native.includes('diag.observe(false,&payload)'));
 console.log('PASS: Longbow native TCP+UDP 26210 / helper 40000 tested profile; retail button only; exact paths, mod/wiki/thumb; in-game HOST/JOIN launches never patch; opt-in click blocks active sessions and other profiles; owned-listener/ping diagnostics wired.');
})().catch(error=>{console.error(error);process.exitCode=1;});
