/* Exercise production retry timing with a deterministic delayed-ACK network. */
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),index=process.argv.indexOf('--source');
const source=fs.readFileSync(index<0?path.join(root,'src-tauri/src/main.rs'):path.resolve(process.argv[index+1]),'utf8');
function item(marker){
 const start=source.indexOf(marker);assert(start>=0,marker);const open=source.indexOf('{',start);let level=1,end=open+1;
 while(level&&end<source.length){if(source[end]==='{')level++;if(source[end]==='}')level--;end++;}
 assert.equal(level,0,marker);return source.slice(start,end);
}
const legacy=!source.includes('fn gnh_p2p_fast_repair_wait(');
const timeout=item('fn gnh_p2p_retransmit_timeout(');
let production=source.match(/^const GNH_P2P_RELIABLE_MAX_RETRIES[^\r\n]*;/m)[0]+'\n';
if(legacy){
 // The adapters preserve the old production timing for a before/after run.
 assert(source.includes('pending.last_sent.elapsed() >= Duration::from_millis(2)'));
 production+=timeout.replace('fn gnh_p2p_retransmit_timeout(','fn old_timeout(')+`
 fn gnh_p2p_retransmit_timeout(p:&GnhP2pPeer,a:bool,_:bool)->Duration{old_timeout(p,a)}
 fn gnh_p2p_reliable_retry_delay(p:&GnhP2pPeer,a:bool,b:bool,_:u8)->Duration{gnh_p2p_retransmit_timeout(p,a,b)}
 fn gnh_p2p_fast_repair_wait(_:Duration,_:bool)->Duration{Duration::from_millis(2)}
 fn gnh_p2p_longbow_wan_policy(n:&str,r:Option<&str>)->bool{n.eq_ignore_ascii_case("DIRECT-TCP-longbow2")&&matches!(r,Some("host"|"join"))}
 `;
}else{
 production+=[timeout,item('fn gnh_p2p_reliable_retry_delay('),item('fn gnh_p2p_fast_repair_wait('),item('fn gnh_p2p_longbow_wan_policy(')].join('\n');
 const lane=item('fn spawn_gnh_p2p_lane(');
 assert(lane.includes('gnh_p2p_longbow_wan_policy(&namespace, local_role.as_deref())'));
 assert(lane.includes('gnh_p2p_reliable_retry_delay(peer, adaptive_direct_ip, longbow_wan_retries, pending.retries)'));
 assert(lane.includes('gnh_p2p_fast_repair_wait(retry_delay,longbow_wan_retries)'));
 assert(lane.includes('pending.last_sent.elapsed() >= fast_wait'));
 assert(lane.includes('GNH LONGBOW2 P2P RETRY LIMIT'));
}
const fixture=fs.readFileSync(path.join(__dirname,'tests/longbow2-wan.rs'),'utf8');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'gnh-longbow-wan-'));
try{
 const input=path.join(temp,'checks.rs'),bin=path.join(temp,'checks'+(process.platform==='win32'?'.exe':''));
 fs.writeFileSync(input,fixture.replace('/* PRODUCTION_ITEMS */',production));
 const args=['--edition=2021','--test',input,'-o',bin];if(process.env.GNH_RUST_SYSROOT)args.push('--sysroot',process.env.GNH_RUST_SYSROOT);
 for(const [cmd,argv]of[[process.env.GNH_RUSTC||'rustc',args],[bin,[]]]){
  const r=spawnSync(cmd,argv,{encoding:'utf8',timeout:60_000});if(r.error)throw r.error;
  process.stdout.write(r.stdout||'');process.stderr.write(r.stderr||'');if(r.status!==0){process.exitCode=1;break;}
 }
 if(!process.exitCode)console.log('PASS: Longbow delayed/lost ACK recovery, RTT-aware timeout and shared backoff; healthy LAN and unrelated lane timings preserved.');
}finally{fs.rmSync(temp,{recursive:true,force:true});}
