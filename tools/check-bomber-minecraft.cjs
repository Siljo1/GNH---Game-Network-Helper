/* Exercise real GNH role/config/launch functions with only the native IPC mocked. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {fixture,ui}=require('./check-game-additions.cjs');
const clone=v=>JSON.parse(JSON.stringify(v));
async function check(){
 assert.equal(ui.profiles.open_atomic_bomberman_97.name,'Atomic Bomberman Open 97');
 assert.equal(ui.profiles.atomic_bomberman_fan_remake.name,'Atomic Bomberman GoldenCode');
 assert.equal(ui.profiles.atomic_bomberman_remake_2,undefined);
 // Renaming must preserve the existing profiles, server ports and saved installation paths.
 assert.equal(ui.profiles.atomic_bomberman_fan_remake.ports,'4711');
 for(const [id,protocol,port,thumb] of [
  ['minecraft_java','tcp',25565,'minecraft'],
  ['atomic_bomberman_andrei_ace','mixed',1997,'atomic_bomberman'],
  ['atomic_bomberman_elraro','mixed',27410,'atomic_bomberman'],
  ['open_atomic_bomberman_97','udp',8000,'atomic_bomberman']
 ]){
  const profile=ui.profiles[id],f=fixture(id);
  assert.equal(profile.protocol,protocol);assert.equal(profile.ports,String(port));assert.equal(profile.support,'tested');
  assert.equal(f.context.gameThumbUrl(id),`https://www.siljo-planet.net/ab/public/assets/game_thumbs/gnh/${thumb}.webp`);
  assert.equal(f.context.directConnectToken('join'),`127.0.0.1:${port}`);
  assert.equal(f.context.directLocalBasePort(),port);
  f.context.setDirectRoleValue('join');await f.context.launchDirectPrograms('join');
  assert(!f.calls.some(c=>c.method==='launch_minecraft_server'||(c.method==='plain'&&c.args[1]==='Dedicated server')),id+' JOIN started a native server');
 }
 const mc=fixture('minecraft_java');await mc.context.launchDirectPrograms('host');
 assert.deepEqual(mc.calls.map(c=>c.method),['launch_minecraft_server','wait_for_tcp_ports','plain']);
 assert.equal(mc.calls[0].args.path,'D:\\Games\\Minecraft\\server.jar');
 assert.deepEqual(clone(mc.calls[0].args.args),['-Xms512M','-Xmx1024M']);
 assert.deepEqual(clone(mc.calls[1].args.ports),[25565]);
 assert.equal(mc.calls[2].args[0],'D:\\Games\\Minecraft Launcher\\Content\\Minecraft.exe');
 assert.deepEqual(clone(mc.calls[2].args[2]),[],'Do not send game connection flags to the account/version launcher');
 const er=fixture('atomic_bomberman_elraro');await er.context.launchDirectPrograms('host');
 assert.deepEqual(er.calls.map(c=>c.method),['plain','wait_for_tcp_udp_ports','plain']);
 assert.deepEqual(clone(er.calls[0].args.slice(1)),['Dedicated server',['--port','27410','--hidden']]);
 assert.deepEqual(clone(er.calls[1].args.ports),[27410]);
 assert.deepEqual(clone(er.calls[2].args[2]),['--connect','127.0.0.1:27410']);
 const local=fixture('atomic_bomberman_elraro');
 local.context.configToForm({...clone(local.context.config),direct_use_dedicated_server:{'atomic_bomberman_elraro:host':false},direct_profile:'atomic_bomberman_elraro',direct_role:'host',app_mode:'direct_game'});
 await local.context.launchDirectPrograms('host');
 assert.equal(local.calls.length,1);assert.deepEqual(clone(local.calls[0].args[2]),['--host','27410']);
 // A late JOIN must retain its own configured arguments when switching back to HOST.
 const roles=fixture('atomic_bomberman_elraro');roles.context.setDirectRoleValue('join');roles.el.directGameArguments.value='--connect {connect} --mute';
 roles.context.setDirectRoleValue('host');assert.equal(roles.el.directGameArguments.value,'--connect {connect}');
 roles.context.setDirectRoleValue('join');assert.equal(roles.el.directGameArguments.value,'--connect {connect} --mute');
 console.log('PASS: 4 confirmed profiles, GoldenCode identity/port preserved and FPC retired, role settings, exact mixed ports, Minecraft server/JVM dispatch and launcher separation, Elraro native/dedicated modes.');
}
check().catch(e=>{console.error(e);process.exitCode=1});
