#include "remote_input.h"
#ifdef _WIN32
#include <winsock2.h>
#include <ws2tcpip.h>
#include <chrono>
#include <array>
#include <windows.h>
#pragma comment(lib,"ws2_32.lib")

// Keep the old 12-byte packet accepted as Player 2 for backward compatibility.
struct PacketV1{uint32_t magic;uint32_t seq;uint32_t mask;};
struct PacketV2{uint32_t magic;uint32_t seq;uint32_t mask;uint32_t player;};
static constexpr uint32_t MAGIC=0x31524F53u; // SOR1
static bool wsa(){static bool ok=[](){WSADATA d{};return WSAStartup(MAKEWORD(2,2),&d)==0;}();return ok;}

bool RemoteInputHost::start(uint16_t port,std::function<void(uint32_t,uint32_t)> cb){
 if(!wsa())return false;run_=true;
 th_=std::thread([=]{
  SOCKET s=socket(AF_INET,SOCK_DGRAM,IPPROTO_UDP);if(s==INVALID_SOCKET)return;
  sockaddr_in a{};a.sin_family=AF_INET;a.sin_addr.s_addr=INADDR_ANY;a.sin_port=htons(port);
  if(bind(s,(sockaddr*)&a,sizeof(a))!=0){closesocket(s);return;}
  DWORD to=100;setsockopt(s,SOL_SOCKET,SO_RCVTIMEO,(char*)&to,sizeof(to));
  std::array<uint32_t,4> last_seq{};
  std::array<uint32_t,4> last_mask{};
  std::array<std::chrono::steady_clock::time_point,4> last_seen{};
  const auto stale_after=std::chrono::milliseconds(350);
  while(run_){
   unsigned char buf[64]{};sockaddr_in from{};int fl=sizeof(from);
   int n=recvfrom(s,(char*)buf,sizeof(buf),0,(sockaddr*)&from,&fl);
   const auto now=std::chrono::steady_clock::now();
   if(n==(int)sizeof(PacketV1) || n==(int)sizeof(PacketV2)){
    auto* p1=(PacketV1*)buf;
    if(p1->magic==MAGIC){
     uint32_t player=2;
     if(n==(int)sizeof(PacketV2)) player=((PacketV2*)buf)->player;
     if(player==2 || player==3){
      if(p1->seq!=last_seq[player]){
       last_seq[player]=p1->seq;
       last_seen[player]=now;
       last_mask[player]=p1->mask;
       cb(player,p1->mask);
      }
     }
    }
   }
   // A dropped/crashed JOIN must never leave steering or nitro held forever.
   for(uint32_t player=2;player<=3;++player){
    if(last_mask[player]!=0 && last_seen[player].time_since_epoch().count()!=0 && now-last_seen[player]>stale_after){
     last_mask[player]=0;
     cb(player,0);
    }
   }
  }
  closesocket(s);
 });
 return true;
}
void RemoteInputHost::stop(){run_=false;if(th_.joinable())th_.join();}

bool RemoteInputJoin::start(const std::string& host,uint16_t port,uint32_t player){
 host_=host;port_=port;player_=player;if(player_!=2&&player_!=3)return false;if(!wsa())return false;run_=true;
 th_=std::thread([this]{
  SOCKET s=socket(AF_INET,SOCK_DGRAM,IPPROTO_UDP);if(s==INVALID_SOCKET)return;
  sockaddr_in a{};a.sin_family=AF_INET;a.sin_port=htons(port_);
  if(inet_pton(AF_INET,host_.c_str(),&a.sin_addr)!=1){closesocket(s);return;}
  uint32_t seq=1;
  while(run_){
   PacketV2 p{MAGIC,seq++,mask_.load(),player_};
   sendto(s,(char*)&p,sizeof(p),0,(sockaddr*)&a,sizeof(a));
   std::this_thread::sleep_for(std::chrono::milliseconds(12));
  }
  // Best effort release-all packet on normal shutdown.
  PacketV2 p{MAGIC,seq++,0,player_};sendto(s,(char*)&p,sizeof(p),0,(sockaddr*)&a,sizeof(a));
  closesocket(s);
 });
 return true;
}
void RemoteInputJoin::set_mask(uint32_t m){mask_=m;}
void RemoteInputJoin::stop(){run_=false;if(th_.joinable())th_.join();}
#else
bool RemoteInputHost::start(uint16_t,std::function<void(uint32_t,uint32_t)>){return false;}void RemoteInputHost::stop(){}
bool RemoteInputJoin::start(const std::string&,uint16_t,uint32_t){return false;}void RemoteInputJoin::set_mask(uint32_t){}void RemoteInputJoin::stop(){}
#endif

uint32_t input_event_to_bit(uint16_t vk,uint16_t scan){
 switch(vk){
  case 0x26:return B_UP;case 0x28:return B_DOWN;case 0x25:return B_LEFT;case 0x27:return B_RIGHT;
  case 0x0D:return B_ENTER;case 0x11:case 0xA2:case 0xA3:return B_CTRL;case 0x78:return B_F9;
#ifdef _WIN32
  case VK_RSHIFT:return B_NITRO;
#endif
  default:break;
 }
 if(scan==0x36)return B_NITRO;
 return 0;
}
