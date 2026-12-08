//! Explicit, hash-guarded low-ping + native 16 Hz player update patch.
//! Called only by the Patch command, never by HOST/JOIN or game launch.
use sha2::{Digest, Sha256};
use std::{fs::{self, File, OpenOptions}, io::{self, Read, Seek, SeekFrom, Write}, path::{Path, PathBuf}, sync::Mutex};
struct Change { offset: usize, before: &'static str, after: &'static str }
struct PlayerUpdate { only: &'static str, combined: &'static str, changes: &'static [Change] }
struct Spec { name: &'static str, size: usize, original: &'static str, patched: &'static str, changes: &'static [Change], player: Option<&'static PlayerUpdate> }
include!("longbow2_patch_data.rs");
static PATCHING: Mutex<()> = Mutex::new(());
const BACKUP_DIR: &str = "gnh-longbow-backups";
fn digest(bytes: &[u8]) -> String { format!("{:x}", Sha256::digest(bytes)) }
fn error(message: impl Into<String>) -> io::Error { io::Error::other(message.into()) }
fn hex(text: &str) -> io::Result<Vec<u8>> {
    if text.len()%2 != 0 { return Err(error("Invalid patch data.")); }
    text.as_bytes().chunks_exact(2).map(|p| {
        let a=(p[0] as char).to_digit(16).ok_or_else(||error("Invalid patch hex."))?;
        let b=(p[1] as char).to_digit(16).ok_or_else(||error("Invalid patch hex."))?;
        Ok((a*16+b) as u8)
    }).collect()
}
fn target(root: &Path, name: &str) -> io::Result<PathBuf> {
    let mut found=Vec::new();
    for entry in fs::read_dir(root)? {
        let entry=entry?;
        if entry.file_name().to_str().is_some_and(|n|n.eq_ignore_ascii_case(name)) { found.push(entry.path()); }
    }
    if found.len()!=1 { return Err(error(format!("Expected one installed {name}; found {}. This patch requires the complete supported 2.09F file set.",found.len()))); }
    let path=found.pop().unwrap();
    if !fs::symlink_metadata(&path)?.file_type().is_file() { return Err(error(format!("{} must be a regular game file.",path.display()))); }
    Ok(path)
}
fn open_exclusive(path: &Path) -> io::Result<File> {
    let mut options=OpenOptions::new(); options.read(true).write(true);
    #[cfg(windows)] { use std::os::windows::fs::OpenOptionsExt; options.share_mode(0); }
    options.open(path).map_err(|e|error(format!("Could not exclusively open {}: {e}. Close the game and retry.",path.display())))
}
fn change_image(bytes: &mut [u8], changes: &[Change]) -> io::Result<()> {
    for patch in changes {
        let before=hex(patch.before)?; let after=hex(patch.after)?;
        let end=patch.offset.checked_add(before.len()).ok_or_else(||error("Patch offset overflow."))?;
        if before.len()!=after.len() || end>bytes.len() || bytes[patch.offset..end]!=before { return Err(error("Patch signature mismatch.")); }
        bytes[patch.offset..end].copy_from_slice(&after);
    }
    Ok(())
}
struct Image { patched: Option<Vec<u8>>, low_ping_added: bool, player_added: bool }
fn transform(bytes: &[u8], spec: &Spec) -> io::Result<Image> {
    if bytes.len()!=spec.size { return Err(error(format!("Unsupported {} size; expected the supported 2.09F build.",spec.name))); }
    let hash=digest(bytes);
    let (low_ping,player)=if hash==spec.original { (false,false) }
        else if hash==spec.patched { (true,false) }
        else if let Some(p)=spec.player {
            if hash==p.only { (false,true) } else if hash==p.combined { (true,true) }
            else { return Err(error(format!("Unsupported {} SHA-256 {hash}. No game files were changed; use the supported original, low-ping, TEST4 or combined 2.09F build.",spec.name))); }
        } else { return Err(error(format!("Unsupported {} SHA-256 {hash}. No game files were changed; use the supported original or low-ping 2.09F build.",spec.name))); };
    let low_ping_added=!low_ping;
    let player_added=spec.player.is_some() && !player;
    if !low_ping_added && !player_added { return Ok(Image{patched:None,low_ping_added,player_added}); }
    let mut result=bytes.to_vec();
    if low_ping_added { change_image(&mut result,spec.changes)?; }
    if player_added { change_image(&mut result,spec.player.unwrap().changes)?; }
    let expected=spec.player.map_or(spec.patched,|p|p.combined);
    if digest(&result)!=expected { return Err(error("Patch output failed its SHA-256 verification. No game files were changed.")); }
    Ok(Image{patched:Some(result),low_ping_added,player_added})
}
struct Plan { path: PathBuf, backup: Option<PathBuf>, file: File, original: Vec<u8>, patched: Option<Vec<u8>> }
#[derive(Debug,Default,PartialEq)]
struct Summary { changed: usize, already: usize, low_ping_added: usize, low_ping_already: usize, player_added: usize, player_already: usize }
fn write_image(file: &mut File, bytes: &[u8]) -> io::Result<()> {
    file.seek(SeekFrom::Start(0))?; file.write_all(bytes)?; file.sync_all()
}
fn read_image(file: &mut File, size: usize) -> io::Result<Vec<u8>> {
    if file.metadata()?.len()!=size as u64 { return Err(error("Game file size differs from the supported build or changed during patching. No further files were written.")); }
    file.seek(SeekFrom::Start(0))?; let mut bytes=vec![0;size]; file.read_exact(&mut bytes)?; Ok(bytes)
}
fn backup_directory(root: &Path) -> io::Result<PathBuf> {
    let path=root.join(BACKUP_DIR);
    match fs::create_dir(&path) {
        Ok(())=>{}, Err(e) if e.kind()==io::ErrorKind::AlreadyExists=>{}, Err(e)=>return Err(e),
    }
    if !fs::symlink_metadata(&path)?.file_type().is_dir() { return Err(error(format!("{} must be a regular backup directory.",path.display()))); }
    Ok(path)
}
fn save_snapshot(directory: &Path, name: &str, bytes: &[u8]) -> io::Result<PathBuf> {
    let base=format!("{name}.{}",digest(bytes));
    for slot in 0..1000 {
        let path=directory.join(if slot==0 {format!("{base}.bak")} else {format!("{base}.{slot}.bak")});
        match OpenOptions::new().write(true).create_new(true).open(&path) {
            Ok(mut file)=>{
                file.write_all(bytes)?; file.sync_all()?; drop(file);
                if fs::read(&path)?!=bytes { return Err(error("Backup read-back verification failed.")); }
                return Ok(path);
            },
            Err(e) if e.kind()==io::ErrorKind::AlreadyExists=>{
                // Preserve conflicting snapshots and choose a fresh name.
                let metadata=fs::symlink_metadata(&path)?;
                if metadata.file_type().is_file() && metadata.len()==bytes.len() as u64 && fs::read(&path)?==bytes { return Ok(path); }
            },
            Err(e)=>return Err(e),
        }
    }
    Err(error("No free verified backup filename is available."))
}
fn commit(plans: &mut [Plan], mut write: impl FnMut(&mut File,&[u8])->io::Result<()>) -> io::Result<()> {
    let mut attempted=Vec::new();
    for i in 0..plans.len() {
        if plans[i].patched.is_none() { continue; }
        attempted.push(i);
        let result=(|| {
            let p=&mut plans[i]; let bytes=p.patched.as_ref().unwrap();
            write(&mut p.file,bytes)?;
            if read_image(&mut p.file,bytes.len())?!=*bytes { return Err(error("Patched file read-back verification failed.")); }
            Ok(())
        })();
        if let Err(failure)=result {
            let mut failed=Vec::new();
            for index in &attempted {
                let p=&mut plans[*index];
                let restored=write_image(&mut p.file,&p.original).and_then(|_|read_image(&mut p.file,p.original.len()));
                if !restored.is_ok_and(|bytes|bytes==p.original) { failed.push(format!("{} from {}",p.path.display(),p.backup.as_ref().unwrap().display())); }
            }
            return Err(error(if failed.is_empty() {
                format!("Patch failed: {failure}. Every attempted game-file write was rolled back; verified backups were kept.")
            } else { format!("Patch failed: {failure}. Restore these files from their verified backups: {}",failed.join(", ")) }));
        }
    }
    Ok(())
}
fn apply_specs(root: &Path, specs: &[Spec], write: impl FnMut(&mut File,&[u8])->io::Result<()>) -> io::Result<Summary> {
    let mut plans=Vec::new(); let mut summary=Summary::default();
    // Hold and validate every image, including already patched files, before
    // creating backups or changing a game file. Windows handles are exclusive.
    for spec in specs {
        let path=target(root,spec.name)?; let mut file=open_exclusive(&path)?;
        let original=read_image(&mut file,spec.size)?;
        let image=transform(&original,spec)?;
        if image.patched.is_some() { summary.changed+=1; } else { summary.already+=1; }
        if image.low_ping_added { summary.low_ping_added+=1; } else { summary.low_ping_already+=1; }
        if spec.player.is_some() {
            if image.player_added { summary.player_added+=1; } else { summary.player_already+=1; }
        }
        plans.push(Plan{path,backup:None,file,original,patched:image.patched});
    }
    if summary.changed!=0 {
        let save=(|| {
            let directory=backup_directory(root)?;
            for (p,spec) in plans.iter_mut().zip(specs) {
                if p.patched.is_some() { p.backup=Some(save_snapshot(&directory,spec.name,&p.original)?); }
            }
            Ok::<_,io::Error>(())
        })();
        if let Err(e)=save { return Err(error(format!("Could not save all verified backups: {e}. No game files were changed. Existing backups were kept."))); }
    }
    for p in &mut plans {
        if read_image(&mut p.file,p.original.len())?!=p.original { return Err(error("Game files changed after validation. No game files were patched.")); }
    }
    commit(&mut plans,write)?;
    Ok(summary)
}
pub fn apply(executable: &Path) -> Result<String,String> {
    let _guard=PATCHING.lock().map_err(|_|"Longbow patch lock is unavailable.")?;
    let name=executable.file_name().and_then(|n|n.to_str()).unwrap_or_default();
    if !name.eq_ignore_ascii_case("Longbow2x64.exe") && !name.eq_ignore_ascii_case("LB2.exe") { return Err("Select the installed Longbow2x64.exe or LB2.EXE first.".into()); }
    if !executable.is_file() { return Err("Selected Longbow 2 executable does not exist.".into()); }
    let root=executable.parent().ok_or("Longbow 2 game directory is unavailable.")?;
    let s=apply_specs(root,SPECS,write_image).map_err(|e|e.to_string())?;
    let status=if s.changed==0 {"already installed and verified"} else {"applied and verified"};
    Ok(format!("Longbow 2 Patch {status}: {} file(s) updated, {} already complete. Low-ping: {} updated, {} already installed. FLIGHT3 16 Hz player updates (TEST4): {} updated, {} already installed. Pre-patch snapshots for modified files: {BACKUP_DIR}. Earlier backups were preserved. Apply Patch on both PCs before playing.",s.changed,s.already,s.low_ping_added,s.low_ping_already,s.player_added,s.player_already))
}
#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicU64,Ordering};
    static NEXT:AtomicU64=AtomicU64::new(0);
    struct Temp(PathBuf); impl Drop for Temp { fn drop(&mut self){let _=fs::remove_dir_all(&self.0);} }
    fn hash(bytes:&[u8])->&'static str {Box::leak(digest(bytes).into_boxed_str())}
    fn fixture()->(Temp,Vec<Spec>){
        let root=std::env::temp_dir().join(format!("gnh-longbow-patch-{}-{}",std::process::id(),NEXT.fetch_add(1,Ordering::Relaxed)));
        fs::create_dir_all(&root).unwrap();
        let player=Box::leak(Box::new(PlayerUpdate{only:hash(b"abcdef12"),combined:hash(b"abXYef12"),changes:&[Change{offset:6,before:"6768",after:"3132"}]}));
        let mut specs=Vec::new();
        for (name,update) in [("FLIGHT3.DLE",Some(&*player)),("WRAPDLL.DLE",None)] {
            fs::write(root.join(name),b"abcdefgh").unwrap();
            specs.push(Spec{name,size:8,original:hash(b"abcdefgh"),patched:hash(b"abXYefgh"),changes:&[Change{offset:2,before:"6364",after:"5859"}],player:update});
        }
        (Temp(root),specs)
    }
    #[test] fn all_four_player_states_and_other_low_ping_mixtures_converge_without_rewriting_complete_files(){
        for (bytes,low,player) in [(b"abcdefgh",1,1),(b"abXYefgh",0,1),(b"abcdef12",1,0),(b"abXYef12",0,0)] {
            for wrap_patched in [false,true] {
                let(root,specs)=fixture();fs::write(root.0.join("FLIGHT3.DLE"),bytes).unwrap();
                if wrap_patched {fs::write(root.0.join("WRAPDLL.DLE"),b"abXYefgh").unwrap();}
                let s=apply_specs(&root.0,&specs,write_image).unwrap();
                assert_eq!(s.low_ping_added,low+usize::from(!wrap_patched));assert_eq!(s.player_added,player);
                assert_eq!(fs::read(root.0.join("FLIGHT3.DLE")).unwrap(),b"abXYef12");
                assert_eq!(fs::read(root.0.join("WRAPDLL.DLE")).unwrap(),b"abXYefgh");
                let repeated=apply_specs(&root.0,&specs,|_,_|panic!("Complete image must not be written")).unwrap();
                assert_eq!(repeated,Summary{changed:0,already:2,low_ping_added:0,low_ping_already:2,player_added:0,player_already:1});
            }
        }
    }
    #[test] fn stale_legacy_and_conflicting_new_backups_are_preserved_while_valid_game_is_patched(){
        let(root,specs)=fixture();fs::write(root.0.join("FLIGHT3.DLE"),b"abXYefgh").unwrap();
        for suffix in [".gnh-low-ping-original",".gnh-player16-test4-backup"] {fs::write(root.0.join(format!("FLIGHT3.DLE{suffix}")),b"old pristine backup").unwrap();}
        let directory=backup_directory(&root.0).unwrap();let conflicting=directory.join(format!("FLIGHT3.DLE.{}.bak",digest(b"abXYefgh")));
        fs::write(&conflicting,b"keep corrupt snapshot").unwrap();
        assert_eq!(apply_specs(&root.0,&specs,write_image).unwrap().changed,2);
        assert_eq!(fs::read(conflicting).unwrap(),b"keep corrupt snapshot");
        assert_eq!(fs::read(directory.join(format!("FLIGHT3.DLE.{}.1.bak",digest(b"abXYefgh")))).unwrap(),b"abXYefgh");
        for suffix in [".gnh-low-ping-original",".gnh-player16-test4-backup"] {assert_eq!(fs::read(root.0.join(format!("FLIGHT3.DLE{suffix}"))).unwrap(),b"old pristine backup");}
    }
    #[test] fn valid_snapshot_is_reused_and_backup_path_failure_prevents_all_game_writes(){
        let(root,specs)=fixture();let directory=backup_directory(&root.0).unwrap();
        let first=save_snapshot(&directory,"FLIGHT3.DLE",b"abcdefgh").unwrap();
        assert_eq!(save_snapshot(&directory,"FLIGHT3.DLE",b"abcdefgh").unwrap(),first);
        assert_eq!(fs::read_dir(&directory).unwrap().count(),1);
        fs::remove_dir_all(directory).unwrap();fs::write(root.0.join(BACKUP_DIR),b"keep").unwrap();
        assert!(apply_specs(&root.0,&specs,write_image).unwrap_err().to_string().contains("No game files were changed"));
        for spec in &specs {assert_eq!(fs::read(root.0.join(spec.name)).unwrap(),b"abcdefgh");}
    }
    #[test] fn unknown_file_or_missing_variant_prevents_every_game_write_and_backup(){
        let(root,specs)=fixture();fs::write(root.0.join("WRAPDLL.DLE"),b"unknown!").unwrap();
        assert!(apply_specs(&root.0,&specs,write_image).unwrap_err().to_string().contains("Unsupported"));
        assert_eq!(fs::read(root.0.join("FLIGHT3.DLE")).unwrap(),b"abcdefgh");assert!(!root.0.join(BACKUP_DIR).exists());
        fs::remove_file(root.0.join("WRAPDLL.DLE")).unwrap();assert!(apply_specs(&root.0,&specs,write_image).is_err());
        assert!(!root.0.join(BACKUP_DIR).exists());
    }
    #[test] fn partial_second_write_failure_rolls_back_both_files_to_their_actual_pre_patch_state(){
        let(root,specs)=fixture();fs::write(root.0.join("FLIGHT3.DLE"),b"abXYefgh").unwrap();let mut count=0;
        let result=apply_specs(&root.0,&specs,|file,bytes|{count+=1;if count==2{file.seek(SeekFrom::Start(0))?;file.write_all(b"!")?;return Err(error("simulated device failure"));}write_image(file,bytes)});
        assert!(result.unwrap_err().to_string().contains("rolled back"));
        for(name,bytes)in[("FLIGHT3.DLE",b"abXYefgh"),("WRAPDLL.DLE",b"abcdefgh")] {
            assert_eq!(fs::read(root.0.join(name)).unwrap(),bytes);
            assert_eq!(fs::read(root.0.join(BACKUP_DIR).join(format!("{name}.{}.bak",digest(bytes)))).unwrap(),bytes);
        }
    }
    #[test] fn public_entrypoint_rejects_another_game_or_an_incomplete_installation(){
        let(root,_)=fixture();let wrong=root.0.join("OtherGame.exe");fs::write(&wrong,[]).unwrap();
        assert!(apply(&wrong).unwrap_err().contains("Select the installed"));
        let executable=root.0.join("Longbow2x64.exe");fs::write(&executable,[]).unwrap();
        assert!(apply(&executable).unwrap_err().contains("Game file size differs"));
        assert_eq!(fs::read(root.0.join("FLIGHT3.DLE")).unwrap(),b"abcdefgh");
    }
    #[test]
    #[ignore = "requires the maintainer's original 2.09F game files; never distributed"]
    fn supplied_game_images_all_four_states_and_real_entrypoint_match_verified_outputs() {
        let source=PathBuf::from(std::env::var_os("GNH_LONGBOW2_ORIGINAL_FIXTURES").expect("Set GNH_LONGBOW2_ORIGINAL_FIXTURES"));
        for state in 0..4 {
            let(root,_)=fixture();
            for (index,spec) in SPECS.iter().enumerate() {
                let mut bytes=fs::read(target(&source,spec.name).unwrap()).unwrap();
                assert_eq!(bytes.len(),spec.size);assert_eq!(digest(&bytes),spec.original);
                if (spec.player.is_some() && state&1!=0) || (spec.player.is_none() && index%2!=0) { change_image(&mut bytes,spec.changes).unwrap(); }
                if spec.player.is_some() && state&2!=0 { change_image(&mut bytes,spec.player.unwrap().changes).unwrap(); }
                fs::write(root.0.join(spec.name),bytes).unwrap();
            }
            fs::write(root.0.join("FLIGHT3.DLE.gnh-player16-test4-backup"),b"legacy backup must remain unchanged").unwrap();
            let executable=root.0.join("Longbow2x64.exe");fs::write(&executable,b"runtime kept unchanged").unwrap();
            assert!(apply(&executable).unwrap().contains("applied and verified"));
            assert!(apply(&executable).unwrap().contains("already installed and verified"));
            for spec in SPECS {
                assert_eq!(digest(&fs::read(root.0.join(spec.name)).unwrap()),spec.player.map_or(spec.patched,|p|p.combined));
            }
            assert_eq!(fs::read(executable).unwrap(),b"runtime kept unchanged");
            assert_eq!(fs::read(root.0.join("FLIGHT3.DLE.gnh-player16-test4-backup")).unwrap(),b"legacy backup must remain unchanged");
        }
    }

}
