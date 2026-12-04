/* Compile and exercise the production local Crysis Coop protocol and sockets. */
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');const lock=fs.readFileSync(path.join(root,'src-tauri/Cargo.lock'),'utf8');
function version(name){const entry=lock.split('[[package]]').find(s=>s.includes(`\nname = "${name}"\n`));if(!entry)throw Error('Dependency missing: '+name);return entry.match(/\nversion = "([^"]+)"/)[1];}
const dir=process.env.GNH_CRYSIS_TEST_DIR||fs.mkdtempSync(path.join(os.tmpdir(),'gnh-crysis-coop-'));
fs.mkdirSync(dir,{recursive:true});
const manifest=`[package]\nname="gnh-crysis-coop-check"\nversion="0.1.0"\nedition="2021"\n[lib]\npath=${JSON.stringify(path.join(root,'src-tauri/src/games/crysis_coop.rs'))}\n[dependencies]\nsha2="=${version('sha2')}"\nfutures-util="=${version('futures-util')}"\ntokio={version="=${version('tokio')}",features=["rt","macros","net","io-util","sync","time"]}\ntokio-tungstenite={version="=${version('tokio-tungstenite')}",default-features=false,features=["connect","handshake"]}\n`;
fs.writeFileSync(path.join(dir,'Cargo.toml'),manifest);
const args=['test','--lib','--manifest-path',path.join(dir,'Cargo.toml')];if(process.env.GNH_OFFLINE)args.push('--offline');
const vm=require('node:vm'),assert=require('node:assert/strict'),ts=require(path.join(root,'node_modules/typescript'));
const context={exports:{}};vm.createContext(context);vm.runInContext(ts.transpileModule(fs.readFileSync(path.join(root,'src/crysis-coop.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,context);
for(const role of ['host','join']){
 const result=Array.from(context.exports.crysisCoopArguments(['+coop_relay_enable','0','+coop_direct','1','+coop_relay','wss://old.invalid/','-dx10','+custom','value'],role));
 for(const [name,value]of [['+coop_relay_enable','1'],['+coop_direct','0'],['+coop_cloud','0'],['+coop_relay',`ws://127.0.0.1:${role==='host'?64287:64289}/`]]){
  assert.equal(result.filter(arg=>arg===name).length,1);assert.equal(result[result.indexOf(name)+1],value);
 }
 assert.ok(result.includes('-dx10'));assert.ok(!result.includes('-dx9'));assert.ok(result.includes('+custom'));assert.ok(result.includes('value'));assert.ok(!result.includes('wss://old.invalid/'));
}
console.log('PASS: Crysis HOST/JOIN native code endpoints, legacy argument replacement and custom arguments.');
const result=spawnSync(process.env.GNH_CARGO||'cargo',args,{stdio:'inherit',env:process.env,cwd:dir});
if(result.error)throw result.error;process.exitCode=result.status??1;
