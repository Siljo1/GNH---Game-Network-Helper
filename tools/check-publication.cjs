'use strict';
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),pkg=require('../package.json');
for(const name of ['LICENSE','README.md','README.sl.md','PRIVACY.md','CODE_SIGNING.md','THIRD_PARTY.md','SECURITY.md','CONTRIBUTING.md','docs/BUILDING.md','docs/GITHUB_SETUP_SL.md'])assert.ok(fs.existsSync(path.join(root,name)),`Missing publication file: ${name}`);
assert.equal(pkg.license,'MIT');
for(const file of ['src-tauri/tauri.conf.json','relay-host/src-tauri/tauri.conf.json']){
 const d=JSON.parse(fs.readFileSync(path.join(root,file)));assert.equal(d.version,pkg.version,file);assert.equal(d.productName,'Game Network Helper',file);
}
const {PROJECTS}=require('./build-screen-mirror.cjs');
for(const p of PROJECTS)for(const file of ['CMakeLists.txt','src/main.cpp','src/video_stream.h'])assert.ok(fs.existsSync(path.join(root,'screenmirror-projects',p.folder,file)),`${p.folder}/${file}`);
for(const value of Object.values(pkg.scripts)){
 const m=value.match(/^node (tools\/[^ ]+\.cjs)/);if(m)assert.ok(fs.existsSync(path.join(root,m[1])),`Missing npm command: ${m[1]}`);
}
const git=cp.spawnSync('git',['ls-files','-z'],{cwd:root,encoding:'utf8'});
let files=git.status===0?git.stdout.split('\0').filter(Boolean):[];
if(!files.length){const skip=new Set(['.git','node_modules','target','dist','vendor','build','sources','generated-notices','screenmirror-backups','build-gnh-072']);function walk(dir){for(const e of fs.readdirSync(path.join(root,dir),{withFileTypes:true})){if(skip.has(e.name)||e.name.startsWith('build-'))continue;const rel=path.join(dir,e.name);if(e.isDirectory())walk(rel);else files.push(rel);}}walk('');}
for(const f of files){
 assert.ok(!/\.(exe|dll|obj|lib|exp|pdb|log|dmp)$/i.test(f),`Generated binary/log in public source: ${f}`);
 assert.ok(!/(^|\/)(config\.json|website-account\.bin|\.env(?:\..*)?|id_rsa|id_ed25519)$/.test(f),`Private configuration: ${f}`);
 const data=fs.readFileSync(path.join(root,f));assert.ok(data.length<50*1024*1024,`Oversized source: ${f}`);
 if(!/\.(png|webp|ico|icns)$/.test(f))assert.ok(!/(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/.test(data.toString('utf8')),`Possible credential in ${f}`);
}
console.log(`PASS: ${files.length} public files, complete native sources, consistent product metadata and no tracked build output/private configuration.`);
