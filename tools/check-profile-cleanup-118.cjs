/* Exercise launch migrations and distribution metadata against the actual UI functions. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {fixture,ui}=require('./check-game-additions.cjs');
(async()=>{
 const f=fixture('openclonk'),links=f.context.assets.directStoreLinks,engines=f.context.assets.directEngineModLinks;
 for(const id of ['atomic_bomberman_andrei_ace','atomic_bomberman_elraro','open_atomic_bomberman_97'])assert.deepEqual(JSON.parse(JSON.stringify(links[id])),{label:'Retail',url:''});
 assert.equal(links.delta_force_bhd_coop.url,links.delta_force_bhd.url);assert.equal(links.delta_force_bhd_coop.label,'Steam');
 assert.equal(ui.profiles.revolt.protocol,'ipxwrapper');
 assert.equal(ui.profiles.revolt.ipxLobbyKey,'revolt');
 assert.equal(ui.profiles.revolt.ipxLegacyPort,55277);
 assert.equal(links.revolt.label,'Retail');assert.equal(links.revolt.url,'');
 assert.equal(f.context.gameThumbUrl('revolt'),'https://www.siljo-planet.net/ab/public/assets/game_thumbs/revolt.webp');
 assert.equal(links.revolt_rvgl.url,'https://www.gog.com/en/game/revolt');assert.equal(links.revolt_rvgl.label,'GOG');
 assert.equal(links.openttd.url,'https://www.gog.com/en/game/transport_tycoon_deluxe');
 for(const id of['wargus','warcraft2_bne']){assert.equal(links[id].label,'Battle.net');assert.equal(links[id].url,'https://us.shop.battle.net/en-us/product/warcraft-2-battle-net-edition');}
 assert.equal(engines.srb2,undefined);assert.equal(engines.sm64coopdx,undefined);assert.equal(ui.profiles.sm64coopdx.name,'Super Mario 64');assert.equal(ui.profiles.atomic_bomberman_remake_2,undefined);
 for(const id of['zed_online','stunt_rally','revolt_rvgl','wargus','openclonk'])assert.equal(ui.profiles[id].support,'tested');
 const config={direct_game_arguments:{'openclonk:join':'--nosignup --udpport=-1 --tcpport 11122 --join {connect}','openclonk:host':'--nosignup --udpport=-1 --tcpport 11112','quake2:join':'+connect {connect}'}};
 assert.equal(f.context.migrateLegacyMenuJoinArguments(config),true);assert.equal(config.direct_game_arguments['openclonk:join'],'');assert.equal(config.direct_game_arguments['openclonk:host'],'');assert.equal(config.direct_game_arguments['quake2:join'],'+connect {connect}');assert.equal(f.context.migrateLegacyMenuJoinArguments(config),false);
 config.direct_game_arguments['openclonk:join']='--fullscreen --join={connect}';assert.equal(f.context.migrateLegacyMenuJoinArguments(config),false);
 for(const role of['host','join']){const c=fixture('openclonk');c.context.setDirectRoleValue(role);c.el.directGameArguments.value='--fullscreen --udpport 11113 --tcpport=4242';await c.context.launchDirectPrograms(role);const args=Array.from(c.calls.at(-1).args[2]);assert(args.includes('--fullscreen'));assert(!args.includes('11113'));assert.equal(args.filter(a=>a.startsWith('--udpport')).join(' '),'--udpport=-1');assert.equal(args.filter(a=>a.startsWith('--tcpport')).join(' '),'--tcpport='+(role==='host'?11112:11122));assert(!args.some(a=>a.startsWith('--join')));}
 const native=fs.readFileSync(path.join(__dirname,'../src-tauri/src/main.rs'),'utf8');const start=native.slice(native.indexOf('fn start_direct_game_bridge('),native.indexOf('fn start_direct_game_bridge(')+24000);assert(!start.includes('prepare_ggc2_lanmodule_route_patch('));assert(start.includes('ggc2_route::prepare_launch'));assert(native.includes('async fn patch_ggc2_module('));
 assert(!fs.existsSync(path.join(__dirname,'../src-tauri/src/games/profiles/atomic_bomberman_remake_2.rs')));
 console.log('PASS profile retirement; exact store links and hidden engine links; confirmed statuses; saved OpenClonk migration and mandatory TCP-only launch flags; GGC2 patch is explicit only.');
})().catch(e=>{console.error(e);process.exitCode=1;});
