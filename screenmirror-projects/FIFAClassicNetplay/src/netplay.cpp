#include "netplay.h"
#ifdef _WIN32
#include <winsock2.h>
#include <ws2tcpip.h>
#include <cstring>
#include <iostream>
#include <vector>
#include <algorithm>

#pragma pack(push,1)
struct Packet {
    uint32_t magic;
    uint8_t type;
    uint8_t player;
    uint16_t vk;
    uint32_t seq;
    uint32_t value;
};
#pragma pack(pop)

static constexpr uint32_t MAGIC = 0x35434E46; // FNC5
static constexpr uint8_t MSG_HELLO=1, MSG_WELCOME=2, MSG_INPUT=3, MSG_ACK=4, MSG_HEARTBEAT=5, MSG_STATE=6,
    MSG_SYNC_REQUEST=7, MSG_SYNC_COMMIT=8, MSG_START_REQUEST=9, MSG_START_COMMIT=10,
    MSG_INPUT_REQUEST=11, MSG_INPUT_COMMIT=12;
static constexpr auto RETRY_AFTER = std::chrono::milliseconds(45);
static constexpr auto STATE_EVERY = std::chrono::milliseconds(80);
static constexpr auto HEARTBEAT_EVERY = std::chrono::milliseconds(500);
static constexpr auto PEER_WARNING_AFTER = std::chrono::milliseconds(2500);
static constexpr int MAX_RETRIES = 40;

static bool wsa_init() {
    static bool done=false;
    if (done) return true;
    WSADATA w{};
    if (WSAStartup(MAKEWORD(2,2), &w) != 0) return false;
    done=true; return true;
}
static SOCKET S(void* p){ return (SOCKET)(uintptr_t)p; }
static void* P(SOCKET s){ return (void*)(uintptr_t)s; }

static uint32_t control_bit(uint16_t vk) {
    switch (vk) {
        case VK_UP: return 1u<<0;
        case VK_DOWN: return 1u<<1;
        case VK_LEFT: return 1u<<2;
        case VK_RIGHT: return 1u<<3;
        case '1': return 1u<<4;
        case '2': return 1u<<5;
        default: return 0;
    }
}
static uint16_t bit_vk(int bit) {
    switch (bit) {
        case 0: return VK_UP;
        case 1: return VK_DOWN;
        case 2: return VK_LEFT;
        case 3: return VK_RIGHT;
        case 4: return '1';
        case 5: return '2';
        default: return 0;
    }
}

NetplayPeer::~NetplayPeer(){ stop(); }

bool NetplayPeer::send_raw(const void* data, int bytes) {
    std::lock_guard<std::mutex> g(send_mutex_);
    if(!sock_) return false;
    sockaddr_in a{}; a.sin_family=AF_INET; a.sin_addr.s_addr=peer_addr_; a.sin_port=htons(peer_port_);
    return sendto(S(sock_),(const char*)data,bytes,0,(sockaddr*)&a,sizeof(a))==bytes;
}

bool NetplayPeer::host(uint16_t port, ReceiveFn receive) {
    if(!wsa_init()) return false;
    SOCKET s=socket(AF_INET,SOCK_DGRAM,IPPROTO_UDP); if(s==INVALID_SOCKET) return false;
    sockaddr_in a{}; a.sin_family=AF_INET; a.sin_addr.s_addr=INADDR_ANY; a.sin_port=htons(port);
    if(bind(s,(sockaddr*)&a,sizeof(a))==SOCKET_ERROR){closesocket(s);return false;}
    sock_=P(s); running_=true; is_host_=true;
    std::cout << "Waiting for peer on UDP " << port << "...\n";

    // Robust handshake: old ACK/heartbeat/input datagrams can still arrive after a previous run.
    // Never fail because the *first* packet is stale; ignore everything until a real HELLO arrives.
    DWORD tv=500; setsockopt(s,SOL_SOCKET,SO_RCVTIMEO,(char*)&tv,sizeof(tv));
    const auto deadline=std::chrono::steady_clock::now()+std::chrono::seconds(30);
    bool got_hello=false;
    sockaddr_in from{};
    while(running_ && std::chrono::steady_clock::now()<deadline) {
        int fl=sizeof(from); Packet p{};
        int n=recvfrom(s,(char*)&p,sizeof(p),0,(sockaddr*)&from,&fl);
        if(n==SOCKET_ERROR) {
            const int e=WSAGetLastError();
            if(e==WSAETIMEDOUT || e==WSAEWOULDBLOCK) continue;
            stop(); return false;
        }
        if(n!=(int)sizeof(p) || p.magic!=MAGIC || p.type!=MSG_HELLO) {
            // Stale/foreign UDP packet: ignore and keep waiting.
            continue;
        }
        peer_addr_=from.sin_addr.s_addr; peer_port_=ntohs(from.sin_port);
        got_hello=true;
        break;
    }
    if(!got_hello){ stop(); return false; }

    tv=0; setsockopt(s,SOL_SOCKET,SO_RCVTIMEO,(char*)&tv,sizeof(tv));
    last_peer_seen_=std::chrono::steady_clock::now(); connected_=true; peer_alive_=true;
    Packet w{}; w.magic=MAGIC; w.type=MSG_WELCOME;
    // Send WELCOME several times so a single lost datagram cannot kill the handshake.
    for(int i=0;i<5;++i){ send_raw(&w,sizeof(w)); Sleep(20); }
    std::cout << "Peer connected. Reliable input channel active.\n";
    return start_threads(receive);
}

