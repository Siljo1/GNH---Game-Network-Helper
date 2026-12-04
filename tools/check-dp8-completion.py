"""Execute the production DirectPlay 8 IOCP hooks with anonymous socket fixtures.
Requires the same optional Python unicorn dependency as check-midnight-toca.py.
"""
from pathlib import Path
import importlib.util, tempfile, struct
from unicorn import UC_HOOK_CODE

spec=importlib.util.spec_from_file_location('existing',Path(__file__).with_name('check-midnight-toca.py'))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
ERROR=m.BUFFER+0x84;NEXT=m.BUFFER+0x88;POST_RESULT=m.BUFFER+0x90
OUTPUT=m.BUFFER+0x94;BYTES=m.BUFFER+0x98;KEY=m.BUFFER+0x9c
NATIVE=m.ORIGINAL+0x2000;GET_ERROR=m.ORIGINAL+0x1000
EXTRA=r'''for route in [55026_u16] {
 print_code(&format!("iocp{route}"),games::overlapped_udp::queued_completion(0x202000,0x300000,route,40002,0x330000,0x330008).unwrap());
 let receive=vec![0xa1,0x90,0,0,0x10,0xc2,0x24,0];
 print_code(&format!("post{route}"),games::overlapped_udp::track_iocp_receive(0x300000,0x201000,receive).unwrap());
 print_code(&format!("peer{route}"),vec![0xc3]);
}
for route in [55019_u16,55020,55022] {
 print_code(&format!("iocp{route}"),games::overlapped_udp::queued_completion(0x202000,0x300000,route,40000,0x330000,0x330008).unwrap());
 let receive=vec![0xa1,0x90,0,0,0x10,0xc2,0x24,0];
 print_code(&format!("post{route}"),games::overlapped_udp::track_iocp_receive(0x300000,0x201000,receive).unwrap());
 let mut telemetry=Vec::new();games::legacy_lan_route::append_batch_telemetry(&mut telemetry,route,0x330008,0x33000c).unwrap();telemetry.push(0xc3);
 print_code(&format!("peer{route}"),telemetry);
}
for route in [55119_u16,55120] {
 print_code(&format!("iocp{route}"),games::overlapped_udp::queued_completion(0x202000,0x300000,route,40000,0x330000,0x330008).unwrap());
 let receive=vec![0xa1,0x90,0,0,0x10,0xc2,0x24,0];
 print_code(&format!("post{route}"),games::overlapped_udp::track_iocp_receive(0x300000,0x201000,receive).unwrap());
 print_code(&format!("peer{route}"),vec![0xc3]);
}
assert!(games::overlapped_udp::needs_tracking(55017));
assert!(!games::overlapped_udp::uses_completion_port(55017));
for route in [55015,55021,6995,26000] {assert!(!games::overlapped_udp::needs_tracking(route));}
'''

def vm(stubs,route):
    uc=m.vm(stubs)
    uc.mem_write(0x102000,bytes.fromhex(stubs[f'post{route}']))
    uc.mem_write(0x112000,bytes.fromhex(stubs[f'iocp{route}']))
    uc.mem_write(0x114000,bytes.fromhex(stubs[f'peer{route}']))
    uc.mem_write(NATIVE,b'\xa1'+struct.pack('<I',m.BUFFER+0x80)+b'\xc2\x14\x00')
    uc.mem_write(GET_ERROR,b'\xa1'+struct.pack('<I',ERROR)+b'\xc3')
    m.write32(uc,ERROR,997);m.write32(uc,POST_RESULT,0xffffffff)
    calls=[]
    posted=bytes.fromhex(stubs[f'post{route}'])
    native_receive=0x102000+posted.rindex(b'\xa1'+struct.pack('<I',POST_RESULT)+b'\xc2\x24\x00')
    def mock(machine,address,size,_):
        if address==native_receive:
            sp=machine.reg_read(m.UC_X86_REG_ESP);args=[m.u32(machine,sp+i*4)for i in range(1,10)]
            assert args==uc.gnh_post_args,('native receive arguments changed',args)
            if args[7] and args[5] and not args[8]:
                records=[tuple(m.u32(machine,m.TABLE+i*16+j*4)for j in range(4))for i in range(64)]
                assert (args[7],args[5],args[6],args[0]) in records,'receive was not registered before posting'
        if address==GET_ERROR:
            assert m.u32(machine,POST_RESULT)==0xffffffff,'successful receive queried another error'
        if address==NATIVE:
            sp=machine.reg_read(m.UC_X86_REG_ESP);args=[m.u32(machine,sp+i*4)for i in range(1,6)]
            assert args[:3]==[0x55,BYTES,KEY]and args[4]==500,args
            if args[3]:m.write32(machine,args[3],m.u32(machine,NEXT))
            if m.u32(machine,NEXT):m.write32(machine,BYTES,123);m.write32(machine,KEY,0x87654321)
            calls.append(args)
    uc.hook_add(UC_HOOK_CODE,mock)
    return uc,calls

