#![allow(dead_code)]
use std::time::Duration;
struct GnhP2pPeer {srtt_ms:Option<u64>,rttvar_ms:Option<u64>,last_rtt_ms:Option<u64>}
/* PRODUCTION_ITEMS */
fn peer(ms:u64)->GnhP2pPeer{GnhP2pPeer{srtt_ms:Some(ms),rttvar_ms:Some(10),last_rtt_ms:Some(ms)}}
struct ResultCase{reset_at:Option<u64>,acked_at:Option<u64>,retries:u8,attempts:Vec<u64>}
// All game frames are delivered. The first `lost_acks` ACKs for frame1 are
// dropped, and the later frames' ACKs arrive in a burst after one real RTT.
// This models ACK loss/reordering without assuming the native game has failed.
fn run(rtt:u64,lost_acks:usize,known_rtt:bool)->ResultCase{
 let p=if known_rtt{peer(rtt)}else{GnhP2pPeer{srtt_ms:None,rttvar_ms:None,last_rtt_ms:None}};
 let mut sent=0;let mut retries=0;let mut attempts=vec![0];
 let mut acknowledgements=if lost_acks==0{vec![rtt]}else{Vec::new()};
 for now in 1..=60_000{
  if acknowledgements.contains(&now){return ResultCase{reset_at:None,acked_at:Some(now),retries,attempts};}
  let delay=gnh_p2p_reliable_retry_delay(&p,true,true,retries).as_millis()as u64;
  let timer=now-sent>=delay;
  let later_ack=now>=rtt&&(now-rtt)%2==0&&(now-rtt)/2<32;
  let fast=later_ack&&now-sent>=gnh_p2p_fast_repair_wait(Duration::from_millis(delay),true).as_millis()as u64&&retries<GNH_P2P_RELIABLE_MAX_RETRIES;
  if timer&&retries>=GNH_P2P_RELIABLE_MAX_RETRIES{return ResultCase{reset_at:Some(now),acked_at:None,retries,attempts};}
  if timer||fast{
   retries+=1;sent=now;attempts.push(now);
   if attempts.len()>lost_acks{acknowledgements.push(now+rtt);}
  }
 }
 ResultCase{reset_at:None,acked_at:None,retries,attempts}
}
#[test]fn healthy_550ms_peer_is_allowed_a_whole_round_trip_before_retry(){
 let r=run(550,0,true);assert_eq!(r.acked_at,Some(550));assert_eq!(r.retries,0,"healthy WAN ACK is still in flight; attempts={:?}",r.attempts);
}
#[test]fn two_lost_acks_and_a_burst_of_later_acks_do_not_reset_the_stream(){
 let r=run(550,2,true);
 assert!(r.reset_at.is_none(),"reset at {:?} before a valid delayed ACK; attempts={:?}",r.reset_at,r.attempts);
 assert!(r.acked_at.is_some());assert!(r.retries<GNH_P2P_RELIABLE_MAX_RETRIES);
}
#[test]fn repeated_ack_loss_recovers_on_a_275ms_path(){
 let r=run(275,3,true);assert!(r.reset_at.is_none(),"{:?}",r.reset_at);assert!(r.acked_at.is_some());assert_eq!(r.retries,3);
}
#[test]fn unknown_wan_rtt_does_not_spend_its_budget_during_initial_handshake(){
 let r=run(550,0,false);assert_eq!(r.acked_at,Some(550));assert_eq!(r.retries,0);
}
#[test]fn policy_is_only_for_exact_longbow_tcp_host_and_join_lanes(){
 for role in [Some("host"),Some("join")]{assert!(gnh_p2p_longbow_wan_policy("DIRECT-TCP-longbow2",role));assert!(gnh_p2p_longbow_wan_policy("direct-tcp-LONGBOW2",role));}
 for lane in ["DIRECT-TCP-terraria","DIRECT-TCP-gothic_coop","DIRECT-TCP-custom","DIRECT-UDP-longbow2","IPX-longbow2","DIRECT-TCP-longbow2-test"]{assert!(!gnh_p2p_longbow_wan_policy(lane,Some("host")));}
 assert!(!gnh_p2p_longbow_wan_policy("DIRECT-TCP-longbow2",None));
}
#[test]fn unrelated_lanes_keep_their_original_timeouts_and_fast_repair(){
 for ms in [1,20,275,550,2000]{let p=peer(ms);
  assert_eq!(gnh_p2p_retransmit_timeout(&p,true,false).as_millis(),(ms+40).clamp(15,200)as u128);
  assert_eq!(gnh_p2p_retransmit_timeout(&p,false,false).as_millis(),(ms*2+20).clamp(60,300)as u128);
  assert_eq!(gnh_p2p_fast_repair_wait(Duration::from_secs(5),false),Duration::from_millis(2));
  assert_eq!(gnh_p2p_reliable_retry_delay(&p,true,false,5),gnh_p2p_retransmit_timeout(&p,true,false));
 }
}
#[test]fn healthy_lan_base_delay_is_preserved_and_retry_backoff_is_bounded(){
 let p=peer(20);assert_eq!(gnh_p2p_retransmit_timeout(&p,true,true),gnh_p2p_retransmit_timeout(&p,true,false));
 let p=peer(550);let mut previous=Duration::ZERO;
 for retries in 0..=u8::MAX{let wait=gnh_p2p_reliable_retry_delay(&p,true,true,retries);assert!(wait>=previous);assert!(wait<=Duration::from_secs(5));assert_eq!(gnh_p2p_fast_repair_wait(wait,true),wait);previous=wait;}
 assert!(gnh_p2p_retransmit_timeout(&p,true,true)>=Duration::from_millis(550));
}
#[test]fn a_recent_rtt_spike_is_not_hidden_by_older_smoothed_samples(){
 let p=GnhP2pPeer{srtt_ms:Some(30),rttvar_ms:Some(5),last_rtt_ms:Some(550)};
 assert!(gnh_p2p_retransmit_timeout(&p,true,true)>=Duration::from_millis(550));
}
