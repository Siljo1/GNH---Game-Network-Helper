/* Test production timing/codec/P2P code and the existing opaque relay handler. */
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const vm=require('node:vm'),assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),source=fs.readFileSync(path.join(root,'src-tauri/src/main.rs'),'utf8');
function item(marker){
 const start=source.indexOf(marker);assert(start>=0,marker);const open=source.indexOf('{',start);let level=1,end=open+1;
 while(level&&end<source.length){if(source[end]==='{')level++;if(source[end]==='}')level--;end++;}
 assert.equal(level,0,marker);return source.slice(start,end);
}
const stream=item('async fn run_direct_tcp_stream(');
assert(stream.includes('longbow_clock.tick(), if longbow_diag.is_some()'));
const controlBranch=stream.slice(stream.indexOf('Some(DirectTcpCommand::LongbowTiming(control))'),stream.indexOf('Some(DirectTcpCommand::Close)'));
assert(controlBranch.includes('diag.receive_control(control)'));assert(!controlBranch.includes('writer.'));
assert(stream.indexOf('writer.write_all(&payload).await')<stream.indexOf('diag.reply_after_write()'));
const dispatch=item('fn spawn_direct_game_tcp_thread(');
assert(dispatch.includes('longbow_channel_peers.get(&channel) != Some(&sender)'));
assert(dispatch.includes('DIRECT_TCP_LONGBOW_TIMING if native_game_adapter == Some("LONGBOW2")'));
assert(dispatch.includes('longbow_channel_peers.remove(&channel)'));
// The deployed relay forwards joined-room binary frames without inspecting a
// direct-TCP kind. The new helper-only frame needs no relay binary/schema update.
const relay=fs.readFileSync(path.join(root,'relay-host/payload/pcem-relay/pcem-relay-server.js'),'utf8');
const begin=relay.indexOf('function handleBinary('),end=relay.indexOf('\nwss.on(',begin);assert(begin>=0&&end>begin);
const outgoing=[],sender={room:'ABC',roomKey:'test',secret:'',readyState:1},peer={secret:'',readyState:1,send:(b,o)=>outgoing.push({b,o})};
const context={now:()=>123,rooms:new Map([['test',new Set([sender,peer])]]),WebSocket:{OPEN:1},sendJson(){},roomPeers:()=>2,console:{log(){}}};
vm.createContext(context);vm.runInContext(relay.slice(begin,end),context);
for(const kind of [3,6]){
 const frame=Buffer.from([83,71,84,50,1,kind,0,0,0,7,0,0,0,9,102,98,1,2,3]);
 context.handleBinary(sender,frame);assert.equal(outgoing.at(-1).b,frame);assert.equal(outgoing.at(-1).o.binary,true);
}
assert.equal(outgoing.length,2);
const constants=[...source.matchAll(/^const (?:DIRECT_TCP_[A-Z_]+|DIRECT_GAME_[A-Z_]+|GNH_P2P_DATA_MAGIC|GNH_P2P_MAX_DATAGRAM|GNH_P2P_DATA_HEADER_LEN|GNH_P2P_FRAGMENT_PAYLOAD|GNH_P2P_MAX_PAYLOAD)[^\r\n]*;/gm)].map(m=>m[0]).join('\n');
const longbow=fs.readFileSync(path.join(root,'src-tauri/src/games/profiles/longbow2.rs'),'utf8');
const profileConstants=[...longbow.matchAll(/^pub const (?:PROFILE|PORT):[^\r\n]*;/gm)].map(m=>m[0]).join('\n');
assert.equal(profileConstants.split('\n').length,2);
const udp=item('fn spawn_direct_game_udp_thread(');
assert(udp.includes('prune_direct_host_sessions(&profile_key, &mut host_sessions, Instant::now())'));
assert(!udp.includes('                        host_sessions.retain(|_, session| session.last_seen.elapsed() < DIRECT_GAME_SESSION_TTL);'));
assert(udp.includes('GNH LONGBOW2 UDP PEER RESERVED:'));
const production=`mod games {
 pub mod profiles { pub mod longbow2 { ${profileConstants} } }
 #[path=${JSON.stringify(path.join(root,'src-tauri/src/games/longbow2_channel_ping.rs'))}] pub mod longbow2_channel_ping;
 #[path=${JSON.stringify(path.join(root,'src-tauri/src/games/longbow2_ping.rs'))}] pub mod longbow2_ping;
}\n`+constants+'\n'+[
 'struct DirectHostSession {','fn prune_direct_host_sessions(',
 'struct GnhP2pAssembly {','fn encode_direct_tcp_frame(','fn decode_direct_tcp_frame(',
 'fn gnh_p2p_send_payload(','fn gnh_p2p_accept_fragment(',
 'fn encode_direct_game_datagram(','fn encode_direct_game_datagram_with_source_port(','fn decode_direct_game_datagram(',
].map(item).join('\n');
const fixture=fs.readFileSync(path.join(__dirname,'tests/longbow2-timing.rs'),'utf8');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'gnh-longbow-timing-'));
try{
 const input=path.join(temp,'checks.rs'),bin=path.join(temp,'checks'+(process.platform==='win32'?'.exe':''));
 fs.writeFileSync(input,fixture.replace('/* PRODUCTION_ITEMS */',production));
 const args=['--edition=2021','--test',input,'-o',bin];if(process.env.GNH_RUST_SYSROOT)args.push('--sysroot',process.env.GNH_RUST_SYSROOT);
 for(const [cmd,argv]of[[process.env.GNH_RUSTC||'rustc',args],[bin,[]]]){
  const r=spawnSync(cmd,argv,{encoding:'utf8',timeout:60_000});if(r.error)throw r.error;
  process.stdout.write(r.stdout||'');process.stderr.write(r.stderr||'');assert.equal(r.status,0,cmd);
 }
 console.log('PASS: ongoing Longbow samples, byte-delivery barriers, stale native values, strict helper-only frame codec, production reliable UDP framing, UDP flight round-trip after TCP lobby close, stable Longbow peers across long pauses, scoped 120-second expiry for other profiles, room-stop socket release, and existing relay forwarding.');
}finally{fs.rmSync(temp,{recursive:true,force:true});}