bool NetplayPeer::join(const std::string& host, uint16_t port, ReceiveFn receive) {
    if(!wsa_init()) return false;
    SOCKET s=socket(AF_INET,SOCK_DGRAM,IPPROTO_UDP); if(s==INVALID_SOCKET) return false;
    sockaddr_in a{}; a.sin_family=AF_INET; a.sin_port=htons(port);
    if(inet_pton(AF_INET,host.c_str(),&a.sin_addr)!=1){closesocket(s);return false;}
    sock_=P(s); running_=true; is_host_=false; peer_addr_=a.sin_addr.s_addr; peer_port_=port;

    // Retry HELLO for up to 30 seconds. Ignore stale/foreign packets instead of failing immediately.
    DWORD tv=500; setsockopt(s,SOL_SOCKET,SO_RCVTIMEO,(char*)&tv,sizeof(tv));
    const auto deadline=std::chrono::steady_clock::now()+std::chrono::seconds(30);
    bool got_welcome=false;
    while(running_ && std::chrono::steady_clock::now()<deadline) {
        Packet h{}; h.magic=MAGIC; h.type=MSG_HELLO;
        if(!send_raw(&h,sizeof(h))){ stop(); return false; }

        sockaddr_in from{}; int fl=sizeof(from); Packet w{};
        int n=recvfrom(s,(char*)&w,sizeof(w),0,(sockaddr*)&from,&fl);
        if(n==SOCKET_ERROR) {
            const int e=WSAGetLastError();
            if(e==WSAETIMEDOUT || e==WSAEWOULDBLOCK) continue;
            stop(); return false;
        }
        if(n!=(int)sizeof(w) || w.magic!=MAGIC || w.type!=MSG_WELCOME) continue;
        if(from.sin_addr.s_addr!=peer_addr_ || ntohs(from.sin_port)!=peer_port_) continue;
        got_welcome=true;
        break;
    }
    if(!got_welcome){ stop(); return false; }

    tv=0; setsockopt(s,SOL_SOCKET,SO_RCVTIMEO,(char*)&tv,sizeof(tv));
    last_peer_seen_=std::chrono::steady_clock::now(); connected_=true; peer_alive_=true;
    std::cout << "Connected to host. Reliable input channel active.\n";
    return start_threads(receive);
}

bool NetplayPeer::start_threads(ReceiveFn receive){
    receive_cb_=receive;
    recv_thread_=std::thread([this,receive]{ receiver_loop(receive); });
    maintenance_thread_=std::thread([this]{ maintenance_loop(); });
    return true;
}