def post(uc,ov=m.OVERLAPPED,source=m.FROM,socket=m.SOCKET,callback=0):
    uc.gnh_post_args=[socket,m.BUFFER+0x300,1,m.BUFFER+0x100,m.BUFFER+0x140,source,m.FROM_LEN,ov,callback]
    return m.post(uc,ov,source,socket,callback,0x102000)

def complete(uc,ov=m.OVERLAPPED,ok=1,out=OUTPUT):
    m.write32(uc,NEXT,ov);m.write32(uc,m.BUFFER+0x80,ok)
    return m.invoke(uc,0x112000,[0x55,BYTES,KEY,out,500])

def checks(stubs):
    count=0
    for route,ports in [(55019,[2302,2303,2399,2400]),(55020,[2302,31567,31568,31569,31570]),(55022,[64087])]:
        remote=[198,18,0,1] if route in [55019,55020] else [127,0,0,2]
        # Outbound enumeration to our own bound identity must still remember
        # a separate HOST. Original caller sockaddr and EAX stay intact.
        uc,_=vm(stubs,route);native=m.sockaddr([127,0,0,3],ports[0]);uc.mem_write(m.FROM,native)
        uc.reg_write(m.UC_X86_REG_EAX,m.FROM);assert m.invoke(uc,0x114000,[])==m.FROM
        assert bytes(uc.mem_read(m.TELEMETRY+8,4))==bytes(remote)
        assert bytes(uc.mem_read(m.FROM,16))==native;count+=1
        for i,port in enumerate(ports):
            for native_peer in [[127,0,0,3],[127,0,0,1],[192,168,1,9]]:
                uc,calls=vm(stubs,route);uc.mem_write(m.TELEMETRY+8,bytes(native_peer))
                assert post(uc)==0xffffffff and m.u32(uc,m.TABLE)==m.OVERLAPPED
                assert bytes(uc.mem_read(m.FROM,16))==bytes(16)
                uc.mem_write(m.FROM,m.sockaddr([127,0,0,1],40000+(port-2302 if route==55019 else i)))
                assert complete(uc,ov=0,ok=0)==0 and m.u32(uc,m.TABLE)==m.OVERLAPPED
                assert complete(uc)==1
                assert bytes(uc.mem_read(m.FROM,16))==m.sockaddr(remote,port),(route,port,native_peer)
                assert m.u32(uc,m.TABLE)==0 and m.u32(uc,m.TELEMETRY)==1
                assert m.u32(uc,BYTES)==123 and m.u32(uc,KEY)==0x87654321
                assert m.u32(uc,ERROR)==997
                assert complete(uc)==1 and m.u32(uc,m.TELEMETRY)==1
                count+=7
        # Failed completion must retire it without dereferencing address memory.
        uc,_=vm(stubs,route);post(uc);uc.mem_write(m.TABLE+4,struct.pack('<I',0xdead0000))
        assert complete(uc,ok=0)==0 and m.u32(uc,m.TABLE)==0 and m.u32(uc,m.TELEMETRY)==0;count+=1
        # Null/unknown completion and ordinary non-helper packets stay native.
        for ov,out in [(0,OUTPUT),(m.OVERLAPPED+0x100,OUTPUT),(m.OVERLAPPED,0)]:
            uc,_=vm(stubs,route);post(uc);assert complete(uc,ov=ov,out=out)==1
            assert m.u32(uc,m.TABLE)==m.OVERLAPPED and m.u32(uc,m.TELEMETRY)==0;count+=1
        for addr,length in [(m.sockaddr([192,168,1,9],2302),16),(m.sockaddr([127,0,0,1],9999),16),(m.sockaddr([127,0,0,1],40000),8)]:
            uc,_=vm(stubs,route);post(uc);uc.mem_write(m.FROM,addr);m.write32(uc,m.FROM_LEN,length)
            complete(uc);assert bytes(uc.mem_read(m.FROM,16))==addr and m.u32(uc,m.TABLE)==0 and m.u32(uc,m.TELEMETRY)==0;count+=1
        # Non-pending errors release buffers; pending errors retain them.
        for error,result,retained in [(10038,0xffffffff,False),(997,0xffffffff,True),(10038,0,True)]:
            uc,_=vm(stubs,route);m.write32(uc,ERROR,error);m.write32(uc,POST_RESULT,result)
            assert post(uc)==result and bool(m.u32(uc,m.TABLE))==retained
            assert m.u32(uc,ERROR)==error;count+=1
        # Callback completion belongs to the native callback, not this table.
        uc,_=vm(stubs,route);assert post(uc,callback=m.ORIGINAL)==0xffffffff
        assert bytes(uc.mem_read(m.TABLE,64*16))==bytes(64*16);count+=1
        # Concurrent receives can finish in reverse order without crossing sockets.
        uc,_=vm(stubs,route);ov2=m.OVERLAPPED+32;from2=m.FROM+64
        post(uc);post(uc,ov2,from2,m.SOCKET+1)
        uc.mem_write(from2,m.sockaddr([127,0,0,1],40000));complete(uc,ov2)
        assert m.u32(uc,m.TABLE)==m.OVERLAPPED and bytes(uc.mem_read(from2,16))==m.sockaddr(remote,ports[0])
        uc.mem_write(m.FROM,m.sockaddr([127,0,0,1],40000));complete(uc)
        assert m.u32(uc,m.TABLE)==0 and m.u32(uc,m.TELEMETRY)==2;count+=2
    for route in [55119,55120]:
        for peer in [2,254]:
            for port in [2303,31568,60181]:
                uc,_=vm(stubs,route);assert post(uc)==0xffffffff
                uc.mem_write(m.FROM,m.sockaddr([127,0,0,peer],port));assert complete(uc)==1
                assert bytes(uc.mem_read(m.FROM,16))==m.sockaddr([198,18,0,peer],port)
                assert m.u32(uc,m.TABLE)==0 and m.u32(uc,m.TELEMETRY)==1
                assert m.u32(uc,BYTES)==123 and m.u32(uc,KEY)==0x87654321
                count+=1
        uc,_=vm(stubs,route);post(uc);uc.mem_write(m.FROM,m.sockaddr([127,0,0,1],60181));complete(uc)
        assert bytes(uc.mem_read(m.FROM,16))==m.sockaddr([127,0,0,1],60181) and m.u32(uc,m.TELEMETRY)==0;count+=1
    for port in [40000,40001,40002,40003,40004,40005]:
        uc,_=vm(stubs,55026);uc.mem_write(m.TELEMETRY+8,bytes([127,0,0,1]));post(uc)
        native=m.sockaddr([127,0,0,1],port);uc.mem_write(m.FROM,native);complete(uc)
        expected=m.sockaddr([127,0,0,1],31568+port-40002)if 40002<=port<=40004 else native
        assert bytes(uc.mem_read(m.FROM,16))==expected
        assert m.u32(uc,m.TELEMETRY)==(1 if 40002<=port<=40004 else 0)
        assert m.u32(uc,m.TABLE)==0
        count+=1
    return count

if __name__=='__main__':
    with tempfile.TemporaryDirectory(prefix='gnh-dp8-')as temp:
        _,stubs=m.production_stubs(temp,EXTRA);count=checks(stubs)
    print(f'PASS: {count} actual x86 IOCP cases; completion ordering, native errors/timeouts, buffer lifetime, fixed remote identity, source ports and caller stack/registers.')
