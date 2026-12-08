#!/usr/bin/env python3
"""Optional x86 CPU checks: pip install unicorn==2.1.4; Rust host compiler required.
No game binaries, network access or Windows process injection are used.
"""
from pathlib import Path
import re,subprocess,os,sys,struct,json,tempfile,atexit
from unicorn import Uc,UC_ARCH_X86,UC_MODE_32,UC_HOOK_CODE
from unicorn.x86_const import *
root=Path(__file__).resolve().parent.parent
scratch=tempfile.TemporaryDirectory(prefix='gnh-longbow-x86-');atexit.register(scratch.cleanup)
A=Path(scratch.name)
s=(root/'src-tauri/src/main.rs').read_text(encoding='utf-8')
def item(name):
    m=re.search(r'^fn '+re.escape(name)+r'\(',s,re.M)
    assert m,name
    start=m.start();opening=s.index('{',start);level=1;end=opening+1
    while level:
        level+=(s[end]=='{')-(s[end]=='}');end+=1
    return s[start:end]
names={'directplay_header_command','directplay_tcp_message_size','make_starcraft_bind_loopback_stub','make_ut2004_connect_stub','make_ut2004_sendto_stub','make_ut2004_recvfrom_stub','make_direct_ip_connected_send_stub'}
defs=set(re.findall(r'^fn (\w+)\(',s,re.M))
while True:
    bodies='\n'.join(item(n) for n in names)
    calls=set(re.findall(r'(?<![:\w])(\w+)\(',bodies)) & defs
    if calls<=names:break
    names|=calls
consts={}
for m in re.finditer(r'^const (\w+):',s,re.M):
    p=m.end();depth=0;quoted=False
    while p<len(s):
        c=s[p]
        if c=='"' and s[p-1]!='\\':quoted=not quoted
        if not quoted:
            if c in '([{':depth+=1
            elif c in ')]}':depth-=1
            elif c==';' and depth==0:break
        p+=1
    consts[m[1]]=s[m.start():p+1]
needed=set(re.findall(r'\b[A-Z][A-Z_0-9]+\b',bodies))&consts.keys()
while True:
    more=set(re.findall(r'\b[A-Z][A-Z_0-9]+\b','\n'.join(consts[n] for n in needed)))&consts.keys()
    if more<=needed:break
    needed|=more
g=(root/'src-tauri/src/games/mod.rs').read_text(encoding='utf-8')
for n in ['legacy_lan_route','overlapped_udp']:
    g=g.replace('#[cfg(windows)]\npub mod '+n+';','pub mod '+n+';')
def module_path(m):
    p=root/'src-tauri/src/games'/(m[1]+'.rs')
    if not p.exists():p=root/'src-tauri/src/games'/m[1]/'mod.rs'
    return '#[path="'+p.as_posix()+'"] pub mod '+m[1]+';'
g=re.sub(r'^pub mod (\w+);',module_path,g,flags=re.M)
code='#![allow(dead_code)]\nuse std::net::Ipv4Addr;\nmod games {\n'+g+'\n}\n'
code+='\n'.join(consts[n] for n in sorted(needed))+'\n'+'\n'.join(item(n) for n in sorted(names))
code+='''
fn show(name:&str,bytes:Vec<u8>){print!("{name} ");for b in bytes {print!("{b:02x}");}println!();}
fn main(){
 show("host_bind",make_starcraft_bind_loopback_stub(0x200000,26210,0x300000,0x300004,0x300008,0x30000c,false).unwrap());
 show("join_bind",make_starcraft_bind_loopback_stub(0x200000,26210,0x300000,0x300004,0x300008,0x30000c,true).unwrap());
 show("connect",make_ut2004_connect_stub(0x200000,0x300000,0x300004,0x300008,26210,40000).unwrap());
 show("sendto",make_ut2004_sendto_stub(0x200000,0x300000,0x300004,0x300008,0x300010,0x300014,0x300018,26210,40000).unwrap());
 show("recvfrom",make_ut2004_recvfrom_stub(0x200000,0x300000,0x300004,0x300008,0x300010,0x300014,0x300018,26210,40000,false).unwrap());
 show("send",make_direct_ip_connected_send_stub(0x200000,0x200100,0x200200,0x300000,0x300010,0x300004,0x300008,26210,40000).unwrap());
}
'''
(A/'emit.rs').write_text(code,encoding='utf-8')
rustc=os.environ.get('GNH_RUSTC','rustc')
subprocess.run([str(rustc),'--edition=2021',str(A/'emit.rs'),'-o',str(A/('emit.exe' if os.name=='nt' else 'emit'))]+(['--sysroot',os.environ['GNH_RUST_SYSROOT']] if os.environ.get('GNH_RUST_SYSROOT') else []),check=True,env={**os.environ,'TMPDIR':str(A)})
result=subprocess.check_output([str(A/('emit.exe' if os.name=='nt' else 'emit'))],text=True)
(A/'hooks.txt').write_text(result,encoding='utf-8')
print('Emitted actual production Longbow hooks:',','.join(line.split()[0] for line in result.splitlines()))

