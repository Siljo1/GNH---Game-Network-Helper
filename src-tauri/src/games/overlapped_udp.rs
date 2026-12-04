//! Scoped WSARecvFrom completion paths (32-bit Winsock).
//! Pending operations retain their real result/error; only a completed helper
//! sockaddr is restored, using the same peer state as synchronous receives.
use crate::{append_u32_le, append_x86_jcc_rel32_placeholder, patch_x86_jcc_rel32};

pub const ENTRIES: u32 = 64;
pub const TABLE_BYTES: u32 = ENTRIES * 16 + 4;

pub fn uses_completion_port(route: u16) -> bool { matches!(route,55019|55020|55022|55026|55119|55120) }
pub fn needs_tracking(route: u16) -> bool { route == 55017 || uses_completion_port(route) }

fn jump(code: &mut Vec<u8>) -> usize {
    let at=code.len(); code.extend_from_slice(&[0xe9,0,0,0,0]); at
}
fn patch_jump(code: &mut [u8], at: usize, target: usize) -> Result<(),String> {
    let distance=i32::try_from(target as i64-at as i64-5).map_err(|_|"Overlapped UDP jump exceeds x86 range.")?;
    code[at+1..at+5].copy_from_slice(&distance.to_le_bytes()); Ok(())
}
fn mov_esi(code: &mut Vec<u8>, value:u32) { code.push(0xbe);append_u32_le(code,value); }
fn mov_ecx(code: &mut Vec<u8>, value:u32) { code.push(0xb9);append_u32_le(code,value); }

/// Prefix the established receive stub; all registers and original arguments
/// are restored before it runs. OVERLAPPED identifies a record; completion
/// also checks its socket before consuming it.
pub fn track_receive(table:u32, receive_stub:Vec<u8>) -> Result<Vec<u8>,String> {
    let overflow=table.checked_add(ENTRIES*16).ok_or("Overlapped UDP table overflow.")?;
    let mut code=Vec::with_capacity(256+receive_stub.len());
    code.extend_from_slice(&[0x55,0x8b,0xec,0x60]); // frame, pushad
    let mut done=Vec::new();
    code.extend_from_slice(&[0x8b,0x55,0x24,0x85,0xd2]); // lpOverlapped
    done.push(append_x86_jcc_rel32_placeholder(&mut code,0x84));
    // This adapter handles event-based completion, not completion callbacks.
    code.extend_from_slice(&[0x83,0x7d,0x28,0]);
    done.push(append_x86_jcc_rel32_placeholder(&mut code,0x85));
    for offset in [0x1c,0x20] { // from and fromlen must remain valid until completion
        code.extend_from_slice(&[0x8b,0x45,offset,0x85,0xc0]);
        done.push(append_x86_jcc_rel32_placeholder(&mut code,0x84));
    }
    mov_esi(&mut code,table);mov_ecx(&mut code,ENTRIES);
    let search=code.len();
    code.extend_from_slice(&[0x39,0x16]); // existing OVERLAPPED?
    let existing=append_x86_jcc_rel32_placeholder(&mut code,0x84);
    code.extend_from_slice(&[0x83,0xc6,0x10,0x49]);
    let search_more=append_x86_jcc_rel32_placeholder(&mut code,0x85);
    patch_x86_jcc_rel32(&mut code,search_more,search)?;
    mov_esi(&mut code,table);mov_ecx(&mut code,ENTRIES);
    let claim=code.len();
    code.extend_from_slice(&[0x31,0xc0,0xf0,0x0f,0xb1,0x16]); // atomic claim of a free slot
    let claimed=append_x86_jcc_rel32_placeholder(&mut code,0x84);
    code.extend_from_slice(&[0x83,0xc6,0x10,0x49]);
    let claim_more=append_x86_jcc_rel32_placeholder(&mut code,0x85);
    patch_x86_jcc_rel32(&mut code,claim_more,claim)?;
    code.extend_from_slice(&[0xf0,0xff,0x05]);append_u32_le(&mut code,overflow);
    let full=jump(&mut code); // preserve the real receive even if tracking is full
    let found=code.len();
    for at in [existing,claimed] {patch_x86_jcc_rel32(&mut code,at,found)?;}
    for (argument,field) in [(0x1c,4),(0x20,8),(8,12)] {
        code.extend_from_slice(&[0x8b,0x45,argument,0x89,0x46,field]);
    }
    let finish=code.len();
    for at in done {patch_x86_jcc_rel32(&mut code,at,finish)?;}
    patch_jump(&mut code,full,finish)?;
    code.extend_from_slice(&[0x61,0x8b,0xe5,0x5d]); // popad, restore frame, fall through
    code.extend_from_slice(&receive_stub);
    Ok(code)
}

