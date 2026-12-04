//! One owned Java process. Its stdin is the only administration channel.
use crate::minecraft_options::Options;
use std::{io::{BufRead,BufReader,Write},process::{Child,ChildStdin},sync::{Arc,Mutex,atomic::{AtomicBool,Ordering}},thread::JoinHandle,time::{Instant,Duration}};
pub type Log=Arc<dyn Fn(String)+Send+Sync>;
pub struct Owned {pub child:Child,input:Arc<Mutex<ChildStdin>>,ready:Arc<AtomicBool>,readers:Vec<JoinHandle<()>>,log:Log,closed:bool}
fn send(input:&Arc<Mutex<ChildStdin>>,c:&str)->Result<(),String>{let mut p=input.lock().map_err(|_|"Minecraft console lock failed.")?;writeln!(p,"{c}").and_then(|_|p.flush()).map_err(|e|e.to_string())}
impl Owned{
 pub fn new(mut child:Child,o:&Options,log:Log)->Result<Self,String>{let input=Arc::new(Mutex::new(child.stdin.take().ok_or("Minecraft stdin unavailable.")?));let ready=Arc::new(AtomicBool::new(false));let initializing=Arc::new(AtomicBool::new(false));let mut readers=Vec::new();
 macro_rules! reader{($pipe:expr)=>{if let Some(pipe)=$pipe{let input=input.clone();let ready=ready.clone();let initializing=initializing.clone();let log=log.clone();let commands=o.access_commands();readers.push(std::thread::spawn(move||{let mut r=BufReader::new(pipe);let mut b=Vec::new();loop{b.clear();match r.read_until(b'\n',&mut b){Ok(0)|Err(_)=>break,_=>{let text=String::from_utf8_lossy(&b);let text=text.trim_end();if !text.is_empty(){log(format!("[Minecraft] {text}"));}if text.contains("Done (")&&!initializing.swap(true,Ordering::SeqCst){for c in &commands{match send(&input,c){Ok(())=>log(format!("Minecraft console: {c}")),Err(e)=>log(format!("Minecraft administration failed: {e}"))}}ready.store(true,Ordering::SeqCst);}}}}}));}};}
 reader!(child.stdout.take());reader!(child.stderr.take());Ok(Self{child,input,ready,readers,log,closed:false})
 }
 pub fn ready(&self)->bool{self.ready.load(Ordering::SeqCst)}
 pub fn alive(&mut self)->Result<bool,String>{self.child.try_wait().map(|v|v.is_none()).map_err(|e|e.to_string())}
 pub fn send(&self,c:&str)->Result<(),String>{if c.is_empty()||c.len()>1024||c.chars().any(char::is_control){return Err("Enter one Minecraft console command (up to 1024 characters).".into())}send(&self.input,c)}
 pub fn close(&mut self){if self.closed{return}if self.child.try_wait().ok().flatten().is_none(){let _=send(&self.input,"stop");let end=Instant::now()+Duration::from_secs(90);while Instant::now()<end&&self.child.try_wait().ok().flatten().is_none(){std::thread::sleep(Duration::from_millis(100));}if self.child.try_wait().ok().flatten().is_none(){(self.log)("Minecraft did not exit after 90 seconds; closing only its owned Java process. Check the last world save.".into());let _=self.child.kill();}}let _=self.child.wait();for r in self.readers.drain(..){let _=r.join();}self.closed=true;}
}
impl Drop for Owned{fn drop(&mut self){self.close();}}