hooks={n:bytes.fromhex(v) for n,v in (line.split() for line in (A/'hooks.txt').read_text(encoding='utf-8').splitlines())}
def address(ip,port,family=2):return struct.pack('<H',family)+struct.pack('>H',port)+bytes(ip)+bytes(8)
def dword(uc,at):return struct.unpack('<I',uc.mem_read(at,4))[0]
def put(uc,at,n):uc.mem_write(at,struct.pack('<I',n))
def run(name,args,api,initial=None):
    uc=Uc(UC_ARCH_X86,UC_MODE_32)
    for at in [0x100000,0x200000,0x300000,0x310000,0x400000,0xf00000]:uc.mem_map(at,0x10000)
    uc.mem_write(0x100000,hooks[name]);uc.mem_write(0x408000,struct.pack('<'+str(len(args)+1)+'I',0xf00000,*args))
    uc.reg_write(UC_X86_REG_ESP,0x408000)
    saved={UC_X86_REG_EBX:0x1234,UC_X86_REG_ESI:0x5678,UC_X86_REG_EDI:0x9abc,UC_X86_REG_EBP:0xdef0}
    for reg,value in saved.items():uc.reg_write(reg,value)
    if initial:initial(uc)
    def trace(uc,pc,size,user):
        if pc in api:
            count,fn=api[pc];sp=uc.reg_read(UC_X86_REG_ESP)
            call=list(struct.unpack('<'+str(count)+'I',uc.mem_read(sp+4,count*4)))
            result=fn(uc,call)
            uc.reg_write(UC_X86_REG_EAX,result&0xffffffff)
            uc.reg_write(UC_X86_REG_EIP,dword(uc,sp));uc.reg_write(UC_X86_REG_ESP,sp+4+4*count)
    uc.hook_add(UC_HOOK_CODE,trace);uc.emu_start(0x100000,0xf00000,count=3000)
    assert uc.reg_read(UC_X86_REG_ESP)==0x408000+4+4*len(args),(name,'stdcall stack')
    for reg,value in saved.items():assert uc.reg_read(reg)==value,(name,'nonvolatile register')
    return uc

count=0
for name in ['host_bind','join_bind','connect','sendto']:
    for ip in [(0,0,0,0),(192,168,1,9),(192,168,5,1),(127,0,0,1)]:
        for port in [0,26210,12345]:
            original=address(ip,port);calls=[];payload=b'\x0a\x01\x02\x00\x12\x10\x10\x10'
            if name=='sendto':args=[7,0x310100,len(payload),0,0x310000,16];nargs=6
            else:args=[7,0x310000,16];nargs=3
            def initial(uc):uc.mem_write(0x310000,original);uc.mem_write(0x310100,payload)
            def api(uc,args):
                ptr=args[4] if name=='sendto' else args[1]
                calls.append(bytes(uc.mem_read(ptr,16)))
                if name=='sendto':assert bytes(uc.mem_read(args[1],args[2]))==payload
                return len(payload) if name=='sendto' else 0
            uc=run(name,args,{0x200000:(nargs,api)},initial)
            redirect=port==26210 or name=='join_bind' and port==0
            expected=address((127,0,0,1),40000 if name in ['connect','sendto'] else port) if redirect else original
            assert calls==[expected],(name,ip,port,calls,expected)
            assert bytes(uc.mem_read(0x310000,16))==original,(name,'caller sockaddr changed')
            assert bytes(uc.mem_read(0x310100,len(payload)))==payload
            count+=1

for source_port in [40000,12345]:
    source=address((127,0,0,1),source_port);native=address((192,168,1,9),26210)
    payload=b'\x0b\x00\x01\x12\x10\x10\x10'
    def initial(uc):
        uc.mem_write(0x300004,bytes((192,168,1,9)));put(uc,0x300008,int.from_bytes((26210).to_bytes(2,'big'),'little'))
        put(uc,0x310200,16)
    def receive(uc,args):
        uc.mem_write(args[1],payload);uc.mem_write(args[4],source);put(uc,args[5],16);return len(payload)
    uc=run('recvfrom',[7,0x310100,128,0,0x310000,0x310200],{0x200000:(6,receive)},initial)
    assert bytes(uc.mem_read(0x310000,16))==(native if source_port==40000 else source)
    assert bytes(uc.mem_read(0x310100,len(payload)))==payload
    count+=1

for ip,port in [((192,168,1,9),26210),((127,0,0,1),40000),((192,168,1,9),12345)]:
    peer=address(ip,port);calls=[];payload=b'unchanged native UDP payload'
    def initial(uc):
        uc.mem_write(0x310100,payload)
        uc.mem_write(0x300004,bytes((192,168,1,9)));put(uc,0x300008,int.from_bytes((26210).to_bytes(2,'big'),'little'))
    def getpeer(uc,args):uc.mem_write(args[1],peer);put(uc,args[2],16);return 0
    def connect(uc,args):calls.append(bytes(uc.mem_read(args[1],16)));return 0
    def send(uc,args):assert bytes(uc.mem_read(args[1],args[2]))==payload;return len(payload)
    uc=run('send',[7,0x310100,len(payload),0],{0x200000:(4,send),0x200100:(3,getpeer),0x200200:(3,connect)},initial)
    assert calls==([address((127,0,0,1),40000)] if port==26210 else [])
    assert bytes(uc.mem_read(0x300004,4))==bytes((192,168,1,9)),('connected UDP overwrote original remote identity',ip,port)
    count+=1

result={'success':True,'executions':count,'checks':['production x86 connect/sendto/recvfrom/connected-send and HOST/JOIN bind hooks','LAN and VMware destination -> loopback','fixed HOST bind and dynamic JOIN source port','unrelated ports preserved','native payload/caller sockaddr/nonvolatile registers/stdcall stack preserved','connected helper peer retains original advertised host identity'],'limitation':'CPU emulation of production stubs, not live Windows process-hook installation or game play'}
print(json.dumps(result,indent=2))
print('PASS:',count,'actual x86 socket-route executions.')
