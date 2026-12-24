/* Exercise the actual native launcher, including real child arguments and HOST/JOIN lifetime. */
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
function run(command,args,env=process.env){const r=spawnSync(command,args,{encoding:'utf8',env});if(r.error)throw r.error;if(r.status!==0)throw Error(r.stderr||r.stdout||'Native launcher check failed');process.stdout.write(r.stdout);}
function compile(input,output,test=false){const args=['--edition=2021',input,'-o',output];if(test)args.push('--test');if(process.env.GNH_RUST_SYSROOT)args.push('--sysroot',process.env.GNH_RUST_SYSROOT);run(process.env.GNH_RUSTC||'rustc',args);}
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'gnh-dosbox-check-'));
try {
 const suffix=process.platform==='win32'?'.exe':'',recorder=path.join(temp,'recorder'+suffix),source=path.join(temp,'recorder.rs');
 fs.writeFileSync(source,`use std::{env,fs,path::PathBuf,time::{Duration,Instant}};
fn main(){let dir=PathBuf::from(env::var_os("GNH_DOSBOX_TEST_DIR").unwrap());let pid=std::process::id();fs::write(dir.join(format!("{pid}.args")),env::args().skip(1).collect::<Vec<_>>().join("\\n")).unwrap();
let start=Instant::now();while !dir.join(format!("{pid}.release")).is_file(){if start.elapsed()>Duration::from_secs(10){std::process::exit(99);}std::thread::sleep(Duration::from_millis(5));}std::process::exit(17);}
`);
 const flowTests=path.join(temp,'dosbox-flow-tests'+suffix);
 compile(path.join(root,'src-tauri/src/dosbox_flow.rs'),flowTests,true);
 run(flowTests,[]);
 compile(source,recorder);const tests=path.join(temp,'launcher-tests'+suffix);compile(path.join(root,'src-tauri/src/dosbox_launcher.rs'),tests,true);
 run(tests,['--include-ignored'],{...process.env,GNH_DOSBOX_TEST_EXE:recorder,GNH_DOSBOX_TEST_DIR:temp});
 console.log('PASS: ordinary DOSBox IPX/NullModem, DD2 Daum boot, scoped INI migration and real child lifetimes.');
} finally {fs.rmSync(temp,{recursive:true,force:true});}
