/* Actual preset editor: game isolation, persisted selection, editing and failed writes. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const {JSDOM}=require('jsdom'),ts=require('../node_modules/typescript');
(async()=>{
 const dom=new JSDOM('<div class="program-args-block"><label for="args">Server launch arguments</label><input id="args"></div><select id="game"><option value="quake2">Quake 2</option><option value="quake">Quake</option></select>',{runScripts:'outside-only'}),w=dom.window;
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};
 const c=dom.getInternalVMContext();c.exports={};c.structuredClone=structuredClone;
 vm.runInContext(ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src/server-presets.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,c);
 let cfg={},stored,fail=false;const reports=[];const input=w.document.getElementById('args'),game=w.document.getElementById('game');
 const editor=c.exports.attachServerPresets(input,()=>game.value,()=>cfg,async()=>{if(fail)throw Error('disk unavailable');stored=structuredClone(cfg)},s=>reports.push(s),[game]);
 const row=input.previousElementSibling,select=input.nextElementSibling,buttons=row.querySelectorAll(':scope > button'),dialog=row.querySelector('dialog'),name=dialog.querySelector('input'),form=dialog.querySelector('form');
 assert(row.classList.contains('server-preset-row'));assert(select.classList.contains('server-preset-select'));assert.equal(row.nextElementSibling,input);assert.equal(row.previousElementSibling.tagName,'LABEL');
 const idle=()=>new Promise(r=>setImmediate(r));
 async function add(label,args){input.value=args;buttons[0].click();name.value=label;form.dispatchEvent(new w.Event('submit',{cancelable:true}));await idle()}
 await add('Co-op','+set coop 1 +map base1');await add('Deathmatch','+set deathmatch 1 +map q2dm1');
 assert.equal(stored.direct_server_argument_presets.quake2.length,2);const coop=cfg.direct_server_argument_presets.quake2[0].id;
 select.value=coop;select.dispatchEvent(new w.Event('change'));await idle();assert.equal(input.value,'+set coop 1 +map base1');
 input.value='+set coop 1 +map ware1';input.dispatchEvent(new w.Event('input'));assert.match(select.selectedOptions[0].textContent,/modified/);buttons[1].click();await idle();assert.equal(stored.direct_server_argument_presets.quake2[0].arguments,input.value);
 game.value='quake';input.value='';game.dispatchEvent(new w.Event('change'));assert.equal(select.options.length,1);await add('QuakeWorld','-dedicated 8 +map dm2');assert.equal(stored.direct_server_argument_presets.quake.length,1);
 cfg=structuredClone(stored);game.value='quake2';input.value='+set coop 1 +map ware1';w.dispatchEvent(new w.Event('gnh-config-loaded'));assert.equal(select.value,coop);assert.equal(select.options.length,3);
 fail=true;buttons[2].click();await idle();assert.equal(cfg.direct_server_argument_presets.quake2.length,2);assert.equal(reports.length,1);fail=false;
 buttons[2].click();await idle();assert.equal(stored.direct_server_argument_presets.quake2.length,1);assert.equal(input.value,'+set coop 1 +map ware1','removing a preset must not clear current launch arguments');
 dom.window.close();console.log('PASS: saved argument presets, per-game isolation, selection, edits, reload and failed-write rollback.');
})().catch(e=>{console.error(e);process.exitCode=1});
