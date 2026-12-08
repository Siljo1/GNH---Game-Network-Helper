"""Run the actual production x86 socket stubs for DP8 JOIN and HOST.
No game executable or packet contents are needed (Python unicorn + rustc).
"""
import importlib.util, re, json, struct, subprocess, tempfile, os
from pathlib import Path
from unicorn import Uc,UC_ARCH_X86,UC_MODE_32,UC_HOOK_CODE
from unicorn.x86_const import *
ROOT=Path(__file__).resolve().parents[1];SOURCE=(ROOT/'src-tauri/src/main.rs').read_text()
spec=importlib.util.spec_from_file_location('completion',Path(__file__).with_name('check-midnight-toca.py'));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
NAMES=['make_ut2004_connect_stub','make_ut2004_wsaconnect_stub','make_ut2004_sendto_stub','make_ut2004_wsasendto_stub','make_ut2004_recvfrom_stub','make_ut2004_wsarecvfrom_stub','make_starcraft_bind_loopback_stub','make_direct_ip_connected_send_stub','make_direct_ip_connected_wsasend_stub']
functions={};todo=list(NAMES)
while todo:
 name=todo.pop()
 if name in functions:continue
 body=m.function(name);functions[name]=body
 for called in re.findall(r'(?<![.\w:])([a-z][a-z_0-9]*)\s*\(',body):
  if called not in functions and 'fn '+called+'(' in SOURCE and not called.startswith(('is_','for_')):todo.append(called)
code='#![allow(dead_code)]\nuse std::net::Ipv4Addr;\n'
needed=set(re.findall(r'\b[A-Z][A-Z_0-9]+\b','\n'.join(functions.values())));constants={}
while needed:
 name=needed.pop()
 if name in constants:continue
 match=re.search(r'^const '+name+r'\s*:',SOURCE,re.M)
 if match:
  end=match.start();depth=0
  while True:
   ch=SOURCE[end];depth+=(ch in '[{(')-(ch in ']})');end+=1
   if ch==';' and depth==0:break
  constants[name]=SOURCE[match.start():end];needed.update(set(re.findall(r'\b[A-Z][A-Z_0-9]+\b',constants[name]))-set(constants))
code+='\n'.join(constants.values())+'\n'
code+='''mod games {#[derive(Clone,Copy)]pub enum GameId{Thief2MetalAge,BmwM3Challenge,Juiced,Fear2,Daikatana,DeltaForceBhd,DeltaForceBhdCoop,MidnightClub2,TocaRaceDriver2,TocaRaceDriver3,Cultures2,HiddenDangerous2,Timeshift,Jericho,Crysis,Other}
pub mod profiles{pub mod black_and_white_ultimate{pub const ROUTE_PORT:u16=55000;pub const NATIVE_PORTS:&[u16]=&[1234];pub fn is_game_name(_: &str)->bool{false}}
pub mod settlers4{pub const ROUTE_PORT:u16=3000;pub const SECONDARY_PORT:u16=3105;pub const HOST_GAME_IP:std::net::Ipv4Addr=std::net::Ipv4Addr::new(198,18,0,1);}}
'''
for name in ['batch_lan','legacy_lan_route','dp8_route']:code+=f'#[path={json.dumps(str(ROOT/"src-tauri/src/games"/(name+".rs")))}]pub mod {name};\n'
code+='}\n'+'\n'.join(functions.values())
code+='\nfn dump(n:&str,k:u16,c:Vec<u8>){print!("{n} {k} ");for b in c{print!("{b:02x}")}println!();}\nfn main(){for k in [55019_u16,55020,55022,55023,55024,55026,55119,55120]{let helper=if k==55026{40002}else{40000};\n'
code+='dump("connect",k,make_ut2004_connect_stub(0x202000,0x330000,0x330008,0x33000c,k,helper).unwrap());\n'
code+='dump("wsaconnect",k,make_ut2004_wsaconnect_stub(0x202000,0x330000,0x330008,0x33000c,k,helper).unwrap());\n'
for short,fn in [('sendto','make_ut2004_sendto_stub'),('wsasendto','make_ut2004_wsasendto_stub')]:code+=f'dump("{short}",k,{fn}(0x202000,0x330004,0x330008,0x33000c,0x330024,0x330028,0x33002c,k,helper).unwrap());\n'
for short,fn in [('recvfrom','make_ut2004_recvfrom_stub'),('wsarecvfrom','make_ut2004_wsarecvfrom_stub')]:code+=f'dump("{short}",k,{fn}(0x202000,0x330010,0x330008,0x33000c,0x330030,0x330034,0x330038,k,helper,false).unwrap());\n'
for short,fn in [('send','make_direct_ip_connected_send_stub'),('wsasend','make_direct_ip_connected_wsasend_stub')]:code+=f'dump("{short}",k,{fn}(0x202000,0x203000,0x204000,0x330014,0x330018,0x330008,0x33000c,k,helper).unwrap());\n'
code+='if k==55019||k==55020{for join in [false,true]{dump(if join{"bindjoin"}else{"bindhost"},k,make_starcraft_bind_loopback_stub(0x202000,k,0x330060,0x330064,0x330068,0x33006c,join).unwrap());}}}}'

