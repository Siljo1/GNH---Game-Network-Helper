/* Compile production flow isolation + Windows watcher; execute x64 hook bytes. */
const fs=require('node:fs'), path=require('node:path'), os=require('node:os');
const {spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'); const temp=fs.mkdtempSync(path.join(os.tmpdir(),'gnh-lobby-'));
try {
  const watcher=fs.readFileSync(path.join(root,'src-tauri/src/lobby_hooks.rs'),'utf8')
    .replace(/#\[tauri::command\]/g,'').replace(/#\[cfg\(windows\)\]/g,'')
    .replace(/#\[cfg\(not\(windows\)\)\]\s*\{\s*let _ = \(app, path, args, host\);\s*Err\("Worms Remastered LAN routing requires Windows\."\.into\(\)\)\s*\}/,'')
    .replace(/#\[cfg\(not\(windows\)\)\]\s*\{ let _=\(app,path,args,profile,game_port,helper_port\); return Err\("Game lobby hooks require Windows\."\.into\(\)\); \}/,'');
  fs.writeFileSync(path.join(temp,'watcher.rs'),watcher);
  const code='#![allow(dead_code,non_snake_case,unused_imports)]\n'
    +`#[path=${JSON.stringify(path.join(root,'src-tauri/src/lobby_route.rs'))}] mod lobby_route;\n`
    +`#[path=${JSON.stringify(path.join(root,'src-tauri/src/games/profiles/worms_world_party_remastered.rs'))}] mod worms_world_party_remastered;\n`
    +`#[path=${JSON.stringify(path.join(temp,'watcher.rs'))}] mod watcher;\n`
    +fs.readFileSync(path.join(__dirname,'tests/lobby-route.rs'),'utf8').replace('/* BATCH_ROUTE */', `#[path=${JSON.stringify(path.join(root,'src-tauri/src/games/batch_lan.rs'))}] pub mod batch_lan;`);
  const input=path.join(temp,'checks.rs'), binary=path.join(temp,'checks'+(process.platform==='win32'?'.exe':''));
  fs.writeFileSync(input,code);
  const args=['--edition=2021','--test',input,'-o',binary];
  if(process.env.GNH_RUST_SYSROOT)args.push('--sysroot',process.env.GNH_RUST_SYSROOT);
  for(const [cmd,argv] of [[process.env.GNH_RUSTC||'rustc',args],[binary,['--test-threads=1']]]){
    const result=spawnSync(cmd,argv,{encoding:'utf8',timeout:60000});
    if(result.error)throw result.error;
    process.stdout.write(result.stdout||'');process.stderr.write(result.stderr||'');
    if(result.status!==0){process.exitCode=1;break;}
  }
} finally {fs.rmSync(temp,{recursive:true,force:true});}
