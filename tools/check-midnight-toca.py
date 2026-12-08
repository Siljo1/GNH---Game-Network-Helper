"""Execute the production x86 completion stubs. Requires Python unicorn + rustc.
Optional --mc2-exe/--toca-exe validate against the user's own game code (pefile).
No proprietary executable bytes are distributed by this test.
"""
import argparse, os, struct, subprocess, tempfile, json
from pathlib import Path
from unicorn import Uc, UC_ARCH_X86, UC_MODE_32, UC_HOOK_CODE
from unicorn.x86_const import *

ROOT = Path(__file__).resolve().parents[1]
SOURCE = (ROOT/'src-tauri/src/main.rs').read_text()
TABLE=0x300000; TELEMETRY=0x330000; BUFFER=0x10000000; STACK=0x20008000; STOP=0xf00000; ORIGINAL=0x200000
FROM=BUFFER+0x200; FROM_LEN=BUFFER+0x180; OVERLAPPED=BUFFER+0x1000; SOCKET=0x1237

def function(name):
    start=SOURCE.index('fn '+name+'(');p=SOURCE.index('{',start)+1;depth=1
    while depth:
        depth+=(SOURCE[p]=='{')-(SOURCE[p]=='}');p+=1
    return SOURCE[start:p]

def production_stubs(temp, extra_stubs=""):
    code='#![allow(dead_code)]\n'
    for name in ['append_u32_le','append_x86_jcc_rel32_placeholder','patch_x86_jcc_rel32','patch_nfs_mw_short_jumps']:
        code+=function(name)+'\n'
    code+='mod games {#[derive(Clone,Copy)]pub enum GameId{Thief2MetalAge,BmwM3Challenge,Juiced,Fear2,Daikatana,DeltaForceBhd,DeltaForceBhdCoop,MidnightClub2,TocaRaceDriver2,TocaRaceDriver3,Cultures2,HiddenDangerous2,Timeshift,Jericho,Crysis,Other}\n'
    code+='pub mod profiles{pub mod black_and_white_ultimate{pub const ROUTE_PORT:u16=55000;pub const NATIVE_PORTS:&[u16]=&[1234];pub fn is_game_name(_: &str)->bool{false}}}\n'
    for name in ['batch_lan','legacy_lan_route','overlapped_udp','dp8_route']:
        code+='#'+'[path='+json.dumps(str(ROOT/'src-tauri/src/games'/f'{name}.rs'))+']pub mod '+name+';\n'
    code+='}\nfn print_code(label:&str,code:Vec<u8>){print!("{label} ");for b in code{print!("{b:02x}")}println!();}\n'
    code+='fn main(){print_code("pending",games::overlapped_udp::track_receive(0x300000,vec![0xb8,0xff,0xff,0xff,0xff,0xc2,0x24,0]).unwrap());print_code("immediate",games::overlapped_udp::track_receive(0x300000,vec![0x31,0xc0,0xc2,0x24,0]).unwrap());print_code("result",games::overlapped_udp::completed_result(0x200000,0x300000,55017,40000,0x330000,0x330008).unwrap());\n'
    code+=extra_stubs
    code+='let packet:Vec<u8>=std::env::args().nth(1).unwrap_or_default().as_bytes().chunks_exact(2).map(|v|u8::from_str_radix(std::str::from_utf8(v).unwrap(),16).unwrap()).collect();if !packet.is_empty(){print_code("mc2",games::batch_lan::host_payload(55015,9741,std::net::Ipv4Addr::new(127,0,0,2),&packet).to_vec());}}'
    src=Path(temp)/'stubs.rs';src.write_text(code);binary=Path(temp)/('stubs.exe'if os.name=='nt'else'stubs')
    subprocess.run([os.environ.get('GNH_RUSTC','rustc'),'--edition=2021',str(src),'-o',str(binary)],check=True)
    return binary,dict(line.split()for line in subprocess.check_output([str(binary)],text=True).splitlines())

def u32(uc,p):return struct.unpack('<I',uc.mem_read(p,4))[0]
def write32(uc,p,v):uc.mem_write(p,struct.pack('<I',v))
def sockaddr(ip,port):return struct.pack('<H',2)+struct.pack('>H',port)+bytes(ip)+bytes(8)
def vm(stubs):
    uc=Uc(UC_ARCH_X86,UC_MODE_32)
    for address,size in [(0x100000,0x20000),(ORIGINAL,0x20000),(TABLE,0x10000),(TELEMETRY,0x10000),(BUFFER,0x20000),(STACK-0x8000,0x10000),(STOP,0x1000)]:uc.mem_map(address,size)
    uc.mem_write(0x100000,bytes.fromhex(stubs['pending']));uc.mem_write(0x101000,bytes.fromhex(stubs['immediate']));uc.mem_write(0x110000,bytes.fromhex(stubs['result']))
    uc.mem_write(TELEMETRY+8,bytes([127,0,0,2]));write32(uc,FROM_LEN,16)
    uc.mem_write(ORIGINAL,b'\xa1'+struct.pack('<I',BUFFER+0x80)+b'\xc2\x14\x00')
    return uc

