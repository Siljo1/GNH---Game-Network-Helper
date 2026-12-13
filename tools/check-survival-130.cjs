/* Test real catalog, saved role settings, launches and the scoped loader link. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {fixture,ui}=require('./check-game-additions.cjs');
const ts=require('./typescript-api.cjs');
const cases=[
 ['subnautica_nitrox','Subnautica',String.raw`D:\Games\Subnautica\Subnautica_Nitrox\Nitrox.Launcher.exe`,11000,'Subnautica','264710/Subnautica','Subnautica','https://github.com/SubnauticaNitrox/Nitrox'],
 ['the_long_dark','The Long Dark',String.raw`D:\Games\TheLongDark\tld.exe`,37855,'TheLongDark','305620/The_Long_Dark','The_Long_Dark','https://github.com/RED1cat/SkyCoopInstaller'],
];
(async()=>{
 for(const [id,title,exe,port,thumb,store,wiki,mod] of cases){
  const p=ui.profiles[id];assert.equal(p.name,title);assert.equal(p.protocol,'udp');assert.equal(p.support,'tested');
  assert.equal(p.ports,String(port));assert.equal(ui.defaultConfig.direct_game_executables[id],exe);
  assert.equal(ui.defaultConfig.direct_game_ports[id],String(port));assert.equal(ui.defaultConfig.direct_upnp_enabled[id],false);
  for(const role of ['host','join']){
   const f=fixture(id);f.context.setDirectRoleValue(role);f.context.updateDirectProfileUi();
   assert.equal(f.context.directLocalBasePort(),port);assert.equal(f.context.directConnectToken('join'),`127.0.0.1:${port}`);
   assert.equal(f.el.directGameArguments.value,'');assert.equal(f.context.simpleDirectPlayerInstructions(id,p,false),p.note);
   const config=f.context.formToConfig();assert.equal(config.direct_protocol,'udp');assert.equal(config.direct_udp_ports,String(port));assert.equal(config.direct_local_base_port,port);
   f.context.config.direct_use_dedicated_server={[id]:true,[`${id}:${role}`]:true};
   assert.equal(f.context.useDedicatedServer(id,role),false);assert.equal(f.el.useDedicatedServerField.hidden,true);
   await f.context.launchDirectPrograms(role);
   assert.equal(f.calls.length,1);assert.equal(f.calls[0].method,'plain');assert.equal(f.calls[0].args[0],exe);assert.deepEqual(Array.from(f.calls[0].args[2]),[]);
   assert.equal(f.context.gameThumbUrl(id),`https://www.siljo-planet.net/ab/public/assets/game_thumbs/gnh/${thumb}.webp`);
   assert.equal(f.context.assets.directStoreLinks[id].label,'Steam');assert.equal(f.context.assets.directStoreLinks[id].url,`https://store.steampowered.com/app/${store}/`);
   assert.equal(f.context.assets.pcGamingWikiUrls[id],`https://www.pcgamingwiki.com/wiki/${wiki}`);assert.equal(f.context.assets.directEngineModLinks[id].url,mod);
  }
 }
 assert.equal(ui.profiles.stardew_valley.support,'tested');
 const source=fs.readFileSync(path.join(__dirname,'../src/main.ts'),'utf8');const ast=ts.createSourceFile('main.ts',source,ts.ScriptTarget.Latest,true);
 const setter=ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='setMelonLoaderButton');assert(setter);
 const listener=ast.statements.find(n=>ts.isExpressionStatement(n)&&n.getText(ast).startsWith('el.melonloaderBtn.addEventListener('));assert(listener);
 let mode=true,handler;const calls=[];
 const el={melonloaderBtn:{hidden:true,addEventListener:(event,fn)=>{assert.equal(event,'click');handler=fn;}},directProfile:{value:'the_long_dark'}};
 const context={el,isWindowsGameMode:()=>mode,invoke:async(method,args)=>calls.push({method,args}),log:()=>{}};vm.createContext(context);
 vm.runInContext(ts.transpileModule(setter.getText(ast)+'\n'+listener.getText(ast),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,context);
 for(const id of ['the_long_dark','subnautica_nitrox','prey_2017_coop','stardew_valley','']){
  context.setMelonLoaderButton(id);assert.equal(el.melonloaderBtn.hidden,id!=='the_long_dark');
 }
 context.setMelonLoaderButton('the_long_dark');await handler();assert.equal(calls.length,1);assert.equal(calls[0].method,'open_external_url');assert.equal(calls[0].args.url,'https://github.com/LavaGang/MelonLoader');
 mode=false;context.setMelonLoaderButton('the_long_dark');assert.equal(el.melonloaderBtn.hidden,true);await handler();assert.equal(calls.length,1);
 mode=true;el.directProfile.value='prey_2017_coop';await handler();assert.equal(calls.length,1);
 console.log('PASS: independent Subnautica/Sky Co-op paths and UDP ports; manual HOST/JOIN launches preserve worlds and binaries; stale dedicated flags ignored; supplied links/thumbs; scoped MelonLoader button; confirmed Stardew status.');
})().catch(error=>{console.error(error);process.exitCode=1;});
