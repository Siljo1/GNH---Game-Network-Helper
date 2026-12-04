"""Execute production DirectPlay wrappers with native vtable lifetime changes.
Optional dependency: unicorn. No game files are used or modified by this test.
"""
from pathlib import Path
import os,struct,subprocess,tempfile
from unicorn import Uc,UC_ARCH_X86,UC_MODE_32,UC_HOOK_CODE,UC_PROT_READ,UC_PROT_WRITE
from unicorn.x86_const import *
ROOT=Path(__file__).resolve().parents[1]
MODULE=ROOT/'src-tauri/src/games/dp8_session.rs'
if not MODULE.exists():MODULE=ROOT/'tools/patches/0.7.112/dp8_session.rs'
BASE=0x400000; ORIGINAL=0x200000; PROTECT=0x201000; CALLBACK=0x202000; STOP=0x100000; DATA=0x700000; STACK=0x880000
PEER=bytes.fromhex('cfda02511b24d311aea7006097b01411');CLIENT=bytes.fromhex('cdda02511b24d311aea7006097b01411')
ADDRESS=bytes.fromhex('0033788363408a4c9db382830a7feb31');TABLES={('peer',False):0x620000,('peer',True):0x621000,('client',False):0x622000,('client',True):0x623000}
def w32(u,a,n):u.mem_write(a,struct.pack('<I',n&0xffffffff))
def r32(u,a):return struct.unpack('<I',u.mem_read(a,4))[0]
def invoke(u,at,args):
 sp=STACK;u.mem_write(sp,struct.pack('<'+'I'*(len(args)+1),STOP,*args));u.reg_write(UC_X86_REG_ESP,sp)
 preserved=[(UC_X86_REG_EBX,0x12345678),(UC_X86_REG_ESI,0x23456789),(UC_X86_REG_EDI,0x34567890),(UC_X86_REG_EBP,0x45678901)]
 for reg,n in preserved:u.reg_write(reg,n)
 u.emu_start(at,STOP,count=1000000)
 assert u.reg_read(UC_X86_REG_EIP)==STOP,'wrapper failed to return'
 assert u.reg_read(UC_X86_REG_ESP)==sp+4*(len(args)+1),'stdcall stack changed'
 for reg,n in preserved:assert u.reg_read(reg)==n,'nonvolatile register changed'
 return u.reg_read(UC_X86_REG_EAX)
def compile_images():
 with tempfile.TemporaryDirectory(prefix='gnh-dp8-lifecycle-')as tmp:
  src=Path(tmp)/'emit.rs';exe=Path(tmp)/('emit.exe'if os.name=='nt'else'emit')
  src.write_text('''#![allow(dead_code)]
fn append_u32_le(c:&mut Vec<u8>,n:u32){c.extend_from_slice(&n.to_le_bytes());}
fn append_x86_jcc_rel32_placeholder(c:&mut Vec<u8>,op:u8)->usize{let at=c.len();c.extend_from_slice(&[15,op,0,0,0,0]);at}
fn patch_x86_jcc_rel32(c:&mut[u8],at:usize,target:usize)->Result<(),String>{let n=i32::try_from(target as i64-at as i64-6).map_err(|_|"jump")?;c[at+2..at+6].copy_from_slice(&n.to_le_bytes());Ok(())}
#[path="'''+str(MODULE)+'''"]mod production;
fn main(){use std::{io::Write,net::Ipv4Addr};let ip=Ipv4Addr::new(192,168,1,49);assert!(production::image(0xfffffff0,1,1,55020,40000,ip).is_err());assert!(production::image(0x400000,1,1,55020,65535,ip).is_err());assert!(production::image(0x400000,1,1,55021,40000,ip).is_err());let route=std::env::args().nth(1).unwrap().parse().unwrap();let ip=std::env::args().nth(2).unwrap().parse().unwrap();std::io::stdout().write_all(&production::image(0x400000,0x200000,0x201000,route,40000,ip).unwrap()).unwrap();}
''')
  subprocess.run([os.environ.get('GNH_RUSTC','rustc'),'--edition=2021',str(src),'-o',str(exe)],check=True,cwd=tmp)
  return {(route,ip):subprocess.check_output([str(exe),str(route),ip])for route in[55019,55020]for ip in['192.168.1.49','192.168.222.201','172.100.200.201','10.2.3.4']}
