/* GNH LAN modification, 2026-12-30. GPL-3.0-or-later with the additional terms in LICENSE.md. */
'use strict';
const fs = require('node:fs'), path = require('node:path');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const rev = '4793112ec618b677750fd40993236a6bf02773fc';
// Compatibility metadata read from the original x64 build for this exact commit.
// The public Git mirror does not publish the matching Generals Online RC tag.
const release = 'v2026.12.6-rc.1-852-g4793112ec';
const pack = 'genonline_zerohour@2026.12.6.gpk';
const watcher = 'resources/gitinfo/git_watcher.cmake';
const origin = 'https://github.com/DoMiNaToRuk2/ZeroHourRemastered-Engine.git';
const sha = data => createHash('sha256').update(data).digest('hex');
const read = file => fs.readFileSync(file, 'latin1').replace(/\r\n/g,'\n');
function replace(text, from, to) {
  if (text.split(from).length !== 2) throw Error('Unexpected upstream source near '+from);
  return text.replace(from,()=>to);
}
function prepare(root) {
  const net = path.join(root,'Core/GameEngine/Source/GameNetwork');
  const src = path.join(net,'LANAPI.cpp');
  const rc = path.join(root,'GenOnline/cmake/version-info.cmake');
  if (sha(fs.readFileSync(src)) !== 'ff672f0f18f4671d89f395b73e112431b91d4cc1e76559327e9570cc4fc29669' ||
      sha(fs.readFileSync(rc)) !== 'c57d916f5aca84317417eee6298350a9a990fef951f3a1031dfb3ad1b579b39f')
    throw Error('Source mismatch. Use a fresh checkout of '+rev+' with core.autocrlf=false.');
  const watch = path.join(root,watcher);
  if (sha(fs.readFileSync(watch))!=='c2f2f5f8f2440ec8332c701af6bc4e129aeb4f15d5d0ed85079ddc3edfdffcb0')
    throw Error('Unrecognized git_watcher.cmake for '+rev);
  let cpp = read(src);
  cpp=replace(cpp,'#include "GameNetwork/LANAPI.h"',`#include "GameNetwork/LANAPI.h"
// Modified by GNH on 2026-12-30 for the two-player LAN build.
#include "GnhLan.h"`);
  cpp=replace(cpp,'m_localIP = 0;', 'm_localIP = GnhLan::session().local;');
  cpp=replace(cpp,'m_broadcastAddr = INADDR_BROADCAST;', 'm_broadcastAddr = GnhLan::session().remote;');
  cpp=replace(cpp,'m_localIP = localIP;', 'm_localIP = GnhLan::session().local;\n\t(void)localIP;');
  cpp=replace(cpp,'m_transport->queueSend(ip, lobbyPort,', 'm_transport->queueSend(GnhLan::session().remote, lobbyPort,');
  cpp=replace(cpp,'m_transport->queueSend(slot->getIP(), lobbyPort,', 'm_transport->queueSend(GnhLan::session().remote, lobbyPort,');
  if (!read(path.join(net,'LANAPICallbacks.cpp')).includes('TheNetwork->setLocalAddress(m_localIP, 8088)'))
    throw Error('Unexpected gameplay endpoint.');
  // Keep the Windows version resource, the pack builder and the runtime
  // ArchiveFileSystem on exactly the same original data set.
  let version = replace(read(rc),'_genonline_git_output(_tag describe --tags --match "v20[0-9][0-9].*" HEAD)',
    `# GNH 2026-12-30. Use the data version from the matching game.
    set(_tag "${release}")`);
  version=replace(version,'_genonline_git_output(_sha rev-parse HEAD)',
    `_genonline_git_output(_sha rev-parse HEAD)
    if(NOT _sha STREQUAL "${rev}")
        message(FATAL_ERROR "GNH LAN source changed since checkout")
    endif()`);
  let monitor=read(watch);
  const a=monitor.indexOf('        # 0 Hour Remastered: only Generals Online release tags');
  const b=monitor.indexOf('        # >>>',a);
  if (a<0 || b<=a) throw Error('Unexpected release tag calculation in '+watch);
  monitor=monitor.slice(0,a)+`        # GNH 2026-12-30. Pin runtime data compatibility to the original x64 build.
        if(NOT "$ENV{GIT_HEAD_SHA1}" STREQUAL "${rev}")
            message(FATAL_ERROR "GNH LAN source changed during compilation")
        endif()
        set(ENV{GIT_TAG} "${release}")
        set(ENV{GIT_RELEASE_TAG} "${release}")

`+monitor.slice(b);
  for (const [k,v] of Object.entries({COMPANY:'Independent community modification',PRODUCT:'GNH LAN',
      DESCRIPTION:'GNH LAN modified engine 2026-12-30',INTERNAL_NAME:'GNH-LAN64',ORIGINAL_NAME:'GNH-LAN64.exe'})) {
    const [line,...more] = version.split('\n').filter(l=>l.trim().startsWith('set(GENONLINE_'+k+' "Zero Hour Remastered"') || l.trim().startsWith('set(GENONLINE_'+k+' "ZeroHourRemastered'));
    if(!line || more.length) throw Error('Unknown resource '+k);
    version=replace(version,line,'        set(GENONLINE_'+k+' "'+v+'")');
  }
  fs.copyFileSync(path.join(__dirname,'GnhLan.h'),path.join(net,'GnhLan.h'),fs.constants.COPYFILE_EXCL);
  fs.writeFileSync(src,cpp.replace(/\n/g,'\r\n'),'latin1');
  fs.writeFileSync(rc,version,'latin1');
  fs.writeFileSync(watch,monitor,'latin1');
}
function run(cwd,command,args,quiet=false) {
  const r=spawnSync(command,args,{cwd,encoding:'utf8',stdio:quiet?['ignore','pipe','inherit']:'inherit'});
  if(r.error) throw r.error;
  if(r.status!==0) throw Error(command+' '+args[0]+' failed in '+cwd+' (exit '+r.status+').');
  return quiet?r.stdout.trim():'';
}
function sourceTree(work,git) {
  const cache=path.join(work,'engine');
  const src=path.join(work,'src-r2');
  const marker=path.join(work,'patched-r2.json');
  const settings=['-c','core.autocrlf=false','-c','core.longpaths=true'];
  const query=(cwd,args)=>run(cwd,git,args,true);
  const head=cwd=>query(cwd,['rev-parse','--verify','HEAD']);
  if (!fs.existsSync(src)) {
    // Use a clean worktree, preserving even an unfinished or edited first build.
    const reuse=fs.existsSync(path.join(cache,'.git')) &&
      spawnSync(git,['cat-file','-e',rev+'^{commit}'],{cwd:cache,stdio:'ignore'}).status===0;
    if (reuse) {
      console.log('[GNH LAN] Reusing cached source objects in '+cache);
      run(cache,git,[...settings,'worktree','add','--detach',src,rev]);
    } else {
      console.log('[GNH LAN] Fetching exact source revision '+rev);
      run(work,git,['clone','--no-checkout','-c','core.autocrlf=false','-c','core.longpaths=true',origin,src]);
      run(src,git,['checkout','--detach',rev]);
    }
  }
  if (!fs.existsSync(path.join(src,'.git'))) throw Error('Incomplete source checkout in '+src);
  const actual=head(src);
  console.log('[GNH LAN] Source HEAD '+actual);
  if (actual!==rev) throw Error('Expected '+rev+', found '+actual+' in '+src+'. Existing files preserved.');
  const desc=query(src,['describe','--always','--tags','--match','v20[0-9][0-9].*','HEAD']);
  console.log('[GNH LAN] Git describes this checkout as '+desc);
  console.log('[GNH LAN] Original x64 compatibility '+release+' / '+pack);
  const paths=['Core/GameEngine/Source/GameNetwork/LANAPI.cpp','Core/GameEngine/Source/GameNetwork/GnhLan.h',
    'GenOnline/cmake/version-info.cmake',watcher];
  const stamp=()=>JSON.stringify([rev,release,sha(Buffer.from(prepare.toString().replace(/\r\n/g,'\n'))),
    ...[path.join(__dirname,'GnhLan.h'),...paths.map(p=>path.join(src,p))].map(p=>sha(fs.readFileSync(p)))]);
  if (!fs.existsSync(marker)){
    prepare(src);
    fs.writeFileSync(marker,stamp(),{flag:'wx'});
  } else if (fs.readFileSync(marker,'utf8')!==stamp()) {
    throw Error('Modified GNH LAN sources detected in '+src+'. Check '+marker+'. No files overwritten.');
  }
  return src;
}
function build(){
  if(process.platform!=='win32' || process.env.VSCMD_ARG_TGT_ARCH!=='x64') throw Error('Run build-gnh-lan.cmd on Windows x64.');
  const work=path.join(process.env.LOCALAPPDATA,'GNH','lan164');
  const win=require('./windows-tools.cjs');
  const check=process.argv.includes('--check');
  const {version,git,cmake,ninja}=win.select(work,check,run);
  if (check) {
    console.log('[OK] Build tools found. No downloads or build performed.');
    return;
  }
  const dest=path.resolve(__dirname,'../../src-tauri/target/gnh-lan-164');
  fs.mkdirSync(work,{recursive:true});
  const vcpkg=process.env.GNH_VCPKG_ROOT || path.join(work,'vcpkg');
  if (!fs.existsSync(path.join(vcpkg,'scripts/buildsystems/vcpkg.cmake'))) {
    if (process.env.GNH_VCPKG_ROOT) throw Error('GNH_VCPKG_ROOT must point to a complete vcpkg checkout.');
    run(work,git,['clone','https://github.com/microsoft/vcpkg.git',vcpkg]);
    run(vcpkg,git,['checkout','--detach','b61d33065508ba0d5e393206abb3cb2366299699']);
  }
  process.env.VCPKG_DISABLE_METRICS='1';
  if(!fs.existsSync(path.join(vcpkg,'vcpkg.exe')))
    run(vcpkg,'cmd.exe',['/d','/c','bootstrap-vcpkg.bat','-disableMetrics']);
  process.env.VCPKG_ROOT=vcpkg.replaceAll('\\','/');
  const src=sourceTree(work,git);
  const triplets=win.overlay(src,work,version);
  const out=path.join(work,'out-r2-'+version);
  const unix=p=>p.replaceAll('\\','/');
  run(src,cmake,['--preset','win64-vcpkg','-B',out,'-DRTS_BUILD_OPTION_REMASTER_OFFLINE=ON','-DRTS_BUILD_OPTION_REMASTER_PORTABLE=ON',
    '-DCMAKE_MAKE_PROGRAM='+unix(ninja),'-DGIT_EXECUTABLE='+unix(git),
    '-DVCPKG_OVERLAY_TRIPLETS='+unix(triplets),
    '-DVCPKG_INSTALL_OPTIONS=--x-buildtrees-root='+unix(path.join(work,'bt-'+version))]);
  run(src,cmake,['--build',out,'--config','Release','--target','z_generals','--parallel',process.env.GNH_BUILD_JOBS||'4']);
  const exe=path.join(out,'GeneralsMD/Release/ZeroHourRemastered64.exe');
  const data=fs.readFileSync(exe);
  if (!data.includes(Buffer.from(release)) || !data.includes(Buffer.from(pack,'utf16le')))
    throw Error('Unexpected game data metadata in '+exe+'. Expected '+release+' and '+pack+'.');
  if (!data.includes(Buffer.from('GNH_LAN_SLOT')) || !data.includes(Buffer.from('GNH LAN modified engine','utf16le')) ||
      !data.includes(Buffer.from(rev,'utf16le')) ||
      data.readUInt16LE(data.readUInt32LE(60)+4)!==0x8664) throw Error('Wrong engine output, version or architecture.');
  fs.mkdirSync(dest,{recursive:true});
  fs.writeFileSync(path.join(dest,'GNH-LAN64.exe'),data);
  console.log('Prepared optional GNH-LAN64.exe for separate distribution. SHA256 '+sha(data));
}
module.exports={prepare,sourceTree};
if(require.main===module) {try {build()} catch(e){console.error('[GNH LAN ERROR] '+e.message);process.exitCode=1;}}