void NetplayPeer::receiver_loop(ReceiveFn receive) {
    SOCKET s=S(sock_);
    while(running_) {
        Packet p{}; sockaddr_in from{}; int fl=sizeof(from);
        int n=recvfrom(s,(char*)&p,sizeof(p),0,(sockaddr*)&from,&fl);
        if(!running_) break;
        if(n!=(int)sizeof(p) || p.magic!=MAGIC) continue;
        if(from.sin_addr.s_addr!=peer_addr_ || ntohs(from.sin_port)!=peer_port_) continue;
        {
            std::lock_guard<std::mutex> g(state_mutex_);
            last_peer_seen_=std::chrono::steady_clock::now();
            warned_timeout_=false;
        }
        peer_alive_=true;

        if(p.type==MSG_ACK) {
            std::lock_guard<std::mutex> g(pending_mutex_);
            pending_.erase(p.seq);
            continue;
        }
        if(p.type==MSG_HEARTBEAT) continue;

        if(p.type==MSG_SYNC_REQUEST) {
            Packet ack{}; ack.magic=MAGIC; ack.type=MSG_ACK; ack.seq=p.seq; send_raw(&ack,sizeof(ack));
            if(is_host_) {
                const uint32_t prev=last_sync_request_.load();
                if(p.seq<=prev) continue;
                last_sync_request_=p.seq;
                const uint32_t sid=next_sync_id_.fetch_add(1);
                Packet c{}; c.magic=MAGIC; c.type=MSG_SYNC_COMMIT; c.seq=sid;
                for(int i=0;i<5;++i) { send_raw(&c,sizeof(c)); Sleep(8); }
                last_sync_commit_=sid;
                if(receive_cb_) receive_cb_(InputEvent{sid,0x0D,1,0});
            }
            continue;
        }
        if(p.type==MSG_SYNC_COMMIT) {
            Packet ack{}; ack.magic=MAGIC; ack.type=MSG_ACK; ack.seq=p.seq; send_raw(&ack,sizeof(ack));
            uint32_t prev=last_sync_commit_.load();
            if(p.seq>prev) {
                last_sync_commit_=p.seq;
                if(receive_cb_) receive_cb_(InputEvent{p.seq,0x0D,1,0});
            }
            continue;
        }
        if(p.type==MSG_START_REQUEST) {
            Packet ack{}; ack.magic=MAGIC; ack.type=MSG_ACK; ack.seq=p.seq; send_raw(&ack,sizeof(ack));
            if(is_host_) {
                const uint32_t prev=last_start_request_.load();
                if(p.seq<=prev) continue;
                last_start_request_=p.seq;
                const uint32_t sid=next_sync_id_.fetch_add(1);
                Packet c{}; c.magic=MAGIC; c.type=MSG_START_COMMIT; c.seq=sid;
                for(int i=0;i<5;++i) { send_raw(&c,sizeof(c)); Sleep(8); }
                last_start_commit_=sid;
                if(receive_cb_) receive_cb_(InputEvent{sid,VK_F11,1,3});
            }
            continue;
        }
        if(p.type==MSG_START_COMMIT) {
            Packet ack{}; ack.magic=MAGIC; ack.type=MSG_ACK; ack.seq=p.seq; send_raw(&ack,sizeof(ack));
            uint32_t prev=last_start_commit_.load();
            if(p.seq>prev) {
                last_start_commit_=p.seq;
                if(receive_cb_) receive_cb_(InputEvent{p.seq,VK_F11,1,3});
            }
            continue;
        }
        if(p.type==MSG_INPUT_REQUEST) {
            Packet ack{}; ack.magic=MAGIC; ack.type=MSG_ACK; ack.seq=p.seq; send_raw(&ack,sizeof(ack));
            if(is_host_) {
                const uint32_t prev=last_input_request_.load();
                if(p.seq<=prev) continue;
                last_input_request_=p.seq;
                const uint32_t cid=next_sync_id_.fetch_add(1);
                Packet c{}; c.magic=MAGIC; c.type=MSG_INPUT_COMMIT; c.player=p.player; c.vk=p.vk; c.seq=cid; c.value=p.value;
                for(int i=0;i<5;++i) { send_raw(&c,sizeof(c)); Sleep(5); }
                last_input_commit_=cid;
                if(receive_cb_) receive_cb_(InputEvent{cid,p.vk,(uint8_t)(p.value?1:0),p.player});
            }
            continue;
        }
        if(p.type==MSG_INPUT_COMMIT) {
            Packet ack{}; ack.magic=MAGIC; ack.type=MSG_ACK; ack.seq=p.seq; send_raw(&ack,sizeof(ack));
            uint32_t prev=last_input_commit_.load();
            if(p.seq>prev) {
                last_input_commit_=p.seq;
                if(receive_cb_) receive_cb_(InputEvent{p.seq,p.vk,(uint8_t)(p.value?1:0),p.player});
            } else {
                duplicate_inputs_++;
            }
            continue;
        }
        if(p.type==MSG_STATE) {
            // 1.12 lockstep experiment: state snapshots are intentionally ignored for gameplay injection.
            // Reliable INPUT_REQUEST/INPUT_COMMIT packets define the authoritative input stream.
            continue;
        }
        if(p.type==MSG_INPUT) {
            Packet ack{}; ack.magic=MAGIC; ack.type=MSG_ACK; ack.seq=p.seq;
            send_raw(&ack,sizeof(ack));
            if(p.player<1 || p.player>2) continue;
            {
                std::lock_guard<std::mutex> g(state_mutex_);
                if(p.seq<=last_input_seq_[p.player]) { duplicate_inputs_++; continue; }
                last_input_seq_[p.player]=p.seq;
                const uint32_t b=control_bit(p.vk);
                if(b) {
                    if(p.value) remote_state_[p.player]|=b;
                    else remote_state_[p.player]&=~b;
                }
            }
            received_inputs_++;
            InputEvent e{p.seq,p.vk,(uint8_t)(p.value?1:0),p.player};
            receive(e);
        }
    }
}