class Native:
 def __init__(self,code,port,ip):
  self.u=Uc(UC_ARCH_X86,UC_MODE_32);self.u.mem_map(0x100000,0x800000);self.u.mem_write(BASE,code)
  self.addresses={};self.objects={};self.calls=[];self.fail=None;self.native_hr=0;self.create_hr=0;self.init_hr=0;self.port=port;self.ip=ip;self.qi_hr=0;self.qi_target=None;self.protections={};self.released=[];self.callback_calls=[];self.callback_hr=0
  for vt in TABLES.values():
   for i in range(37):w32(self.u,vt+i*4,0x230000+i*0x100)
   self.u.mem_protect(vt,4096,UC_PROT_READ);self.protections[vt]=2
  for i in range(22):w32(self.u,0x610000+i*4,0x210000+i*0x100)
  self.u.hook_add(UC_HOOK_CODE,self.hook)
 def ret(self,argc,value=0):
  u=self.u;sp=u.reg_read(UC_X86_REG_ESP);dest=r32(u,sp);u.reg_write(UC_X86_REG_EAX,value&0xffffffff);u.reg_write(UC_X86_REG_ESP,sp+4*(argc+1));u.reg_write(UC_X86_REG_EIP,dest)
 def new_address(self,fields=None,owned=True):
  obj=0x600000+len(self.addresses)*0x100;w32(self.u,obj,0x610000)
  self.addresses[obj]={**(fields or {}),'alive':True,'owned':owned};return obj
 def new_object(self,kind,initialized=False):
  obj=0x630000+len(self.objects)*0x100;self.objects[obj]={'kind':kind,'initialized':initialized};w32(self.u,obj,TABLES[kind,initialized]);return obj
 def hook(self,u,pc,size,_):
  sp=u.reg_read(UC_X86_REG_ESP)
  if pc==CALLBACK:
   self.callback_calls.append([r32(u,sp+i*4)for i in range(1,4)]);self.ret(3,self.callback_hr);return
  if pc==ORIGINAL:
   args=[r32(u,sp+i*4)for i in range(1,6)];iid=bytes(u.mem_read(args[3],16))
   if iid==ADDRESS:
    if self.fail=='create':self.ret(5,0x8007000e);return
    obj=self.new_address()
   else:
    if self.create_hr&0x80000000:self.ret(5,self.create_hr);return
    obj=self.new_object('client'if iid==CLIENT else'peer')
   w32(u,args[4],obj);self.ret(5,self.create_hr if iid!=ADDRESS else 0);return
  if pc==PROTECT:
   address,length,new,out=[r32(u,sp+i*4)for i in range(1,5)];assert address in TABLES.values()and length in[37*4,22*4]
   if self.fail=='protect':self.ret(4,0);return
   w32(u,out,self.protections[address]);self.protections[address]=new;u.mem_protect(address,4096,UC_PROT_READ|(UC_PROT_WRITE if new==4 else 0));self.ret(4,1);return
  if 0x210000<=pc<0x212000:
   index=(pc-0x210000)//0x100;this=r32(u,sp+4);a=self.addresses[this];assert a['alive']
   if index==2:a['alive']=False;self.ret(1);return
   if index==5:
    if self.fail=='duplicate':self.ret(2,0x80004005);return
    out=r32(u,sp+8);w32(u,out,self.new_address({k:v for k,v in a.items()if k not in ['alive','owned']}));self.ret(2);return
   if index==13:
    if self.fail=='sp':self.ret(2,0x80004005);return
    a['sp']=bytes(u.mem_read(r32(u,sp+8),16));self.ret(2);return
   if index==18:
    keyptr,data,length,datatype=[r32(u,sp+i*4)for i in[2,3,4,5]];raw=bytearray()
    while bytes(u.mem_read(keyptr,2))!=b'\0\0':raw+=u.mem_read(keyptr,2);keyptr+=2
    key=raw.decode('utf-16le');assert key in['hostname','port','traversalmode']
    if self.fail==key:self.ret(5,0x80004005);return
    a[key]=bytes(u.mem_read(data,length));a[key+'_type']=datatype;self.ret(5);return
   raise AssertionError(('unexpected address method',index))
  if 0x230000<=pc<0x234000:
   index=(pc-0x230000)//0x100;obj=r32(u,sp+4);state=self.objects[obj]
   # Native DirectPlay identity must remain intact before/after initialization.
   assert r32(u,obj)==TABLES[state['kind'],state['initialized']],('native vtable replaced',hex(r32(u,obj)))
   if index==2:self.released.append(obj);self.ret(1);return
   if index==3:
    if not(self.init_hr&0x80000000):
     state['initialize_args']=[r32(u,sp+i*4)for i in range(1,5)];state['initialized']=True;w32(u,obj,TABLES[state['kind'],True])
    self.ret(4,self.init_hr);return
   if index==0:
    iid=bytes(u.mem_read(r32(u,sp+8),16));out=r32(u,sp+12)
    if self.qi_hr&0x80000000:self.ret(3,self.qi_hr);return
    target=self.qi_target or self.new_object('client'if iid==CLIENT else'peer',True);w32(u,out,target);self.ret(3);return
   connect=index==(6 if state['kind']=='peer'else 7);argc=11 if connect and state['kind']=='client'else 12
   args=[r32(u,sp+i*4)for i in range(1,argc+1)];self.calls.append(args)
   host=self.addresses[args[2]];device=self.addresses[args[3]]
   assert host['alive']and device['alive'];assert host['hostname']==(self.ip+'\0').encode('utf-16le');assert host['port']==struct.pack('<I',self.port)
   assert host['hostname_type']==1 and host['port_type']==2 and host['sp']==device['sp']
   if connect:assert host['enum-token']==b'opaque enumeration metadata'
   assert device['adapter-token']==b'native device metadata','native device settings lost'
   assert device['traversalmode']==b'\0'*4 and device['traversalmode_type']==2
   self.ret(argc,self.native_hr)
 def create(self,iid):
  self.u.mem_write(DATA,iid);w32(self.u,DATA+0x20,0)
  hr=invoke(self.u,BASE+0x400,[DATA+0x40,0,1,DATA,DATA+0x20]);return hr,r32(self.u,DATA+0x20)
 def call(self,obj,slot,args):return invoke(self.u,r32(self.u,r32(self.u,obj)+slot*4),[obj]+args)
 def args(self,argc,connect):
  host=self.new_address({'enum-token':b'opaque enumeration metadata'},False)if connect else 0
  device=self.new_address({'adapter-token':b'native device metadata','traversalmode':struct.pack('<I',2)},False)
  return[DATA+0x500,host,device]+[DATA+0x600+i*4 for i in range(argc-4)]
 def clean(self):return all(not a['alive']for a in self.addresses.values()if a['owned'])