code=re.sub(r'dump\("([a-z]+)",k,',lambda hit:'eprintln!("building '+hit[1]+' {k}");'+hit[0],code)

def produce(folder):
 src=Path(folder)/'emit.rs';src.write_text(code);exe=Path(folder)/('emit.exe'if os.name=='nt'else'emit')
 subprocess.run([os.environ.get('GNH_RUSTC','rustc'),'--edition=2021',str(src),'-o',str(exe)],check=True)
 return {(n,int(k)):bytes.fromhex(b)for n,k,b in (line.split()for line in subprocess.check_output([str(exe)],text=True).splitlines())}

def execute(stubs,name,key,ip,port):
 uc=m.vm({'pending':'c3','immediate':'c3','result':'c3'});stub=stubs[name,key];uc.mem_write(0x102000,stub)
 original=m.sockaddr(ip,port);uc.mem_write(m.FROM,original);m.write32(uc,m.FROM_LEN,16);uc.mem_write(m.TELEMETRY+8,bytes([127,0,0,1]if key==55026 else [198,18,0,1]))
 payload=m.BUFFER+0x400;uc.mem_write(payload,b'unchanged native bytes')
 calls=[]
 args={'connect':[m.SOCKET,m.FROM,16],'wsaconnect':[m.SOCKET,m.FROM,16,0,0,0,0],'sendto':[m.SOCKET,payload,22,0,m.FROM,16],
 'wsasendto':[m.SOCKET,payload,1,m.BUFFER+0x300,0,m.FROM,16,0,0],
 'recvfrom':[m.SOCKET,payload,200,0,m.FROM,m.FROM_LEN],
 'wsarecvfrom':[m.SOCKET,payload,1,m.BUFFER+0x300,m.BUFFER+0x304,m.FROM,m.FROM_LEN,0,0],
 'bindjoin':[m.SOCKET,m.FROM,16],'bindhost':[m.SOCKET,m.FROM,16],
 'send':[m.SOCKET,payload,22,0],'wsasend':[m.SOCKET,payload,1,m.BUFFER+0x300,0,0,0]}[name]
 result=0 if name in ['connect','wsaconnect','wsasendto','wsarecvfrom','bindjoin','bindhost','wsasend']else 22
 uc.mem_write(0x202000,b'\xb8'+struct.pack('<I',result)+b'\xc2'+struct.pack('<H',len(args)*4))
 uc.mem_write(0x203000,b'\x31\xc0\xc2\x0c\x00');uc.mem_write(0x204000,b'\x31\xc0\xc2\x0c\x00')
 def inspect(machine,address,size,data):
  if address not in [0x202000,0x203000,0x204000]:return
  sp=machine.reg_read(UC_X86_REG_ESP)
  if address==0x203000:
   target=m.u32(machine,sp+8);machine.mem_write(target,original);return
  if address==0x204000:
   target=m.u32(machine,sp+8);calls.append(bytes(machine.mem_read(target,16)));return
  offset=2 if name in ['connect','wsaconnect','bindjoin','bindhost']else 5 if name in ['sendto','recvfrom']else 6 if name in ['wsasendto','wsarecvfrom']else None
  if offset:calls.append(bytes(machine.mem_read(m.u32(machine,sp+offset*4),16)))
 uc.hook_add(UC_HOOK_CODE,inspect)
 actual=m.invoke(uc,0x102000,args);assert actual==result,(name,key,actual,result)
 assert bytes(uc.mem_read(payload,22))==b'unchanged native bytes'
 if name not in ['recvfrom','wsarecvfrom']:assert bytes(uc.mem_read(m.FROM,16))==original,'caller sockaddr modified'
 return calls,bytes(uc.mem_read(m.FROM,16)),len(stub)

