#include "remote_input.h"
#ifdef _WIN32
#include <winsock2.h>
#include <ws2tcpip.h>
#include <chrono>
#pragma comment(lib,"ws2_32.lib")
struct Packet { uint32_t magic; uint32_t seq; uint32_t mask; };
static constexpr uint32_t MAGIC=0x324D414A; // JAM2
static bool wsa(){static bool ok=[](){WSADATA d{};return WSAStartup(MAKEWORD(2,2),&d)==0;}();return ok;}
bool RemoteInputHost::start(uint16_t port,std::function<void(uint32_t)> cb){
    if(!wsa())return false; run_=true; th_=std::thread([=]{SOCKET s=socket(AF_INET,SOCK_DGRAM,IPPROTO_UDP);if(s==INVALID_SOCKET)return; sockaddr_in a{};a.sin_family=AF_INET;a.sin_addr.s_addr=INADDR_ANY;a.sin_port=htons(port);if(bind(s,(sockaddr*)&a,sizeof(a))!=0){closesocket(s);return;} DWORD to=200;setsockopt(s,SOL_SOCKET,SO_RCVTIMEO,(char*)&to,sizeof(to));uint32_t last=0;while(run_){Packet p{};sockaddr_in from{};int fl=sizeof(from);int n=recvfrom(s,(char*)&p,sizeof(p),0,(sockaddr*)&from,&fl);if(n==(int)sizeof(p)&&p.magic==MAGIC){if(p.seq!=last){last=p.seq;cb(p.mask);}}}closesocket(s);}); return true;
}
void RemoteInputHost::stop(){run_=false;if(th_.joinable())th_.join();}
bool RemoteInputJoin::start(const std::string& host,uint16_t port){host_=host;port_=port;if(!wsa())return false;run_=true;th_=std::thread([this]{SOCKET s=socket(AF_INET,SOCK_DGRAM,IPPROTO_UDP);if(s==INVALID_SOCKET)return;sockaddr_in a{};a.sin_family=AF_INET;a.sin_port=htons(port_);if(inet_pton(AF_INET,host_.c_str(),&a.sin_addr)!=1){closesocket(s);return;}uint32_t seq=1;while(run_){Packet p{MAGIC,seq++,mask_.load()};sendto(s,(char*)&p,sizeof(p),0,(sockaddr*)&a,sizeof(a));std::this_thread::sleep_for(std::chrono::milliseconds(20));}closesocket(s);});return true;}
void RemoteInputJoin::set_mask(uint32_t m){mask_=m;}
void RemoteInputJoin::stop(){run_=false;if(th_.joinable())th_.join();}
#else
bool RemoteInputHost::start(uint16_t,std::function<void(uint32_t)>){return false;} void RemoteInputHost::stop(){} bool RemoteInputJoin::start(const std::string&,uint16_t){return false;} void RemoteInputJoin::set_mask(uint32_t){} void RemoteInputJoin::stop(){}
#endif
uint32_t vk_to_input_bit(uint16_t vk){switch(vk){case 0x26:return B_UP;case 0x28:return B_DOWN;case 0x25:return B_LEFT;case 0x27:return B_RIGHT;case 0xA1:return B_B1;case 0xBD:case 0xBF:return B_B2;case 0xBE:return B_B3;case 0x0D:return B_ENTER;case 0x11:return B_CTRL;case 0xA2:return B_CTRL;case 0xA3:return B_CTRL;case 0x78:return B_F9;default:return 0;}}
