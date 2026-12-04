'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {PROJECTS,VERSION,planStage,commitStage,parseArgs,locateProjects}=require('../build-screen-mirror.cjs');
function put(root,name,data){const file=path.join(root,name);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,data);return file;}
function binary(marker){const b=Buffer.alloc(1024);b.write('MZ');b.writeUInt32LE(128,0x3c);b.write('PE\0\0',128);b.writeUInt16LE(0x8664,132);b.writeUInt16LE(0x20b,152);b.write(marker,256);return b;}
function fixture(t){const temp=fs.mkdtempSync(path.join(os.tmpdir(),'gnh & literal-$-'));t.after(()=>fs.rmSync(temp,{force:true,recursive:true}));const root=path.join(temp,'GNH'),projects=path.join(temp,'native projects');
 put(root,'package.json',JSON.stringify({name:'GNH-Pcem-Helper',version:VERSION}));put(root,'config.json','USER_SETTINGS');put(root,'release/update-installer.json','OLD_INSTALLER_HASH');put(root,'src-tauri/src/main.rs','ALL_GAME_HOOKS');
 for(const p of PROJECTS){put(projects,`${p.folder}/CMakeLists.txt`,'project(test)');put(projects,`${p.folder}/src/video_stream.h`,'unchanged header');put(projects,`${p.folder}/build-gnh-072/Release/${p.exe}`,binary(p.marker+(p.folder==='DSJNetplay'?' DSJ 1.6 lossless 640x480':'')));put(root,`src-tauri/src/netplay/${p.game}/${p.exe}`,binary('OLD_ASSET'));}
 return {root,projects};
}
function snap(root){const out={};function scan(rel){for(const p of fs.readdirSync(path.join(root,rel),{withFileTypes:true})){if(p.name==='screenmirror-backups')continue;const file=path.join(rel,p.name);if(p.isDirectory())scan(file);else out[file]=fs.readFileSync(path.join(root,file)).toString('base64');}}scan('');return out;}
test('all six binaries are validated before staging; version/config/game hooks/updater stay untouched; repeat is idempotent',t=>{
 const {root,projects}=fixture(t),before=snap(root),plan=planStage(root,projects);assert.deepEqual(snap(root),before);const backup=commitStage(plan);assert.ok(fs.existsSync(path.join(backup,'files.json')));
 for(const p of PROJECTS)assert.deepEqual(fs.readFileSync(path.join(root,`src-tauri/src/netplay/${p.game}/${p.exe}`)),fs.readFileSync(path.join(projects,`${p.folder}/build-gnh-072/Release/${p.exe}`)));
 for(const name of ['package.json','config.json','release/update-installer.json','src-tauri/src/main.rs'])assert.equal(snap(root)[path.normalize(name)],before[path.normalize(name)]);
 const manifest=JSON.parse(fs.readFileSync(path.join(root,'src-tauri/src/netplay/screenmirror-build.json')));assert.equal(manifest.helpers.length,6);assert.equal(manifest.dsj_video.width,640);assert.equal(manifest.dsj_video.height,480);assert.ok(manifest.helpers.every(p=>/^[a-f0-9]{64}$/.test(p.sha256)));
 assert.equal(planStage(root,projects).plans.length,0);assert.equal(commitStage(planStage(root,projects)),null);
});
test('a fresh source-only tree stages all six helpers without pre-existing executables',t=>{
 const {root,projects}=fixture(t);fs.rmSync(path.join(root,'src-tauri/src/netplay'),{recursive:true});
 const update=planStage(root,projects);assert.equal(update.plans.length,7);
 commitStage(update);for(const p of PROJECTS)assert.ok(fs.existsSync(path.join(root,`src-tauri/src/netplay/${p.game}/${p.exe}`)));
 assert.equal(planStage(root,projects).plans.length,0);
});
for(const issue of ['stale','x86','bad-offset','truncated','missing'])test(`rejects ${issue} binary without changes`,t=>{
 const {root,projects}=fixture(t),p=PROJECTS.at(-1),file=path.join(projects,p.folder,'build-gnh-072/Release',p.exe);let b=binary(p.marker);
 if(issue==='stale')b=binary('OLD');if(issue==='x86')b.writeUInt16LE(0x14c,132);if(issue==='bad-offset')b.writeUInt32LE(0xfffffffc,0x3c);if(issue==='truncated')b=b.subarray(0,60);
 if(issue==='missing')fs.rmSync(file);else fs.writeFileSync(file,b);const before=snap(root);assert.throws(()=>planStage(root,projects));assert.deepEqual(snap(root),before);
});
test('DSJ 640x480 marker is independently mandatory',t=>{const {root,projects}=fixture(t);put(projects,'DSJNetplay/build-gnh-072/Release/dsj-netplay.exe',binary(PROJECTS[0].marker));assert.throws(()=>planStage(root,projects),/640x480/);});
test('partial copy rolls back every attempted asset and generated manifest',t=>{
 const {root,projects}=fixture(t),before=snap(root),plan=planStage(root,projects);let writes=0;
 assert.throws(()=>commitStage(plan,(file,data)=>{if(++writes===plan.plans.length){fs.writeFileSync(file,'PARTIAL');throw Error('simulated disk error');}fs.writeFileSync(file,data);}),/original assets restored/);assert.deepEqual(snap(root),before);
});
test('concurrent edits to assets are preserved and abort staging',t=>{const {root,projects}=fixture(t),plan=planStage(root,projects);fs.appendFileSync(plan.plans[0].file,'OTHER_BUILD');const before=snap(root);assert.throws(()=>commitStage(plan),/changed during/);assert.deepEqual(snap(root),before);});
test('wrong GNH version refuses staging',t=>{const {root,projects}=fixture(t);put(root,'package.json',JSON.stringify({name:'GNH-Pcem-Helper',version:'0.7.69'}));const before=snap(root);assert.throws(()=>planStage(root,projects),/requires GNH/);assert.deepEqual(snap(root),before);});
test('explicit project paths retain literal spaces/metacharacters and incomplete paths/options fail',t=>{const {root,projects}=fixture(t);assert.equal(locateProjects(root,projects),fs.realpathSync(projects));assert.deepEqual(parseArgs(['--projects',projects,'--check']),{projects,checkOnly:true});assert.throws(()=>parseArgs(['--projects']));assert.throws(()=>parseArgs(['--unknown']));assert.throws(()=>locateProjects(root,path.join(projects,'missing')));});
