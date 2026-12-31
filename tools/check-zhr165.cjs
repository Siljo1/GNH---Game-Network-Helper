'use strict';
const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict');
const ts = require('./typescript-api.cjs');
const source = fs.readFileSync('src/main.ts','utf8');
const rust = fs.readFileSync('src-tauri/src/zhr_options.rs','utf8');
const build = fs.readFileSync('src-tauri/build.rs','utf8');
assert.doesNotMatch(build,/GNH-LAN64\.exe/);
assert.doesNotMatch(rust,/include_bytes!/);
assert.match(rust,/\/ab\/netplay\/GNH\/Zero_Hour_Remastered_Patched\//);
assert.match(rust,/hash\(bytes\)!=file.digest/);
const start=source.indexOf('el.extraPatchBtn.addEventListener("click",');
assert(start>=0);
const btn=source.slice(start,source.indexOf('\n});',start)+4);
let click, accept=false, calls=0, listeners=0, ready=false, fail=false;
const original='D:\\Games\\Zero Hour Remastered\\GameData\\ZeroHourRemastered64.exe';
const ctx={
  window:{confirm:()=>accept},bridgeRunning:false,sessionTransitioning:false,joinRoomBusy:false,
  el:{extraPatchBtn:{addEventListener:(_,f)=>click=f},directProfile:{value:'cnc_generals_zero_hour_remastered'},
    directGameExe:{value:original},busyOverlayMessage:{}},
  withBusyOverlay:(_,f)=>f(),log(){},setStatus:(_,kind)=>{ready=kind==='ok';},
  listen:async(event,handler)=>{
    assert.equal(event,'zhr-patch-progress');
    listeners++;
    handler({payload:'Downloading 60%'});
    return ()=>{listeners--};
  },
  invoke:async(method,args)=>{
    assert.equal(method,'patch_zhr');
    assert.equal(args.path,original);
    calls++;
    if(fail) throw Error('Download rejected');
    return 'Verified';
  }
};
vm.runInNewContext(ts.transpileModule(btn,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,ctx);
(async()=>{
  await click(); accept=true;ctx.bridgeRunning=true;await click();assert.equal(calls,0);
  ctx.bridgeRunning=false;await click();
  assert.equal(calls,1);assert(ready);assert.equal(listeners,0);
  assert.equal(ctx.el.busyOverlayMessage.textContent,'Downloading 60%');
  fail=true;await click();assert.equal(calls,2);assert(!ready);assert.equal(listeners,0);
  assert.equal(ctx.el.directGameExe.value,original);
  const {fixture,ui}=require('./check-game-additions.cjs');
  for(const id of Object.keys(ui.profiles)){
    const {context}=fixture(id);
    for(const mode of [false,true]) assert.equal(context.activeDirectSupport(id,mode),'tested',id);
  }
  console.log('PASS ZHR Patch confirmation, room guard, progress, failure, cleanup and catalog labels.');
})().catch(err=>{console.error(err);process.exitCode=1;});
