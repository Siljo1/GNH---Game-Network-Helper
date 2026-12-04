'use strict';
// Collect the exact dependency metadata and notices available in this build.
// Missing upstream license files require a reviewed, hash-pinned override.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),out=path.join(root,'third_party/generated-notices');
const overridesPath=path.join(root,'third_party/notice-overrides.json');
const overrides=fs.existsSync(overridesPath)?JSON.parse(fs.readFileSync(overridesPath)):{};
const notices=new Map(),rows=new Map(),missing=[];
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function licenseFiles(dir){
 if(!fs.existsSync(dir))return [];
 const result=[];
 for(const e of fs.readdirSync(dir,{withFileTypes:true})){
  if(e.isFile()&&/^(?:licen[cs]e|copying|notice|copyright)(?:[._-]|$)/i.test(e.name))result.push(path.join(dir,e.name));
  if(e.isDirectory()&&/^(?:licenses?|legal)$/i.test(e.name))for(const f of fs.readdirSync(path.join(dir,e.name),{withFileTypes:true}))if(f.isFile())result.push(path.join(dir,e.name,f.name));
 }
 return result;
}
function add(key,record,files){
 if(rows.has(key))return;
 const refs=[];
 for(const file of files){
  const b=fs.readFileSync(file),id=sha(b);if(!notices.has(id))notices.set(id,b);
  refs.push({file:`texts/${id}.txt`,sha256:id});
 }
 const override=overrides[key];
 if(override)for(const item of override){
  const file=path.resolve(root,item.path);if(!file.startsWith(root+path.sep))throw Error(`Invalid notice path: ${key}`);
  const b=fs.readFileSync(file);if(sha(b)!==item.sha256)throw Error(`Notice override changed: ${key}`);
  notices.set(item.sha256,b);refs.push({file:`texts/${item.sha256}.txt`,sha256:item.sha256,source:item.url});
 }
 if(!refs.length)missing.push({key,...record});
 rows.set(key,{...record,notices:refs});
}
for(const project of ['','relay-host','relay-host/payload/pcem-relay']){
 const base=path.join(root,project),lock=JSON.parse(fs.readFileSync(path.join(base,'package-lock.json')));
 const installed=[];
 for(const [rel,entry]of Object.entries(lock.packages||{})){
  if(!rel)continue;const dir=path.join(base,rel),manifest=path.join(dir,'package.json');
  if(fs.existsSync(manifest))installed.push({dir,entry,pkg:JSON.parse(fs.readFileSync(manifest))});
 }
 for(const {dir,entry,pkg}of installed){
  let files=licenseFiles(dir);
  if(!files.length&&entry.optional){
   const parent=installed.find(p=>p.pkg.optionalDependencies?.[pkg.name]&&licenseFiles(p.dir).length);
   if(parent)files=licenseFiles(parent.dir);
  }
  add(`npm:${pkg.name}@${pkg.version}`,{ecosystem:'npm',name:pkg.name,version:pkg.version,license:pkg.license||entry.license||'UNDECLARED',source:entry.resolved||pkg.repository,integrity:entry.integrity,buildDependency:!!entry.dev},files);
 }
}
for(const project of ['src-tauri','relay-host/src-tauri']){
 const locked=fs.readFileSync(path.join(root,project,'Cargo.lock'),'utf8').split('[[package]]').slice(1);
 const result=cp.spawnSync(process.env.CARGO||'cargo',['metadata','--locked','--format-version','1','--filter-platform','x86_64-pc-windows-msvc','--manifest-path',path.join(root,project,'Cargo.toml')],{cwd:root,env:process.env,encoding:'utf8',maxBuffer:48*1024*1024});
 if(result.status!==0)throw Error(`Cargo metadata failed (${project}): ${result.stderr}`);
 const meta=JSON.parse(result.stdout),used=new Set(meta.resolve.nodes.map(n=>n.id));
 for(const pkg of meta.packages){
  if(!used.has(pkg.id)||!pkg.source)continue;
  const dir=path.dirname(pkg.manifest_path),files=licenseFiles(dir);
  if(pkg.license_file){const file=path.resolve(dir,pkg.license_file);if(fs.existsSync(file)&&!files.includes(file))files.push(file);}
  add(`cargo:${pkg.name}@${pkg.version}`,{ecosystem:'cargo',name:pkg.name,version:pkg.version,license:pkg.license||'UNDECLARED',source:pkg.repository||pkg.source},files);
  // Redistribute exact source archives for MPL-covered packages alongside releases.
  if(/MPL|\bGPL|\bLGPL/.test(pkg.license||'')){
   const index=path.dirname(dir),registry=path.dirname(index),home=path.dirname(path.dirname(registry));
   const archive=path.join(home,'registry/cache',path.basename(index),`${pkg.name}-${pkg.version}.crate`);
   if(!fs.existsSync(archive))throw Error(`Missing exact copyleft source archive: ${pkg.name} ${pkg.version}`);
   const lockEntry=locked.find(s=>s.includes(`\nname = ${JSON.stringify(pkg.name)}\n`)&&s.includes(`\nversion = ${JSON.stringify(pkg.version)}\n`));
   const checksum=lockEntry?.match(/\nchecksum = "([a-f0-9]{64})"/)?.[1];
   if(!checksum)throw Error(`Missing locked source checksum: ${pkg.name}`);
   if(sha(fs.readFileSync(archive))!==checksum)throw Error(`Cargo source checksum mismatch: ${pkg.name}`);
   const dest=path.join(root,'third_party/sources',path.basename(archive));fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(archive,dest);
  }
 }
}
fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(path.join(out,'texts'),{recursive:true});
for(const [id,b]of notices)fs.writeFileSync(path.join(out,'texts',`${id}.txt`),b);
fs.writeFileSync(path.join(out,'inventory.json'),JSON.stringify({generator:'GNH dependency notice collector',packages:[...rows.values()].sort((a,b)=>(a.ecosystem+a.name+a.version).localeCompare(b.ecosystem+b.name+b.version))},null,2)+'\n');
fs.writeFileSync(path.join(out,'missing-notices.json'),JSON.stringify(missing,null,2)+'\n');
fs.writeFileSync(path.join(out,'README.txt'),'Dependency metadata and verbatim upstream notice texts collected from the locked build. See inventory.json and the root THIRD_PARTY.md. Preserve these files when distributing the binary.\n');
console.log(`Collected ${rows.size} packages and ${notices.size} distinct notice texts; ${missing.length} missing notices.`);
if(missing.length)throw Error('Missing upstream notices; review third_party/generated-notices/missing-notices.json before release.');