if __name__=='__main__':
 images=compile_images();checks=3
 for (route,ip),code in images.items():
  for iid,kind,enum,connect,argc in[(PEER,'peer',25,6,12),(CLIENT,'client',5,7,11)]:
   n=Native(code,40000 if route==55019 else 40001,ip);hr,obj=n.create(iid);assert hr==0 and r32(n.u,obj)==TABLES[kind,False];checks+=1
   assert n.call(obj,3,[DATA+0x300,CALLBACK,0])==0
   assert r32(n.u,obj)==TABLES[kind,True]and r32(n.u,TABLES[kind,True]+enum*4)>=BASE
   assert all(v==2 for v in n.protections.values());checks+=1
   # All callbacks retain the exact original context and message buffer.
   callback=n.objects[obj]['initialize_args'];assert callback[1]!=DATA+0x300 and callback[2]==BASE+0x3000
   for message in [0xffff000b,0xffff0003,0xffff0005,0xffff0011]:
    payload=struct.pack('<IIII',16,0x1234,0x5678,0x88780030);n.u.mem_write(DATA+0x900,payload);n.callback_hr=0x88780040
    assert invoke(n.u,callback[2],[callback[1],message,DATA+0x900])==n.callback_hr
    assert n.callback_calls[-1]==[DATA+0x300,message,DATA+0x900]
    assert bytes(n.u.mem_read(DATA+0x900,16))==payload;checks+=1
   assert r32(n.u,BASE+40)==4 and r32(n.u,BASE+44)==1 and r32(n.u,BASE+48)==1 and r32(n.u,BASE+52)==1
   assert r32(n.u,BASE+56)==0x88780030;checks+=1
   for slot,count,connected in[(enum,12,False),(connect,argc,True)]:
    for native_hr in[0,0x103,0x8000000a,0x88780030]:
     n.native_hr=native_hr;args=n.args(count,connected);before=bytes(n.u.mem_read(DATA+0x500,128))
     assert n.call(obj,slot,args)==native_hr
     assert n.addresses[args[2]]['traversalmode']==struct.pack('<I',2),'caller device modified'
     observed=n.calls[-1];assert observed[:2]==[obj,args[0]]and observed[4:]==args[3:];assert n.clean()
     assert bytes(n.u.mem_read(DATA+0x500,128))==before;checks+=1
   for failure in['create','duplicate','sp','hostname','port','traversalmode']:
    n.fail=failure;before=len(n.calls);connected=failure!='create';slot=connect if connected else enum;count=argc if connected else 12
    assert n.call(obj,slot,n.args(count,connected))&0x80000000
    assert len(n.calls)==before and n.clean();checks+=1
   n.fail=None;n.u.mem_write(DATA+0x800,CLIENT if kind=='peer'else PEER);w32(n.u,DATA+0x820,0)
   assert n.call(obj,0,[DATA+0x800,DATA+0x820])==0;other=r32(n.u,DATA+0x820);otherkind='client'if kind=='peer'else'peer'
   assert r32(n.u,other)==TABLES[otherkind,True];n.native_hr=0
   assert n.call(other,5 if otherkind=='client'else 25,n.args(12,False))==0;assert n.clean();checks+=2
   # Two live instances sharing one native vtable keep independent contexts.
   hr,live=n.create(iid);assert hr==0
   assert n.call(live,3,[DATA+0x340,CALLBACK,0])==0
   second=n.objects[live]['initialize_args'];assert second[1]!=callback[1]
   for ctx,original_context in [(callback,DATA+0x300),(second,DATA+0x340)]:
    n.callback_hr=0
    assert invoke(n.u,ctx[2],[ctx[1],0xffff0011,DATA+0x900])==0
    assert n.callback_calls[-1][0]==original_context;checks+=1
   n.u.mem_write(DATA+0x900,struct.pack('<IIII',8,0,0,0x12345678))
   assert invoke(n.u,callback[2],[callback[1],0xffff0003,DATA+0x900])==0
   assert r32(n.u,BASE+56)==0x88780030,'short completion buffer was read';checks+=1
   # A second creation reuses the table safely; pending native Init can fail.
   hr,obj2=n.create(iid);assert hr==0 and r32(n.u,obj2)==TABLES[kind,False];n.init_hr=0x88780030
   assert n.call(obj2,3,[0,0,0])==0x88780030;assert r32(n.u,obj2)==TABLES[kind,False];checks+=1
  n=Native(code,40000 if route==55019 else 40001,ip);n.fail='protect';hr,obj=n.create(PEER)
  assert hr==0x80070005 and obj==0 and len(n.released)==1;assert r32(n.u,BASE)==0;checks+=1
  n=Native(code,40000,ip);hr,obj=n.create(bytes(range(16)));assert hr==0 and r32(n.u,obj)==TABLES['peer',False];checks+=1
 print(f'PASS: {checks} production x86 lifecycle checks; native table identity, Initialize table replacement, QueryInterface, read-only protection, async HRESULTs, address duplication, independent callback contexts, completion HRESULTs and failure isolation.')
