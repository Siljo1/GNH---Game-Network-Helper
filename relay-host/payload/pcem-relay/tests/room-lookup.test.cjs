const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const {spawn}=require('node:child_process');
const {cleanJoinInfo,lookupRooms}=require('../room-lookup');
const WebSocket=require('ws');
test('only bounded game metadata is accepted; no executable/secret is copied',()=>{
 const info=cleanJoinInfo({game_key:'QUAKE3',role:'host',direct_protocol:'udp',direct_ports:'27960',dedicated:true,network_mode:'ipx',data_transport:'udp',secret:'hidden',exe:'C:\\bad.exe'});
 assert.equal(info.game_key,'quake3');assert.equal(info.direct_ports,'27960');assert.ok(!('secret' in info)&&!('exe' in info));
 assert.equal(cleanJoinInfo({game_key:'../../bad',role:'host'}),null);
 assert.equal(cleanJoinInfo({game_key:'quake3',role:'observer'}),null);
 assert.equal(cleanJoinInfo({game_key:'quake3',role:'host',direct_ports:'27960; run bad'}).direct_ports,'');
});
test('lookup is read-only, ignores signaling/stale sockets and supports a continuing PCem mesh',()=>{
 const mk=(room,mode)=>`${mode}|${room}`,rooms=new Map();
 const meta=(room,clients)=>{const c=[...clients][0];return {gameName:c.gameName,mode:c.mode,dataTransport:'udp'};};
 const c=(extra={})=>({readyState:1,lastSeen:100,joinedAt:1,gameName:'Longbow2',mode:'both',...extra});
 rooms.set(mk('AB12CD','pcem'),new Set([c({joinInfo:{role:'join'}})]));
 rooms.set(mk('AB12CD','p2p_signal'),new Set([c({gameName:'Wrong signaling title'})]));
 const before=JSON.stringify([...rooms].map(([k,v])=>[k,[...v]]));
 assert.equal(lookupRooms('AB12CD',rooms,mk,meta,90).rooms[0].app_mode,'pcem');
 assert.equal(lookupRooms('AB12CD',rooms,mk,meta,101).rooms.length,0);
 assert.equal(lookupRooms('ZZ99ZZ',rooms,mk,meta,90).rooms.length,0);
 assert.equal(lookupRooms('AB&2CD',rooms,mk,meta,90).ok,false);
 assert.equal(JSON.stringify([...rooms].map(([k,v])=>[k,[...v]])),before);
});
function freePort(){return new Promise((resolve,reject)=>{const s=net.createServer();s.once('error',reject);s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});});}
function connect(url){return new Promise((resolve,reject)=>{
 const ws=new WebSocket(url),inbox=[],waiters=[];
 ws.on('message',(data,binary)=>{
  let message;if(binary)message={binary:true,data:Buffer.from(data)};else{try{message=JSON.parse(String(data));}catch{return;}}
  inbox.push(message);
  for(const waiter of [...waiters])if(waiter.filter(message)){waiters.splice(waiters.indexOf(waiter),1);clearTimeout(waiter.timer);waiter.resolve(message);}
 });
 ws.once('error',reject);
 ws.once('open',()=>resolve({ws,inbox,wait(filter){return new Promise((resolve,reject)=>{
  const waiter={filter,resolve,timer:setTimeout(()=>{const i=waiters.indexOf(waiter);if(i>=0)waiters.splice(i,1);reject(Error('WebSocket test reply timed out'));},2500)};waiters.push(waiter);
 });}}));
});}
async function exchange(client,message,type){const reply=client.wait(m=>m.type===type);client.ws.send(JSON.stringify(message));return reply;}
test('real relay lookup never joins a room; HOST identity, private code and binary isolation are retained',{timeout:15000},async t=>{
 const port=await freePort(),dir=fs.mkdtempSync(path.join(os.tmpdir(),'gnh-lookup-'));
 const activity=path.join(dir,'activity.json');let output='';
 const child=spawn(process.execPath,[path.join(__dirname,'..','pcem-relay-server.js')],{env:{...process.env,PCEM_RELAY_HOST:'127.0.0.1',PCEM_RELAY_PORT:String(port),PCEM_UDP_HOST:'127.0.0.1',PCEM_UDP_PORT:'0',GAME_NETWORK_ACTIVITY_FILE:activity},stdio:['ignore','pipe','pipe']});
 const clients=[];
 t.after(async()=>{for(const c of clients)c.ws.terminate();child.kill();await new Promise(r=>{if(child.exitCode!==null)return r();child.once('close',r);setTimeout(()=>{child.kill('SIGKILL');r();},800).unref();});fs.rmSync(dir,{recursive:true,force:true});});
 await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Relay startup failed: '+output)),4000);child.once('error',reject);child.stdout.on('data',data=>{output+=data;if(output.includes('listening ws://')){clearTimeout(timer);resolve();}});child.stderr.on('data',data=>{output+=data;});});
 const open=async()=>{const c=await connect(`ws://127.0.0.1:${port}/pcem`);clients.push(c);return c;};
 const health=async()=>(await (await fetch(`http://127.0.0.1:${port}/health`)).json()).rooms;
 const observer=await open(),joiner=await open();
 const joinInfo={game_key:'quake3',role:'join',direct_protocol:'udp',direct_ports:'27960',dedicated:false,network_mode:'both',data_transport:'udp'};
 await exchange(joiner,{type:'join',room:'AB12CD',gameName:'Stale wrong game',appMode:'direct_game',mode:'direct-udp-join',roomPublic:false,secret:'test-secret',joinInfo},'hello-ok');
 assert.equal((await exchange(observer,{type:'lookup-room',code:'AB12CD'},'room-lookup')).rooms.length,0,'JOIN-only room was advertised as an active Direct HOST');
 const host=await open();
 await exchange(host,{type:'join',room:'AB12CD',gameName:'My actual HOST room',appMode:'direct_game',mode:'direct-udp-host',roomPublic:false,secret:'test-secret',joinInfo:{...joinInfo,role:'host',game_key:'morrowind_tes3mp',direct_ports:'25565'}},'hello-ok');
 const before=await health(),activityBefore=fs.readFileSync(activity,'utf8');
 const found=await exchange(observer,{type:'lookup-room',code:'ab12cd'},'room-lookup');
 assert.equal(found.code,'AB12CD');assert.equal(found.rooms.length,1);assert.equal(found.rooms[0].game_key,'morrowind_tes3mp');assert.equal(found.rooms[0].game_name,'My actual HOST room');
 assert.ok(!JSON.stringify(found).includes('test-secret'));assert.deepEqual(await health(),before);assert.equal(fs.readFileSync(activity,'utf8'),activityBefore);
 assert.ok(Object.values(before).every(room=>room.code==='PRIVATE'),'private room code leaked through health');
 assert.equal((await exchange(observer,{type:'lookup-room',code:'ZZ99ZZ'},'room-lookup')).rooms.length,0);assert.deepEqual(await health(),before);
 assert.equal((await exchange(observer,{type:'lookup-room',code:'AB&2CD'},'room-lookup')).ok,false);
 const pcemHost=await open(),pcemJoin=await open();
 await exchange(pcemHost,{type:'join',room:'AB12CD',gameName:'Longbow2',appMode:'pcem',mode:'both',joinInfo:{...joinInfo,game_key:'',role:'host'}},'hello-ok');
 await exchange(pcemJoin,{type:'join',room:'AB12CD',gameName:'',appMode:'pcem',mode:'both',joinInfo:{...joinInfo,game_key:'',role:'join'}},'hello-ok');
 const both=await exchange(observer,{type:'lookup-room',code:'AB12CD'},'room-lookup');assert.equal(both.rooms.length,2,'same-code namespaces were guessed instead of returned separately');
 const data=Buffer.alloc(64,0x42),received=pcemJoin.wait(m=>m.binary);pcemHost.ws.send(data);
 assert.deepEqual((await received).data,data);
 await new Promise(r=>setTimeout(r,60));
 assert.equal(pcemHost.inbox.filter(m=>m.binary).length,0,'PCem binary echo');assert.equal(host.inbox.filter(m=>m.binary).length,0,'PCem leaked into Direct room');assert.equal(observer.inbox.filter(m=>m.binary).length,0,'lookup observer became a room member');
});

