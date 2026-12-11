'use strict';
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const ts=require('./typescript-api.cjs'),context={exports:{}};vm.createContext(context);
vm.runInContext(ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src/chat-overlay-config.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,context);
const {chatOverlayRequest:request,chatOverlayProfiles}=context.exports;
for(const id of chatOverlayProfiles){
 assert.deepEqual(JSON.parse(JSON.stringify(request('direct_game',id,true,true,' abc123 ',' Nick '))),{profile:id,room:'ABC123',nick:'Nick'});
 assert.equal(request('direct_game',id,false,true,'ABC123','N'),null);
 assert.equal(request('direct_game',id,true,false,'ABC123','N'),null);
 assert.equal(request('pcem',id,true,true,'ABC123','N'),null);
 assert.equal(request('direct_game',id,true,true,'invalid room','N'),null);
}
assert.equal(request('direct_game','unknown',true,true,'ABC123','N'),null);
console.log(`PASS: chat overlay requests for ${chatOverlayProfiles.size} supported profiles and disabled/invalid states.`);
