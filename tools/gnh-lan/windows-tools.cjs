'use strict';
// Portable build tools stay in the developer's local cache. No changes to the system PATH.
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {createHash} = require('node:crypto');

const tools = {
  cmake: {
    release: 'Kitware/CMake/releases/download/v3.31.10/cmake-3.31.10-windows-x86_64.zip',
    sha: '13d1a463d7130df5339baedd63d8ae990aaf385062b2f42f372796143ae94086',
    bin: 'cmake-3.31.10-windows-x86_64/bin/cmake.exe',
    vs: 'Microsoft/CMake/CMake/bin/cmake.exe', system: 'CMake/bin/cmake.exe'
  },
  ninja: {
    release: 'ninja-build/ninja/releases/download/v1.13.1/ninja-win.zip',
    sha: '26a40fa8595694dec2fad4911e62d29e10525d2133c9a4230b66397774ae25bf',
    bin: 'ninja.exe', vs: 'Microsoft/CMake/Ninja/ninja.exe'
  },
  git: {
    release: 'git-for-windows/git/releases/download/v2.56.1.windows.2/MinGit-2.56.1.2-64-bit.zip',
    sha: 'e9a9cad9be796c049d2bf709aadb728d85615011675b8e0c67548bda66f30d28',
    bin: 'cmd/git.exe', vs: 'TeamExplorer/Git/cmd/git.exe', system: 'Git/cmd/git.exe'
  }
};
function isFile(file) {
  try {return fs.statSync(file).isFile();} catch {return false;}
}
function dirs(env) {
  return (env.PATH || '').split(path.delimiter).map(s=>s.trim().replace(/^"|"$/g,'')).filter(s=>path.isAbsolute(s));
}
function candidates(env,name,work) {
  const spec = tools[name];
  const files = dirs(env).map(d=>path.join(d,name+'.exe'));
  if (env.VSINSTALLDIR) files.push(path.join(env.VSINSTALLDIR,'Common7/IDE/CommonExtensions',spec.vs));
  if (spec.system) {
    for (const root of [env.ProgramW6432,env.ProgramFiles,env['ProgramFiles(x86)'],env.LOCALAPPDATA && path.join(env.LOCALAPPDATA,'Programs')]) {
      if (root) files.push(path.join(root,spec.system));
    }
  }
  files.push(path.join(work,'tools',spec.sha.slice(0,16),spec.bin));
  return [...new Set(files)];
}
function probe(name,file) {
  if (!isFile(file)) return false;
  const r = spawnSync(file,['--version'],{encoding:'utf8',timeout:15000});
  if (r.status!==0) {
    console.warn('[skip] '+file+' failed --version ('+(r.error?.message || r.status)+')');
    return false;
  }
  const line=r.stdout.split(/\r?\n/)[0].trim();
  const match=line.match(/(\d+)\.(\d+)/);
  if (!match || (name==='cmake' && Number(match[1])*100+Number(match[2])<328)) {
    console.warn('[skip] '+file+' '+line+' (CMake 3.28 or later required)');
    return false;
  }
  console.log('[OK] '+name+' '+line+'  '+file);
  return true;
}
function extract(spec,work,run) {
  const dest=path.join(work,'tools',spec.sha.slice(0,16));
  const target=path.join(dest,spec.bin);
  const root=path.dirname(dest);
  fs.mkdirSync(root,{recursive:true});
  if (fs.existsSync(dest)) throw Error('Cached tool unusable. Move this folder aside and retry: '+dest);
  const tmp=fs.mkdtempSync(path.join(root,'download-'));
  try {
    const zip=path.join(tmp,'tool.zip'), unpack=path.join(tmp,'files');
    const system=path.join(process.env.SystemRoot,'System32');
    const url='https://github.com/'+spec.release;
    console.log('[download] '+url);
    run(tmp,path.join(system,'curl.exe'),['--disable','--fail','--location','--proto','=https','--proto-redir','=https','--retry','2','--output',zip,url]);
    if (createHash('sha256').update(fs.readFileSync(zip)).digest('hex')!==spec.sha)
      throw Error('SHA256 mismatch for '+url+'. Download discarded.');
    fs.mkdirSync(unpack);
    run(tmp,path.join(system,'tar.exe'),['-xf',zip,'-C',unpack]);
    if (!isFile(path.join(unpack,spec.bin))) throw Error('Missing '+spec.bin+' in '+url);
    fs.renameSync(unpack,dest);
    return target;
  } finally {fs.rmSync(tmp,{recursive:true,force:true});}
}
function select(work,checkOnly,run) {
  const env=process.env;
  const issues=[], missing=[], selected={};
  console.log('[OK] Node '+process.version+'  '+process.execPath);
  const version=/^(14\.\d{2})(?:\.|$)/.exec(env.VCToolsVersion || '')?.[1];
  if (!version) issues.push('VCToolsVersion missing. Check the x64 Visual Studio developer prompt.');
  for (const name of ['cl','link','rc','mt']) {
    const file=dirs(env).map(d=>path.join(d,name+'.exe')).find(isFile);
    if (!file) issues.push('Missing '+name+'.exe. Check '+(name==='rc'||name==='mt'?'Windows SDK.':'MSVC C++ x64 tools.'));
    else console.log('[OK] '+file);
  }
  for (const name of Object.keys(tools)) {
    selected[name]=candidates(env,name,work).find(file=>probe(name,file));
    if (!selected[name]) {
      console.log('[missing] '+name+'.exe  Portable copy available on normal build.');
      missing.push(name);
    }
  }
  if (issues.length) throw Error(issues.join('\n'));
  if (checkOnly && missing.length) throw Error('Missing '+missing.join(', ')+'. Run build-gnh-lan.cmd without --check for local downloads.');
  if (missing.length) {
    for (const command of ['curl.exe','tar.exe']) {
      const file=path.join(env.SystemRoot,'System32',command);
      if (!isFile(file)) throw Error('Cannot fetch portable tools without '+file+'. Supply '+missing.join(', ')+' on PATH and retry.');
    }
  }
  for (const name of missing) {
    const file=extract(tools[name],work,run);
    if (!probe(name,file)) throw Error('Cannot run '+file);
    selected[name]=file;
  }
  if (!checkOnly) env.PATH=[...Object.values(selected).map(s=>path.dirname(s)),env.PATH].join(path.delimiter);
  return {version,...selected};
}
function overlay(src,work,version) {
  const filename='x64-windows-static-md.cmake';
  const base=path.join(src,'triplets');
  if (!/^14\.[34]\d$/.test(version)) return base;
  const dir=path.join(work,'triplets-'+version);
  const original=fs.readFileSync(path.join(base,filename),'utf8');
  const pin='set(VCPKG_PLATFORM_TOOLSET_VERSION 14.51)';
  if (original.split(pin).length!==2) throw Error('Unexpected x64 toolset pin in '+filename);
  const text=original.replace(pin,'# GNH 2026-12-30. Use the active VS 2022 compiler for x64 libraries.\nset(VCPKG_PLATFORM_TOOLSET v143)\nset(VCPKG_PLATFORM_TOOLSET_VERSION '+version+')')
    .replace('set(VCPKG_DISABLE_COMPILER_TRACKING ON)','set(VCPKG_DISABLE_COMPILER_TRACKING OFF)');
  fs.mkdirSync(dir,{recursive:true});
  fs.writeFileSync(path.join(dir,filename),text);
  console.log('[GNH LAN] Experimental VS 2022 build. Using v143 / '+version+' for dependencies.');
  return dir;
}
module.exports={select,overlay,tools,extract,probe,candidates};
