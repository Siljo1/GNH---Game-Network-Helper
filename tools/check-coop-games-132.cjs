'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {fixture,ui}=require('./check-game-additions.cjs');
const ts=require('./typescript-api.cjs');
const cruiseWiki="https://en.wikipedia.org/wiki/Cruis%27n_USA";
const cases=[
 ["house_of_the_dead_2", "The House of the Dead 2", "udp", "27015", 27015, "D:\\Games\\hotd2re\\hotd2.exe", "houseofthedead", "Retail", "https://github.com/GitFist/hotd2-re"],
 ["mega_man_x", "Mega Man X", "udp", "7777", 7777, "D:\\Games\\MegaManXSNES\\MegaManXSNESRecomp.exe", "megamanx", "Retail", "https://github.com/mstan/MegaManXSNESRecomp"],
 ["jazzpunk", "Jazzpunk: Director's Cut", "tcp", "27960", 27960, "D:\\Games\\Jazzpunk - Directors Cut\\jazzpunk.exe", "jazzpunk", "GOG", "https://github.com/KonnektorHUN1/jazzpunk-coop"],
 ["silent_hill", "Silent Hill", "udp", "25567", 25567, "D:\\Games\\Silent-Hill-United\\Launcher.exe", "silenthill", "Retail", "https://github.com/Depmify/Silent-Hill-United-Public"],
 ['cruisinusa',"Cruis'n USA",'tcp','47630',47630,String.raw`D:\Games\Cruisn USA\Cruisn_USA_HD.exe`,'CruisinUSA','Retail','https://www.youtube.com/watch?v=b881Xk0a6Oc'],
 ['diablo_first_person','Diablo First Person','tcp','6112',6112,String.raw`D:\Games\Diablo First Person\Diablo First Person 1.0.2.exe`,'DiabloFP','GOG','https://drelvak.pages.dev/diablo-first-person/'],
 ['thug2_coop',"Tony Hawk's Underground 2",'mixed','5153,5154',5153,String.raw`D:\Games\Tony Hawk's Underground 2\THEMOD 1.3.exe`,'Thu2','Retail','https://github.com/LeftGamer1/thug2-coop'],
 ['penumbra_black_plague','Penumbra: Black Plague','udp','7790',7790,String.raw`D:\Games\Penumbra Collection\Black Plague\coop\Black Plague Co-op.exe`,'PenubraBP','GOG','https://github.com/QuasiInteractive/penumbra-blackplague-coop'],
 ['penumbra_requiem','Penumbra: Requiem','udp','7790',7790,String.raw`D:\Games\Penumbra Collection\Black Plague\coop\Requiem Co-op.exe`,'PenubraR','GOG','https://github.com/QuasiInteractive/penumbra-blackplague-coop'],
 ['gothic3_coop','Gothic 3','udp','34567',34567,String.raw`D:\Games\Gothic 3\Gothic3.exe`,'Gothic3','GOG','https://github.com/GGM1k3y23/g3-together'],
];
(async()=>{
 for(const [id,title,protocol,ports,base,exe,thumb,store,mod]of cases){
  const profile=ui.profiles[id];assert.equal(profile.name,title);assert.equal(profile.support,'tested');
  assert.equal(profile.protocol,protocol);assert.equal(profile.ports,ports);
  assert.equal(ui.defaultConfig.direct_game_executables[id],exe);
  assert.equal(ui.defaultConfig.direct_game_ports[id],ports);assert.equal(ui.defaultConfig.direct_upnp_enabled[id],false);
  for(const role of ['host','join']){
   const f=fixture(id);f.context.setDirectRoleValue(role);f.context.updateDirectProfileUi();
   // A previous dedicated-server setting must not launch the wrong executable.
   f.context.config.direct_use_dedicated_server={[id]:true,[id+':'+role]:true};
   f.el.directServerExe.value=String.raw`E:\Servers\must-not-launch.exe`;
   assert.equal(f.context.useDedicatedServer(id,role),false);assert.equal(f.el.useDedicatedServerField.hidden,true);
   assert.equal(f.context.directLocalBasePort(),base);assert.equal(f.context.directConnectToken('join'),'127.0.0.1:'+base);
   const config=f.context.formToConfig();assert.equal(config.direct_protocol,protocol);assert.equal(config.direct_udp_ports,ports);assert.equal(config.direct_local_base_port,base);
   await f.context.launchDirectPrograms(role);
   assert.equal(f.calls.length,1,id+' '+role);assert.equal(f.calls[0].method,'plain');assert.equal(f.calls[0].args[0],exe);
   assert.deepEqual(Array.from(f.calls[0].args[2]),id==='house_of_the_dead_2'?['--lobby','127.0.0.1:27020']:[],id+' must preserve user arguments');
   assert.equal(f.calls[0].args[4],id==='cruisinusa'?role==='host':undefined);
   assert.equal(f.context.gameThumbUrl(id),'https://www.siljo-planet.net/ab/public/assets/game_thumbs/gnh/'+thumb+'.webp');
   assert.equal(f.context.assets.directStoreLinks[id].label,store);assert.equal(f.context.assets.directEngineModLinks[id].url,mod);
   if(id==="cruisinusa")assert.equal(f.context.assets.pcGamingWikiUrls[id],cruiseWiki);
   else if(["silent_hill","mega_man_x","house_of_the_dead_2"].includes(id))assert.ok(f.context.assets.pcGamingWikiUrls[id].startsWith("https://en.wikipedia.org/wiki/"));
   else assert.ok(f.context.assets.pcGamingWikiUrls[id].startsWith('https://www.pcgamingwiki.com/wiki/'));
   if(store==='Retail')assert.equal(f.context.assets.directStoreLinks[id].url,'');

   const custom=fixture(id);custom.context.setDirectRoleValue(role);
   const customPath=String.raw`E:\My Game Copies`+'\\'+id+String.raw`\chosen launcher.exe`;
   custom.el.directGameExe.value=customPath;custom.el.directGameArguments.value='--user-choice "value with spaces"';
   await custom.context.launchDirectPrograms(role);
   assert.equal(custom.calls.at(-1).method,'plain');assert.equal(custom.calls.at(-1).args[0],customPath);
   assert.deepEqual(Array.from(custom.calls.at(-1).args[2]),['--user-choice','value with spaces']);
  }
 }
 const overturePath=String.raw`D:\Games\Penumbra Collection\Overture\overture.exe`;
 assert.equal(ui.defaultConfig.direct_game_executables.penumbra_overture,overturePath);
 const saved=fixture('penumbra_overture'),selected=String.raw`E:\My Existing Overture\overture.exe`;
 saved.context.configToForm({...saved.context.config,direct_profile:'penumbra_overture',direct_role:'host',direct_game_executables:{...saved.context.config.direct_game_executables,penumbra_overture:selected}});
 assert.equal(saved.el.directGameExe.value,selected,'A deliberate saved path must survive the new default');

 const source=fs.readFileSync(path.join(__dirname,'../src/main.ts'),'utf8');const ast=ts.createSourceFile('main.ts',source,ts.ScriptTarget.Latest,true);
 const setter=ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='setExtraGameLinkButton');
 const listener=ast.statements.find(n=>ts.isExpressionStatement(n)&&n.getText(ast).startsWith('el.extraGameLinkBtn.addEventListener('));
 assert.ok(setter&&listener);
 let mode=true,handler;const calls=[];
 const links=fixture('gothic3_coop').context.assets.extraGameLinks;
 assert.equal(links.diablo_first_person,undefined);
 assert.ok(links.gothic3_coop.url.includes('parallel-universe-patch'));
 const el={directProfile:{value:'gothic3_coop'},extraGameLinkBtn:{hidden:true,disabled:true,textContent:'',addEventListener:(event,fn)=>{assert.equal(event,'click');handler=fn;}}};
 const context={el,extraGameLinks:links,isWindowsGameMode:()=>mode,invoke:async(method,args)=>calls.push({method,args}),log:()=>{}};
 vm.createContext(context);vm.runInContext(ts.transpileModule(setter.getText(ast)+'\n'+listener.getText(ast),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,context);
 for(const id of ['diablo_first_person','gothic3_coop','penumbra_black_plague','penumbra_requiem','thug2_coop','the_long_dark','prey_2017_coop','']){
  el.directProfile.value=id;context.setExtraGameLinkButton(id);assert.equal(el.extraGameLinkBtn.hidden,!links[id]);
  const before=calls.length;await handler();assert.equal(calls.length,before+(links[id]?1:0));
  if(links[id]){assert.equal(calls.at(-1).method,'open_external_url');assert.equal(calls.at(-1).args.url,links[id].url);}
 }
 mode=false;el.directProfile.value='gothic3_coop';context.setExtraGameLinkButton('gothic3_coop');assert.equal(el.extraGameLinkBtn.hidden,true);
 const before=calls.length;await handler();assert.equal(calls.length,before);
 const native=fs.readFileSync(path.join(__dirname,'../src-tauri/src/main.rs'),'utf8');
 assert.ok(native.includes('let thug2_ports = games::profiles::thug2_coop::transport_ports(resolved_game.id)'));
 assert.ok(native.includes('let tcp_ports = if let Some((tcp, _)) = thug2_ports'));
 assert.match(native,/let udp_ports = if resolved_game\.id\s*==\s*games::GameId::OpenKeeper\s*\{\s*vec!\[7575\]\s*\} else if let Some\(\(_, udp\)\) = thug2_ports\s*\{\s*udp\.to_vec\(\)/);
 console.log('PASS: ten isolated multiplayer profiles including Cruisn USA; both launch roles retain exact/custom launchers and arguments; stale dedicated flags ignored; distinct THUG2 UDP/TCP planning; Overture default/custom paths; standalone Diablo First Person and Gothic 3 patch links and supplied metadata.');
})().catch(error=>{console.error(error);process.exitCode=1;});