/// Called only after the original WSAGetOverlappedResult returns TRUE. Failed
/// or pending operations never read/alter the caller's unfinished sockaddr.
pub fn completed_result(original:u32,table:u32,route:u16,helper:u16,
                        virtualized_counter:u32,last_ip:u32) -> Result<Vec<u8>,String> {
    table.checked_add(TABLE_BYTES).ok_or("Overlapped UDP table overflow.")?;
    let mut code=Vec::with_capacity(384);
    code.extend_from_slice(&[0x55,0x8b,0xec]);
    for offset in [0x18,0x14,0x10,0x0c,8] {code.extend_from_slice(&[0xff,0x75,offset]);}
    code.push(0xb8);append_u32_le(&mut code,original);
    code.extend_from_slice(&[0xff,0xd0,0x85,0xc0]);
    let not_completed=append_x86_jcc_rel32_placeholder(&mut code,0x84);
    code.push(0x60); // keep the native BOOL and all nonvolatile registers
    code.extend_from_slice(&[0x8b,0x55,0x0c,0x8b,0x5d,8,0xbf]);
    append_u32_le(&mut code,table);mov_esi(&mut code,ENTRIES);
    let search=code.len();
    code.extend_from_slice(&[0x39,0x17]);
    let other_operation=append_x86_jcc_rel32_placeholder(&mut code,0x85);
    code.extend_from_slice(&[0x39,0x5f,0x0c]);
    let other_socket=append_x86_jcc_rel32_placeholder(&mut code,0x85);
    code.extend_from_slice(&[0x8b,0x57,4,0x8b,0x4f,8,0x85,0xd2]);
    let null_from=append_x86_jcc_rel32_placeholder(&mut code,0x84);
    code.extend_from_slice(&[0x85,0xc9]);
    let null_length=append_x86_jcc_rel32_placeholder(&mut code,0x84);
    code.extend_from_slice(&[0x83,0x39,0x10]);
    let short_address=append_x86_jcc_rel32_placeholder(&mut code,0x8c);
    super::legacy_lan_route::append_helper_source(&mut code,route,helper,virtualized_counter,last_ip)?;
    let release=code.len();
    for at in [null_from,null_length,short_address] {patch_x86_jcc_rel32(&mut code,at,release)?;}
    code.extend_from_slice(&[0x31,0xc0,0x87,0x07]); // free this completed record atomically
    let matched=jump(&mut code);
    let next=code.len();
    for at in [other_operation,other_socket] {patch_x86_jcc_rel32(&mut code,at,next)?;}
    code.extend_from_slice(&[0x83,0xc7,0x10,0x4e]);
    let more=append_x86_jcc_rel32_placeholder(&mut code,0x85);
    patch_x86_jcc_rel32(&mut code,more,search)?;
    let restore=code.len();code.push(0x61);
    patch_jump(&mut code,matched,restore)?;
    let finish=code.len();
    patch_x86_jcc_rel32(&mut code,not_completed,finish)?;
    code.extend_from_slice(&[0x8b,0xe5,0x5d,0xc2,0x14,0]);
    Ok(code)
}