def invoke(uc,entry,args):
    registers={UC_X86_REG_EBX:0xaaa,UC_X86_REG_ESI:0xbbb,UC_X86_REG_EDI:0xccc,UC_X86_REG_EBP:0xddd}
    for register,value in registers.items():uc.reg_write(register,value)
    uc.mem_write(STACK,struct.pack('<'+'I'*(len(args)+1),STOP,*args));uc.reg_write(UC_X86_REG_ESP,STACK)
    uc.emu_start(entry,STOP,count=20000)
    assert uc.reg_read(UC_X86_REG_ESP)==STACK+4+len(args)*4,'stdcall stack changed'
    for register,value in registers.items():assert uc.reg_read(register)==value,'nonvolatile register changed'
    return uc.reg_read(UC_X86_REG_EAX)

def post(uc,ov=OVERLAPPED,source=FROM,socket=SOCKET,callback=0,entry=0x100000):
    return invoke(uc,entry,[socket,BUFFER+0x300,1,BUFFER+0x100,BUFFER+0x140,source,FROM_LEN,ov,callback])
def result(uc,success=1,ov=OVERLAPPED,socket=SOCKET):
    write32(uc,BUFFER+0x80,success)
    return invoke(uc,0x110000,[socket,ov,BUFFER+0x100,0,BUFFER+0x140])

def test_routes(stubs):
    checks=0
    for proxy,native in [(40000,3658),(40001,40777)]:
        uc=vm(stubs);assert post(uc)==0xffffffff;assert u32(uc,TABLE)==OVERLAPPED
        assert bytes(uc.mem_read(FROM,16))==bytes(16),'pending receive touched unfinished source'
        uc.mem_write(FROM,sockaddr([127,0,0,1],proxy));before=bytes(uc.mem_read(FROM,16))
        assert result(uc,0)==0 and bytes(uc.mem_read(FROM,16))==before and u32(uc,TABLE)==OVERLAPPED
        value=result(uc);actual=bytes(uc.mem_read(FROM,16));assert value==1 and actual==sockaddr([127,0,0,2],native),(value,actual.hex(),bytes(uc.mem_read(TABLE,16)).hex(),u32(uc,TELEMETRY))
        assert u32(uc,TABLE)==0 and u32(uc,TELEMETRY)==1
        assert result(uc)==1 and u32(uc,TELEMETRY)==1,'completed operation applied twice';checks+=4
    for label,ov,source,callback in [('sync',0,FROM,0),('null-source',OVERLAPPED,0,0),('callback',OVERLAPPED,FROM,ORIGINAL)]:
        uc=vm(stubs);assert post(uc,ov,source,callback=callback)==0xffffffff
        assert bytes(uc.mem_read(TABLE,64*16))==bytes(64*16),label;checks+=1
    uc=vm(stubs);assert post(uc,entry=0x101000)==0;checks+=1
    uc=vm(stubs);post(uc);uc.mem_write(FROM,sockaddr([127,0,0,1],40001))
    assert result(uc,socket=SOCKET+1)==1 and u32(uc,TABLE)==OVERLAPPED and u32(uc,TELEMETRY)==0
    assert result(uc)==1 and u32(uc,TELEMETRY)==1;checks+=1
    for source,length in [(sockaddr([192,168,1,9],40777),16),(sockaddr([127,0,0,1],9999),16),(sockaddr([127,0,0,1],40001),8)]:
        uc=vm(stubs);post(uc);uc.mem_write(FROM,source);write32(uc,FROM_LEN,length);result(uc)
        assert bytes(uc.mem_read(FROM,16))==source and u32(uc,TELEMETRY)==0 and u32(uc,TABLE)==0;checks+=1
    uc=vm(stubs)
    for i in range(64):post(uc,OVERLAPPED+i*32)
    assert u32(uc,TABLE+64*16)==0
    post(uc,OVERLAPPED+64*32);assert u32(uc,TABLE+64*16)==1,'full table must keep native receive and count overflow'
    post(uc,OVERLAPPED+63*32);assert u32(uc,TABLE+64*16)==1,'existing record must remain reusable in a full table'
    result(uc,ov=OVERLAPPED+31*32);post(uc,OVERLAPPED+64*32)
    assert u32(uc,TABLE+31*16)==OVERLAPPED+64*32;checks+=3
    return checks

def map_image(uc,path):
    import pefile
    pe=pefile.PE(str(path));base=pe.OPTIONAL_HEADER.ImageBase;size=(pe.OPTIONAL_HEADER.SizeOfImage+4095)&~4095
    uc.mem_map(base,size);uc.mem_write(base,pe.get_memory_mapped_image());return pe