void NetplayPeer::handle_state(uint8_t player,uint32_t seq,uint32_t mask,ReceiveFn receive) {
    if(player<1 || player>2) return;
    uint32_t before=0, changed=0;
    {
        std::lock_guard<std::mutex> g(state_mutex_);
        if(seq<=last_state_seq_[player]) return;
        last_state_seq_[player]=seq;
        before=remote_state_[player];
        changed=before^mask;
        remote_state_[player]=mask;
    }
    if(!changed) return;
    for(int bit=0;bit<6;++bit) {
        const uint32_t b=1u<<bit;
        if(!(changed&b)) continue;
        const uint16_t vk=bit_vk(bit);
        const bool down=(mask&b)!=0;
        state_repairs_++;
        InputEvent e{seq,vk,(uint8_t)(down?1:0),player};
        receive(e);
    }
}


bool NetplayPeer::request_sync_enter(){
    if(!connected_||!sock_) return false;
    if(is_host_) {
        const uint32_t sid=next_sync_id_.fetch_add(1);
        Packet c{}; c.magic=MAGIC; c.type=MSG_SYNC_COMMIT; c.seq=sid;
        for(int i=0;i<5;++i) { send_raw(&c,sizeof(c)); Sleep(8); }
        last_sync_commit_=sid;
        if(receive_cb_) receive_cb_(InputEvent{sid,0x0D,1,0});
        return true;
    }
    const uint32_t seq=next_seq_.fetch_add(1);
    Packet p{}; p.magic=MAGIC; p.type=MSG_SYNC_REQUEST; p.seq=seq;
    if(!send_raw(&p,sizeof(p))) return false;
    { std::lock_guard<std::mutex> g(pending_mutex_); PendingPacket pp{}; std::memcpy(pp.bytes,&p,sizeof(p)); pp.last_sent=std::chrono::steady_clock::now(); pending_[seq]=pp; }
    return true;
}

bool NetplayPeer::request_sync_start(){
    if(!connected_||!sock_) return false;
    if(is_host_) {
        const uint32_t sid=next_sync_id_.fetch_add(1);
        Packet c{}; c.magic=MAGIC; c.type=MSG_START_COMMIT; c.seq=sid;
        for(int i=0;i<5;++i) { send_raw(&c,sizeof(c)); Sleep(8); }
        last_start_commit_=sid;
        if(receive_cb_) receive_cb_(InputEvent{sid,VK_F11,1,3});
        return true;
    }
    const uint32_t seq=next_seq_.fetch_add(1);
    Packet p{}; p.magic=MAGIC; p.type=MSG_START_REQUEST; p.seq=seq;
    if(!send_raw(&p,sizeof(p))) return false;
    {
        std::lock_guard<std::mutex> g(pending_mutex_);
        PendingPacket pp{}; std::memcpy(pp.bytes,&p,sizeof(p));
        pp.last_sent=std::chrono::steady_clock::now();
        pending_[seq]=pp;
    }
    return true;
}

bool NetplayPeer::send_input(uint16_t vk,bool down,uint8_t player){
    if(!connected_||!sock_||player<1||player>2) return false;

    // 1.12: no local immediate gameplay injection. Every physical edge becomes a
    // host-authoritative request/commit so BOTH emulators see the same ordered stream.
    const uint32_t b=control_bit(vk);
    if(b) {
        std::lock_guard<std::mutex> g(state_mutex_);
        if(down) local_state_[player]|=b; else local_state_[player]&=~b;
    }

    if(is_host_) {
        const uint32_t cid=next_sync_id_.fetch_add(1);
        Packet c{}; c.magic=MAGIC; c.type=MSG_INPUT_COMMIT; c.player=player; c.vk=vk; c.seq=cid; c.value=down?1u:0u;
        for(int i=0;i<5;++i) { send_raw(&c,sizeof(c)); Sleep(5); }
        last_input_commit_=cid;
        if(receive_cb_) receive_cb_(InputEvent{cid,vk,(uint8_t)(down?1:0),player});
        sent_inputs_++;
        return true;
    }

    const uint32_t req=next_seq_.fetch_add(1);
    Packet p{}; p.magic=MAGIC; p.type=MSG_INPUT_REQUEST; p.player=player; p.vk=vk; p.seq=req; p.value=down?1u:0u;
    if(!send_raw(&p,sizeof(p))) return false;
    {
        std::lock_guard<std::mutex> g(pending_mutex_);
        PendingPacket pp{}; std::memcpy(pp.bytes,&p,sizeof(p)); pp.last_sent=std::chrono::steady_clock::now();
        pending_[req]=pp;
    }
    sent_inputs_++;
    return true;
}