test('named Terraria room has one HOST, case-insensitive lookup, and its own game metadata',{timeout:15000},async t=>{
 const port=await freePort(),dir=fs.mkdtempSync(path.join(os.tmpdir(),'gnh-terraria-'));
 const child=spawn(process.execPath,[path.join(__dirname,'..','pcem-relay-server.js')],{env:{...process.env,PCEM_RELAY_HOST:'127.0.0.1',PCEM_RELAY_PORT:String(port),PCEM_UDP_HOST:'127.0.0.1',PCEM_UDP_PORT:'0',GAME_NETWORK_ACTIVITY_FILE:path.join(dir,'activity.json')},stdio:['ignore','pipe','pipe']});
 const clients=[];let output='';
 t.after(async()=>{for(const c of clients)c.ws.terminate();child.kill();await new Promise(r=>{if(child.exitCode!==null)return r();child.once('close',r);setTimeout(()=>{child.kill('SIGKILL');r();},800).unref();});fs.rmSync(dir,{recursive:true,force:true});});
 await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Relay startup: '+output)),4000);child.once('error',reject);child.stdout.on('data',data=>{output+=data;if(output.includes('listening ws://')){clearTimeout(timer);resolve();}});child.stderr.on('data',data=>{output+=data;});});
 const open=async()=>{const c=await connect(`ws://127.0.0.1:${port}/pcem`);clients.push(c);return c;};
 const host=await open(),observer=await open(),joiner=await open(),secondHost=await open();
 const info={game_key:'terraria',role:'host',direct_protocol:'tcp',direct_ports:'7777',dedicated:true,network_mode:'both',data_transport:'udp'};
 const hello={type:'hello',room:'terraria',gameName:'Terraria',appMode:'direct_game',mode:'direct-tcp-host',roomPublic:false,joinInfo:info};
 const welcome=await exchange(host,hello,'hello-ok');assert.equal(welcome.room,'TERRARIA');
 const before=await (await fetch(`http://127.0.0.1:${port}/health`)).json();
 const found=await exchange(observer,{type:'lookup-room',code:'terraria'},'room-lookup');
 assert.equal(found.ok,true);assert.equal(found.code,'TERRARIA');assert.equal(found.rooms[0].game_key,'terraria');assert.equal(found.rooms[0].dedicated,true);
 assert.deepEqual(await (await fetch(`http://127.0.0.1:${port}/health`)).json(),before);
 const duplicate=await exchange(secondHost,hello,'error');assert.match(duplicate.message,/already has a HOST/);
 assert.equal((await exchange(observer,{type:'lookup-room',code:'terraria'},'room-lookup')).rooms.length,1);
 await exchange(joiner,{...hello,mode:'direct-tcp-join',joinInfo:{...info,role:'join'}},'hello-ok');
 const wrong=await open();assert.match((await exchange(wrong,{...hello,joinInfo:{...info,game_key:'quake3'}},'error')).message,/reserved/);
 const other=await open();await exchange(other,{...hello,room:'AB12CD'},'hello-ok');
 assert.equal((await exchange(observer,{type:'lookup-room',code:'AB12CD'},'room-lookup')).rooms[0].game_key,'terraria');
 assert.equal((await exchange(observer,{type:'lookup-room',code:'SOMENAME'},'room-lookup')).ok,false);
 host.ws.close();await new Promise(resolve=>host.ws.once('close',resolve));
 assert.equal((await exchange(observer,{type:'lookup-room',code:'terraria'},'room-lookup')).rooms.length,0,'JOIN kept a stopped named server discoverable');
 await exchange(secondHost,{...hello,roomPublic:true},'hello-ok');
 const restartedHealth=await (await fetch(`http://127.0.0.1:${port}/health`)).json();
 assert.ok(Object.values(restartedHealth.rooms).some(room=>room.code==='TERRARIA'),'Old JOIN visibility hid the new public server');
 assert.equal((await exchange(observer,{type:'lookup-room',code:'terraria'},'room-lookup')).rooms[0].game_key,'terraria');
});