if __name__=='__main__':
 with tempfile.TemporaryDirectory(prefix='gnh-dp8-route-')as temp:
  stubs=produce(temp);checks=0
  for name in ['connect','wsaconnect','sendto','wsasendto','send','wsasend']:
   for port in [2301,2302,2303,2350,2399,2400,2401]:
    calls,_,_=execute(stubs,name,55019,[192,168,1,9],port)
    expected=m.sockaddr([127,0,0,1],40000+port-2302)if 2302<=port<=2400 else m.sockaddr([192,168,1,9],port)
    if name in ['send','wsasend']:
     assert calls==([expected]if 2302<=port<=2400 else []),(name,port,calls,expected)
    else:assert calls==[expected],(name,port,calls,expected)
    checks+=1
  hd2_ports=[2302,31567,31568,31569,31570]
  for name in ['connect','wsaconnect','sendto','wsasendto','send','wsasend']:
   for port in [2302,31566,31567,31568,31569,31570,31571]:
    calls,_,_=execute(stubs,name,55020,[198,18,0,1],port)
    match=port in hd2_ports
    expected=m.sockaddr([127,0,0,1],40000+hd2_ports.index(port))if match else m.sockaddr([198,18,0,1],port)
    assert calls==([expected]if match or name not in ['send','wsasend']else []),(name,port,calls,expected)
    checks+=1
  for name in ['recvfrom','wsarecvfrom']:
   for index,port in enumerate(hd2_ports):
    _,restored,_=execute(stubs,name,55020,[127,0,0,1],40000+index)
    assert restored==m.sockaddr([198,18,0,1],port),(name,port,restored)
    checks+=1
  for name in ['bindjoin','bindhost']:
   for port in [0,2301,2302,2350,2400,2401]:
    calls,_,_=execute(stubs,name,55019,[192,168,1,9],port)
    expected=m.sockaddr([127,0,0,3]if name=='bindjoin'else[127,0,0,1],port)if 2302<=port<=2400 or name=='bindjoin'and port==0 else m.sockaddr([192,168,1,9],port)
    assert calls==[expected],(name,port,calls,expected);checks+=1
  for key in [55119,55120]:
   for name in ['connect','wsaconnect','sendto','wsasendto','send','wsasend']:
    for ip in [[198,18,0,2],[198,18,0,254],[198,18,0,1],[198,18,1,2],[192,168,1,9],[127,0,0,1]]:
     for port in [2303,60181]:
      calls,_,_=execute(stubs,name,key,ip,port);match=ip[:3]==[198,18,0]and 2<=ip[3]<=254
      expected=m.sockaddr([127,0,0,ip[3]]if match else ip,port)
      assert calls==([expected]if match or name not in ['send','wsasend']else []),(name,key,ip,port,calls,expected);checks+=1
   for name in ['recvfrom','wsarecvfrom']:
    for ip in [[127,0,0,2],[127,0,0,254],[127,0,0,1],[127,0,1,2],[192,168,1,9]]:
     _,restored,_=execute(stubs,name,key,ip,60181);expected=m.sockaddr([198,18,0,ip[3]]if ip[:3]==[127,0,0]and 2<=ip[3]<=254 else ip,60181)
     assert restored==expected,(name,key,ip,restored,expected);checks+=1
  for name in ['connect','wsaconnect','sendto','wsasendto','send','wsasend']:
   for port in [7776,7777,7778,28100]:
    calls,_,_=execute(stubs,name,55024,[192,168,1,9],port)
    mapped=port==7777
    expected=m.sockaddr([127,0,0,1],40000)if mapped else m.sockaddr([192,168,1,9],port)
    assert calls==([expected]if mapped or name not in ['send','wsasend']else []),(name,port,calls,expected)
    checks+=1
  # DirectPlay control is never rewritten by H&D's separate game socket shim.
  for name in ['connect','wsaconnect','sendto','wsasendto','send','wsasend']:
   for ip in [[127,0,0,1],[192,168,1,9]]:
    for port in [2302,31567,31568,31569,31570,31571,40001]:
     calls,_,_=execute(stubs,name,55026,ip,port)
     mapped=31568<=port<=31570
     expected=m.sockaddr([127,0,0,1],40002+port-31568)if mapped else m.sockaddr(ip,port)
     assert calls==([expected]if mapped or name not in ['send','wsasend']else []),(name,ip,port,calls,expected)
     checks+=1
  for name in ['recvfrom','wsarecvfrom']:
   for port in [40000,40001,40002,40003,40004,40005]:
    _,restored,_=execute(stubs,name,55026,[127,0,0,1],port)
    expected=m.sockaddr([127,0,0,1],31568+port-40002 if 40002<=port<=40004 else port)
    assert restored==expected,(name,port,restored,expected);checks+=1
  for key in [55019,55020,55022,55023,55024,55026,55119,55120]:
   assert sum(len(c)+16 for (name,k),c in stubs.items()if k==key)<12288,'route exceeds code allocation'
 print(f'PASS: {checks} production x86 socket cases; DP8 full range, bind, HOST peer identity, connected UDP, payload, stack and nonvolatile registers.')