void NetplayPeer::maintenance_loop() {
    auto last_state=std::chrono::steady_clock::now();
    auto last_heartbeat=last_state;
    while(running_) {
        const auto now=std::chrono::steady_clock::now();
        std::vector<Packet> resend;
        {
            std::lock_guard<std::mutex> g(pending_mutex_);
            for(auto it=pending_.begin();it!=pending_.end();) {
                if(now-it->second.last_sent>=RETRY_AFTER) {
                    if(it->second.retries>=MAX_RETRIES) {
                        expired_packets_++;
                        it=pending_.erase(it);
                        continue;
                    }
                    it->second.last_sent=now;
                    ++it->second.retries;
                    Packet rp{}; std::memcpy(&rp,it->second.bytes,sizeof(rp)); resend.push_back(rp);
                    retransmits_++;
                }
                ++it;
            }
        }
        for(const auto& p:resend) send_raw(&p,sizeof(p));

        if(now-last_state>=STATE_EVERY) {
            uint32_t s1=0,s2=0;
            {
                std::lock_guard<std::mutex> g(state_mutex_);
                s1=local_state_[1]; s2=local_state_[2];
            }
            if(s1 || sent_inputs_.load()) {
                Packet p{}; p.magic=MAGIC; p.type=MSG_STATE; p.player=1; p.seq=next_state_seq_.fetch_add(1); p.value=s1; send_raw(&p,sizeof(p));
            }
            if(s2 || sent_inputs_.load()) {
                Packet p{}; p.magic=MAGIC; p.type=MSG_STATE; p.player=2; p.seq=next_state_seq_.fetch_add(1); p.value=s2; send_raw(&p,sizeof(p));
            }
            last_state=now;
        }
        if(now-last_heartbeat>=HEARTBEAT_EVERY) {
            Packet p{}; p.magic=MAGIC; p.type=MSG_HEARTBEAT; p.seq=next_state_seq_.fetch_add(1); send_raw(&p,sizeof(p));
            last_heartbeat=now;
        }
        bool timeout=false, warn=false;
        {
            std::lock_guard<std::mutex> g(state_mutex_);
            timeout = connected_ && now-last_peer_seen_>PEER_WARNING_AFTER;
            if(timeout && !warned_timeout_) { warned_timeout_=true; warn=true; }
        }
        if(timeout) peer_alive_=false;
        if(warn) {
            std::cerr << "\n[NET WARNING] No packets from peer for 2.5s. Waiting for recovery; input state snapshots will repair held/released keys when packets return.\n";
        }
        std::this_thread::sleep_for(std::chrono::milliseconds(10));
    }
}

NetplayStats NetplayPeer::stats() const {
    NetplayStats s{};
    s.sent_inputs=sent_inputs_.load(); s.received_inputs=received_inputs_.load();
    s.retransmits=retransmits_.load(); s.state_repairs=state_repairs_.load();
    s.duplicate_inputs=duplicate_inputs_.load(); s.expired_packets=expired_packets_.load();
    return s;
}

void NetplayPeer::stop(){
    if(!running_.exchange(false)) return;
    connected_=false; peer_alive_=false;
    {
        std::lock_guard<std::mutex> g(send_mutex_);
        if(sock_){ closesocket(S(sock_)); sock_=nullptr; }
    }
    if(recv_thread_.joinable()) recv_thread_.join();
    if(maintenance_thread_.joinable()) maintenance_thread_.join();
}
#else
NetplayPeer::~NetplayPeer(){} bool NetplayPeer::host(uint16_t,ReceiveFn){return false;} bool NetplayPeer::join(const std::string&,uint16_t,ReceiveFn){return false;} bool NetplayPeer::send_input(uint16_t,bool,uint8_t){return false;} bool NetplayPeer::request_sync_enter(){return false;} bool NetplayPeer::request_sync_start(){return false;} void NetplayPeer::stop(){} NetplayStats NetplayPeer::stats() const{return {};}
bool NetplayPeer::start_threads(ReceiveFn){return false;} bool NetplayPeer::send_raw(const void*,int){return false;} void NetplayPeer::receiver_loop(ReceiveFn){} void NetplayPeer::maintenance_loop(){} void NetplayPeer::handle_state(uint8_t,uint32_t,uint32_t,ReceiveFn){}
#endif