/// DirectPlay 8 receives can complete through an IO completion port instead
/// of WSAGetOverlappedResult. Match only a WSARecvFrom we actually posted.
/// FALSE + null OVERLAPPED is a timeout; FALSE + a known OVERLAPPED retires a
/// failed operation without touching its unfinished address or error value.
pub fn queued_completion(original:u32,table:u32,route:u16,helper:u16,
                         virtualized_counter:u32,last_ip:u32) -> Result<Vec<u8>,String> {
    if !uses_completion_port(route) { return Err("IOCP routing is not enabled for this game.".into()); }
    table.checked_add(TABLE_BYTES).ok_or("Overlapped UDP table overflow.")?;
    let mut code=Vec::with_capacity(384);
    code.extend_from_slice(&[0x55,0x8b,0xec]);
    for offset in [0x18,0x14,0x10,0x0c,8] {code.extend_from_slice(&[0xff,0x75,offset]);}
    code.push(0xb8);append_u32_le(&mut code,original);code.extend_from_slice(&[0xff,0xd0,0x60]);
    code.extend_from_slice(&[0x8b,0xd8,0x8b,0x4d,0x14,0x85,0xc9]); // BOOL, OVERLAPPED**
    let null_output=append_x86_jcc_rel32_placeholder(&mut code,0x84);
    code.extend_from_slice(&[0x8b,0x11,0x85,0xd2]);
    let null_operation=append_x86_jcc_rel32_placeholder(&mut code,0x84);
    code.push(0xbf);append_u32_le(&mut code,table);mov_esi(&mut code,ENTRIES);
    let search=code.len();code.extend_from_slice(&[0x39,0x17]);
    let other=append_x86_jcc_rel32_placeholder(&mut code,0x85);
    code.extend_from_slice(&[0x85,0xdb]);
    let failed=append_x86_jcc_rel32_placeholder(&mut code,0x84);
    code.extend_from_slice(&[0x8b,0x57,4,0x8b,0x4f,8,0x85,0xd2]);
    let null_from=append_x86_jcc_rel32_placeholder(&mut code,0x84);
    code.extend_from_slice(&[0x85,0xc9]);
    let null_length=append_x86_jcc_rel32_placeholder(&mut code,0x84);
    code.extend_from_slice(&[0x83,0x39,0x10]);
    let short=append_x86_jcc_rel32_placeholder(&mut code,0x8c);
    super::legacy_lan_route::append_helper_source(&mut code,route,helper,virtualized_counter,last_ip)?;
    let release=code.len();
    for at in [failed,null_from,null_length,short] {patch_x86_jcc_rel32(&mut code,at,release)?;}
    code.extend_from_slice(&[0x31,0xc0,0x87,0x07]);
    let matched=jump(&mut code);
    let next=code.len();patch_x86_jcc_rel32(&mut code,other,next)?;
    code.extend_from_slice(&[0x83,0xc7,0x10,0x4e]);
    let more=append_x86_jcc_rel32_placeholder(&mut code,0x85);patch_x86_jcc_rel32(&mut code,more,search)?;
    let restore=code.len();
    for at in [null_output,null_operation] {patch_x86_jcc_rel32(&mut code,at,restore)?;}
    patch_jump(&mut code,matched,restore)?;
    code.extend_from_slice(&[0x61,0x8b,0xe5,0x5d,0xc2,0x14,0]);
    Ok(code)
}

/// Register before posting so another IOCP thread cannot outrun registration;
/// retire immediate non-pending errors before the caller can free/reuse its
/// receive buffers. The original result and Winsock last error are preserved.
pub fn track_iocp_receive(table:u32,get_last_error:u32,receive_stub:Vec<u8>) -> Result<Vec<u8>,String> {
    let mut wrapper=vec![0x55,0x8b,0xec];
    for offset in [0x28,0x24,0x20,0x1c,0x18,0x14,0x10,0x0c,8] {wrapper.extend_from_slice(&[0xff,0x75,offset]);}
    let call=jump(&mut wrapper);wrapper[call]=0xe8;
    wrapper.extend_from_slice(&[0x83,0xf8,0xff]);
    let success=append_x86_jcc_rel32_placeholder(&mut wrapper,0x85);
    wrapper.push(0x60);wrapper.push(0xb8);append_u32_le(&mut wrapper,get_last_error);wrapper.extend_from_slice(&[0xff,0xd0,0x3d]);append_u32_le(&mut wrapper,997);
    let pending=append_x86_jcc_rel32_placeholder(&mut wrapper,0x84);
    wrapper.extend_from_slice(&[0x8b,0x55,0x24,0x85,0xd2]);
    let null=append_x86_jcc_rel32_placeholder(&mut wrapper,0x84);
    mov_esi(&mut wrapper,table);mov_ecx(&mut wrapper,ENTRIES);
    let search=wrapper.len();wrapper.extend_from_slice(&[0x39,0x16]);
    let other=append_x86_jcc_rel32_placeholder(&mut wrapper,0x85);
    wrapper.extend_from_slice(&[0x8b,0x45,8,0x39,0x46,0x0c]);
    let socket=append_x86_jcc_rel32_placeholder(&mut wrapper,0x85);
    wrapper.extend_from_slice(&[0x31,0xc0,0x87,0x06]);let released=jump(&mut wrapper);
    let next=wrapper.len();
    for at in [other,socket] {patch_x86_jcc_rel32(&mut wrapper,at,next)?;}
    wrapper.extend_from_slice(&[0x83,0xc6,0x10,0x49]);
    let more=append_x86_jcc_rel32_placeholder(&mut wrapper,0x85);patch_x86_jcc_rel32(&mut wrapper,more,search)?;
    let restore=wrapper.len();
    for at in [pending,null] {patch_x86_jcc_rel32(&mut wrapper,at,restore)?;}
    patch_jump(&mut wrapper,released,restore)?;wrapper.push(0x61);
    let finish=wrapper.len();patch_x86_jcc_rel32(&mut wrapper,success,finish)?;
    wrapper.extend_from_slice(&[0x8b,0xe5,0x5d,0xc2,0x24,0]);
    let receive=wrapper.len();patch_jump(&mut wrapper,call,receive)?;wrapper.extend_from_slice(&receive_stub);
    track_receive(table,wrapper)
}
