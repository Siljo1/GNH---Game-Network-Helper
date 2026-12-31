const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const ts=require("./typescript-api.cjs");
const src=fs.readFileSync("src/main.ts","utf8");
const run=(code,ctx)=>vm.runInNewContext(ts.transpileModule(code,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText,ctx);
const chat={exports:{}};
run(fs.readFileSync("src/chat-overlay-config.ts","utf8"),chat);
assert.equal(chat.exports.chatOverlayRequest("direct_game","diablo_first_person",true,true,"abc123","N").room,"ABC123");
const king=src.split("\n").find(l=>l.includes('gameArgs.push("+map"'));
for(const args of [[],["+game","kraze"],["+map","custom"]]){
 const before=args.slice();
 const ctx={el:{directProfile:{value:"kingpin"}},gameArgs:args};
 run(king,ctx);run(king,ctx);
 assert.deepEqual(args,before.includes("+map")?before:[...before,"+map","kpdm1"]);
}
(async()=>{
 const retry=src.slice(src.indexOf("function retryCruisn()"),src.indexOf("async function stopBridgeRuntime"));
 let calls=0;
 const queue=[];
 const ctx={cruisnAttempt:{room:"ABC123",retries:0,scheduled:false},activeAppMode:()=>"direct_game",
 el:{directProfile:{value:"cruisinusa"},directRole:{value:"join"},roomCode:{value:"ABC123"},launchDirectGame:{checked:true}},
 window:{setTimeout:f=>queue.push(f)},log(){},sessionTransitioning:false,pendingDirectLaunchRole:null,
 stopBridgeRuntime:async()=>{},resetDirectTransportReadiness(){},setStatus(){},startBridge:async()=>{calls++;throw Error("transport");}};
 run(retry,ctx);
 assert(ctx.retryCruisn());assert(ctx.retryCruisn());assert.equal(queue.length,1);
 for(let i=0;i<3;i++)await queue.shift()();
 assert.equal(calls,3);assert.equal(queue.length,0);
 ctx.cruisnAttempt={room:"ABC123",retries:0,scheduled:false};
 assert(ctx.retryCruisn());ctx.el.roomCode.value="ABC124";await queue.shift()();assert.equal(calls,3);
 console.log("PASS: Diablo chat, Kingpin map, Cruis'n retry count, deduplication and cancellation on room change.");
})().catch(e=>{console.error(e);process.exitCode=1;});