def test_mc2(binary,stubs,path):
    import hashlib
    # Anonymous wire fixture; the digest is made by hashlib, not GNH.
    packet=bytearray(160);packet[:4]=bytes([0,4,0xa0,0]);packet[136:140]=bytes([192,168,1,48]);packet[140:142]=(9741).to_bytes(2,'big')
    packet[12:28]=hashlib.md5(packet).digest()
    output=dict(line.split()for line in subprocess.check_output([str(binary),packet.hex()],text=True).splitlines())
    mapped=bytes.fromhex(output['mc2']);bad=bytearray(packet);bad[136:140]=bytes([127,0,0,2])
    uc=vm(stubs);map_image(uc,path)
    # Native mc2.exe packet validator, identified from the checksum failure log.
    for data,expected in [(packet,1),(bad,0),(mapped,1)]:
        uc.mem_write(FROM,bytes(data));uc.mem_write(STACK,struct.pack('<I',STOP));uc.reg_write(UC_X86_REG_ESP,STACK);uc.reg_write(UC_X86_REG_ECX,FROM)
        uc.emu_start(0x5e6d40,STOP,count=200000)
        assert uc.reg_read(UC_X86_REG_EAX)&255==expected,'native MC2 checksum validator disagrees'
    return 3

def test_toca(stubs,path):
    checks=0
    for patched in [False,True]:
        uc=vm(stubs);map_image(uc,path);obj=BUFFER+0x4000;context=BUFFER+0x5000;peer=BUFFER+0x6000;dataout=BUFFER+0x6100;countout=BUFFER+0x6200
        write32(uc,obj+0x28,SOCKET);write32(uc,obj+0x34,context)
        ov=context+4;source=context+0x18;write32(uc,context+0x28,16)
        uc.mem_write(source,sockaddr([127,0,0,1],40001))
        uc.mem_write(TABLE,struct.pack('<4I',ov,source,context+0x28,SOCKET))
        write32(uc,0x66e30c,0x110000 if patched else ORIGINAL)
        write32(uc,0x66e390,ORIGINAL+0x1000)
        uc.mem_write(ORIGINAL,b'\xb8\x01\x00\x00\x00\xc2\x14\x00')
        uc.mem_write(ORIGINAL+0x1000,b'\x0f\xb7\x44\x24\x04\x86\xc4\xc2\x04\x00')
        def native_result(machine,address,size,data):
            if address==ORIGINAL:
                sp=machine.reg_read(UC_X86_REG_ESP);write32(machine,u32(machine,sp+12),87)
        hook=uc.hook_add(UC_HOOK_CODE,native_result)
        uc.mem_write(STACK,struct.pack('<2I',STOP,dataout));uc.reg_write(UC_X86_REG_ESP,STACK)
        uc.reg_write(UC_X86_REG_ESI,obj);uc.reg_write(UC_X86_REG_EDI,peer);uc.reg_write(UC_X86_REG_EBX,countout)
        uc.emu_start(0x640790,STOP,count=20000);uc.hook_del(hook)
        expected_ip=bytes([127,0,0,2]if patched else[127,0,0,1]);expected_port=40777 if patched else 40001
        assert bytes(uc.mem_read(peer,4))==expected_ip and u32(uc,countout)==87
        assert struct.unpack('<H',uc.mem_read(peer+4,2))[0]==expected_port
        # Execute the native GDP sender branch: localhost skips its wire encoder.
        write32(uc,obj+0xc,1);uc.reg_write(UC_X86_REG_EDI,obj);uc.reg_write(UC_X86_REG_EBP,peer);uc.reg_write(UC_X86_REG_ESP,STACK)
        selected=[]
        def branch(machine,address,size,data):
            if address in [0x641489,0x6414aa]:selected.append(address);machine.emu_stop()
        hook=uc.hook_add(UC_HOOK_CODE,branch);uc.emu_start(0x64146c,STOP,count=100);uc.hook_del(hook)
        assert selected==[0x641489 if patched else 0x6414aa],'native TOCA sender chose the wrong localhost/encoded path';checks+=2
    return checks

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--mc2-exe',type=Path);parser.add_argument('--toca-exe',type=Path);args=parser.parse_args()
    with tempfile.TemporaryDirectory(prefix='gnh-overlapped-')as temp:
        binary,stubs=production_stubs(temp);checks=test_routes(stubs)
        if args.mc2_exe:checks+=test_mc2(binary,stubs,args.mc2_exe)
        if args.toca_exe:checks+=test_toca(stubs,args.toca_exe)
    print(f'PASS: {checks} native x86 cases; pending/error results, source mapping, socket identity, caller stack/registers, bounded tracking and optional real-game validators.')
