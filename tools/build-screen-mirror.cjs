'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),cp=require('node:child_process');
const ROOT=path.resolve(__dirname,'..');
const VERSION=require('../package.json').version;
const PROJECTS=Object.freeze([
  {folder:'DSJNetplay',exe:'dsj-netplay.exe',game:'deluxe_ski_jump_2',version:'1.6.1',marker:'Deluxe Ski Jump Netplay 1.6.1'},
  {folder:'FIFAClassicNetplay',exe:'fifaclassic-netplay.exe',game:'fifa_international_soccer',version:'2.6.3',marker:'FIFAClassic Netplay 2.6.3'},
  {folder:'InternationalTennisNetplay',exe:'international-tennis-netplay.exe',game:'international_tennis_open',version:'0.6.2',marker:'International Tennis Netplay 0.6.2'},
  {folder:'NBAJamTENetplay',exe:'nbajamte-netplay.exe',game:'nba_jam_te',version:'1.8.3',marker:'NBA Jam TE Netplay 1.8.3'},
  {folder:'RiseOfTheRobotsNetplay',exe:'rise-netplay.exe',game:'rise_of_robots',version:'0.5.2',marker:'Rise of the Robots Netplay 0.5.2'},
  {folder:'SuperOffRoadNetplay',exe:'super-offroad-netplay.exe',game:'super_off_road_ironman',version:'0.5.2',marker:'Super Off Road Netplay 0.5.2'},
]);
function check(ok,message){if(!ok)throw new Error(message);}
function pe64(bytes,label){
  check(bytes.length>=256 && bytes.toString('ascii',0,2)==='MZ',`${label}: invalid Windows executable.`);
  const at=bytes.readUInt32LE(0x3c);
  check(at<=bytes.length-26 && bytes.toString('ascii',at,at+4)==='PE\0\0' && bytes.readUInt16LE(at+4)===0x8664 && bytes.readUInt16LE(at+24)===0x20b,`${label}: expected an x64 PE32+ executable.`);
}
function safeFile(root,relative){
  const file=path.join(root,relative);let ancestor=file;
  while(!fs.existsSync(ancestor))ancestor=path.dirname(ancestor);
  const resolved=fs.realpathSync(ancestor);
  const rel=path.relative(root,resolved);
  check(rel!=='..' && !rel.startsWith('..'+path.sep) && !path.isAbsolute(rel),`${relative}: asset target is outside the GNH project.`);return file;
}
function planStage(root,projects){
  root=fs.realpathSync(root);projects=fs.realpathSync(projects);
  const pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json')));
  check(pkg.name==='GNH-Pcem-Helper' && pkg.version===VERSION,`Native helper staging requires GNH ${VERSION}, found ${pkg.version}.`);
  const entries=[],plans=[];
  function put(relative,data){
    const file=safeFile(root,relative),bytes=Buffer.isBuffer(data)?data:Buffer.from(data),original=fs.existsSync(file)?fs.readFileSync(file):null;
    if(!original || !bytes.equals(original))plans.push({file,relative,data:bytes,original});
  }
  for(const item of PROJECTS){
    const source=path.join(projects,item.folder,'build-gnh-072','Release',item.exe),bytes=fs.readFileSync(source);
    pe64(bytes,item.exe);check(bytes.includes(Buffer.from(item.marker)),`${item.exe}: stale native version; rebuild ${item.folder}.`);
    if(item.folder==='DSJNetplay')check(bytes.includes(Buffer.from('DSJ 1.6 lossless 640x480')),`${item.exe}: lossless 640x480 video marker missing.`);
    const relative=`src-tauri/src/netplay/${item.game}/${item.exe}`;
    put(relative,bytes);entries.push({game:item.game,exe:item.exe,version:item.version,sha256:crypto.createHash('sha256').update(bytes).digest('hex')});
  }
  put('src-tauri/src/netplay/screenmirror-build.json',JSON.stringify({gnh_version:VERSION,architecture:'x64',dsj_video:{width:640,height:480,protocol:'DSJ5',lossless:true},helpers:entries},null,2)+'\n');
  return {root,plans};
}
function commitStage(update,write=fs.writeFileSync){
  if(!update.plans.length)return null;
  for(const plan of update.plans){const current=fs.existsSync(plan.file)?fs.readFileSync(plan.file):null;
    check(plan.original===null?current===null:current&&current.equals(plan.original),`${plan.relative} changed during the build. Retry after other builds stop.`);
  }
  const backup=path.join(update.root,'screenmirror-backups',`${VERSION}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`);
  fs.mkdirSync(backup,{recursive:true});
  for(const plan of update.plans)if(plan.original!==null){const file=path.join(backup,plan.relative);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,plan.original);}
  fs.writeFileSync(path.join(backup,'files.json'),JSON.stringify(update.plans.map(p=>({path:p.relative,existed:p.original!==null})),null,2)+'\n');
  const attempted=[];
  try{for(const plan of update.plans){attempted.push(plan);fs.mkdirSync(path.dirname(plan.file),{recursive:true});write(plan.file,plan.data);}}
  catch(error){const failures=[];for(const plan of attempted.reverse())try{if(plan.original===null)fs.rmSync(plan.file,{force:true});else fs.writeFileSync(plan.file,plan.original);}catch(e){failures.push(`${plan.relative}: ${e.message}`);}
    throw new Error(failures.length?`Native staging failed: ${error.message}. Restore from ${backup}: ${failures.join('; ')}`:`Native staging failed; original assets restored: ${error.message}. Backup: ${backup}`);
  }
  return backup;
}
function parseArgs(args){let projects=null,checkOnly=false;
  for(let i=0;i<args.length;++i){if(args[i]==='--projects'){check(!projects&&args[i+1]&&!args[i+1].startsWith('--'),'--projects needs the directory containing all six native projects.');projects=args[++i];}else if(args[i]==='--check')checkOnly=true;else throw new Error(`Unknown option ${args[i]}`);}
  return {projects,checkOnly};
}
function locateProjects(root,selected){
  const candidates=selected?[selected]:[process.env.GNH_SCREENMIRROR_PROJECTS,path.join(root,'screenmirror-projects'),path.dirname(root),path.join(root,'projects')].filter(Boolean);
  for(const dir of candidates)if(PROJECTS.every(p=>fs.existsSync(path.join(dir,p.folder,'CMakeLists.txt'))&&fs.existsSync(path.join(dir,p.folder,'src','video_stream.h'))))return fs.realpathSync(dir);
  throw new Error('Native Screen Mirror sources not found. Merge the six updated project folders beside the GNH folder, or set GNH_SCREENMIRROR_PROJECTS / pass --projects "F:\\Projects". Keep the unchanged source files from projects.zip.');
}
function locateCmake(){
  if(process.env.GNH_CMAKE){check(fs.existsSync(process.env.GNH_CMAKE),'GNH_CMAKE must be the full path to cmake.exe.');return process.env.GNH_CMAKE;}
  if(cp.spawnSync('cmake.exe',['--version'],{stdio:'ignore',shell:false}).status===0)return 'cmake.exe';
  const locator=path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Microsoft Visual Studio','Installer','vswhere.exe');
  if(fs.existsSync(locator)){
    const result=cp.spawnSync(locator,['-latest','-products','*','-requires','Microsoft.VisualStudio.Component.VC.Tools.x86.x64','-property','installationPath'],{encoding:'utf8',shell:false});
    if(result.status===0&&result.stdout.trim()){const file=path.join(result.stdout.trim(),'Common7','IDE','CommonExtensions','Microsoft','CMake','CMake','bin','cmake.exe');if(fs.existsSync(file))return file;}
  }
  throw new Error('Install the C++ CMake tools in Visual Studio / Build Tools, or set GNH_CMAKE to cmake.exe.');
}
function run(exe,args,cwd){
  console.log(`> ${path.basename(exe)} ${args.map(a=>/\s/.test(a)?JSON.stringify(a):a).join(' ')}`);
  const result=cp.spawnSync(exe,args,{cwd,stdio:'inherit',shell:false});check(!result.error&&result.status===0,`${path.basename(exe)} failed (${result.error?.message||result.status}). No new native assets staged.`);
}
function main(args){
  const options=parseArgs(args),projects=locateProjects(ROOT,options.projects);
  if(!options.checkOnly){
    check(process.platform==='win32','Build Windows Screen Mirror helpers on Windows with x64 Visual Studio C++ tools.');
    const cmake=locateCmake(),ctest=cmake==='cmake.exe'?'ctest.exe':path.join(path.dirname(cmake),'ctest.exe');
    for(const item of PROJECTS){const source=path.join(projects,item.folder),build=path.join(source,'build-gnh-072');
      run(cmake,['-S',source,'-B',build,'-A','x64','-DBUILD_TESTING=ON'],ROOT);
      run(cmake,['--build',build,'--config','Release','--parallel','2'],ROOT);
      if(item.folder==='DSJNetplay')run(ctest,['--test-dir',build,'-C','Release','--output-on-failure'],ROOT);
    }
  }
  const update=planStage(ROOT,projects);
  if(options.checkOnly){console.log(`Validated all six compiled native helpers; ${update.plans.length} assets/manifest changes pending. No files changed.`);return;}
  const backup=commitStage(update);console.log(`GNH ${VERSION} native helpers ready.${backup?` Previous assets: ${backup}`:' Already current.'}`);
}
module.exports={VERSION,PROJECTS,pe64,planStage,commitStage,parseArgs,locateProjects};
if(require.main===module){try{main(process.argv.slice(2));}catch(error){console.error(`ERROR: ${error.message}`);process.exitCode=1;}}
