#include "remote_mouse.h"
#ifdef _WIN32
#include <winsock2.h>
#include <ws2tcpip.h>
#include <windows.h>
#include <chrono>
#include <array>
#include <iostream>
#pragma comment(lib,"ws2_32.lib")

#pragma pack(push,1)
struct Packet{
    uint32_t magic;
    uint32_t seq;
    uint32_t player;
    int32_t total_dx;
    int32_t total_dy;
    uint32_t buttons;
    uint32_t commands;
};
#pragma pack(pop)

static constexpr uint32_t MAGIC=0x334A5344u; // "DSJ3" little-endian
static bool wsa(){static bool ok=[](){WSADATA d{};return WSAStartup(MAKEWORD(2,2),&d)==0;}();return ok;}

bool RemoteMouseHost::start(uint16_t port,std::function<void(const RemoteMouseEvent&)> cb){
    if(!wsa())return false;connected_mask_=0;run_=true;
    th_=std::thread([=]{
        SOCKET s=socket(AF_INET,SOCK_DGRAM,IPPROTO_UDP);if(s==INVALID_SOCKET)return;
        sockaddr_in a{};a.sin_family=AF_INET;a.sin_addr.s_addr=INADDR_ANY;a.sin_port=htons(port);
        if(bind(s,(sockaddr*)&a,sizeof(a))!=0){closesocket(s);return;}
        DWORD to=200;setsockopt(s,SOL_SOCKET,SO_RCVTIMEO,(char*)&to,sizeof(to));
        std::array<bool,9> have{};
        std::array<uint32_t,9> last_seq{};
        std::array<int32_t,9> last_x{},last_y{};
        std::array<bool,9> announced{};
        while(run_){
            Packet p{};sockaddr_in from{};int fl=sizeof(from);
            int n=recvfrom(s,(char*)&p,sizeof(p),0,(sockaddr*)&from,&fl);
            if(n!=(int)sizeof(p)||p.magic!=MAGIC)continue;
            const int player=(int)p.player;
            if(player<2||player>8)continue;
            connected_mask_.fetch_or(1u<<player,std::memory_order_relaxed);
            if(have[player] && p.seq<=last_seq[player] && last_seq[player]-p.seq<0x7fffffffu)continue;
            RemoteMouseEvent e{};e.player=player;e.buttons=p.buttons;e.commands=p.commands;
            if(have[player]){e.dx=(int)(p.total_dx-last_x[player]);e.dy=(int)(p.total_dy-last_y[player]);}
            have[player]=true;last_seq[player]=p.seq;last_x[player]=p.total_dx;last_y[player]=p.total_dy;
            if(!announced[player]){
                char ip[64]{};inet_ntop(AF_INET,&from.sin_addr,ip,sizeof(ip));
                std::cout<<"[JOIN] Player "<<player<<" input connected from "<<ip<<".\n";
                announced[player]=true;
            }
            cb(e);
        }
        closesocket(s);
    });return true;
}
void RemoteMouseHost::stop(){run_=false;if(th_.joinable())th_.join();}
bool RemoteMouseHost::player_connected(int player) const{
    if(player<2||player>8)return false;
    return (connected_mask_.load(std::memory_order_relaxed)&(1u<<player))!=0;
}

struct RawMouseSinkState{
    std::atomic<int32_t>* total_dx=nullptr;
    std::atomic<int32_t>* total_dy=nullptr;
    std::atomic<uint32_t>* buttons=nullptr;
    std::atomic<uint64_t>* last_raw_tick=nullptr;
};

static LRESULT CALLBACK raw_mouse_wndproc(HWND h,UINT msg,WPARAM wp,LPARAM lp){
    auto* st=reinterpret_cast<RawMouseSinkState*>(GetWindowLongPtrW(h,GWLP_USERDATA));
    if(msg==WM_NCCREATE){
        auto* cs=reinterpret_cast<CREATESTRUCTW*>(lp);
        st=reinterpret_cast<RawMouseSinkState*>(cs->lpCreateParams);
        SetWindowLongPtrW(h,GWLP_USERDATA,reinterpret_cast<LONG_PTR>(st));
    }
    if(msg==WM_INPUT && st){
        RAWINPUT raw{};
        UINT size=sizeof(raw);
        const UINT got=GetRawInputData(reinterpret_cast<HRAWINPUT>(lp),RID_INPUT,&raw,&size,sizeof(RAWINPUTHEADER));
        if(got!=(UINT)-1 && raw.header.dwType==RIM_TYPEMOUSE){
            const RAWMOUSE& m=raw.data.mouse;
            // DSJ needs relative mouse movement. Raw Input remains relative even
            // when the JOIN viewer hides the normal Windows cursor or it reaches
            // a screen edge, unlike the old GetCursorPos/SetCursorPos loop.
            if((m.usFlags&MOUSE_MOVE_ABSOLUTE)==0){
                if(m.lLastX)st->total_dx->fetch_add((int32_t)m.lLastX,std::memory_order_relaxed);
                if(m.lLastY)st->total_dy->fetch_add((int32_t)m.lLastY,std::memory_order_relaxed);
                if((m.lLastX||m.lLastY) && st->last_raw_tick)
                    st->last_raw_tick->store((uint64_t)GetTickCount64(),std::memory_order_relaxed);
            }
            uint32_t b=st->buttons->load(std::memory_order_relaxed);
            const USHORT f=m.usButtonFlags;
            if(f&RI_MOUSE_LEFT_BUTTON_DOWN)b|=1u;
            if(f&RI_MOUSE_LEFT_BUTTON_UP)b&=~1u;
            if(f&RI_MOUSE_RIGHT_BUTTON_DOWN)b|=2u;
            if(f&RI_MOUSE_RIGHT_BUTTON_UP)b&=~2u;
            if(f&RI_MOUSE_MIDDLE_BUTTON_DOWN)b|=4u;
            if(f&RI_MOUSE_MIDDLE_BUTTON_UP)b&=~4u;
            st->buttons->store(b,std::memory_order_relaxed);
        }
        return 0;
    }
    return DefWindowProcW(h,msg,wp,lp);
}

bool RemoteMouseJoin::start(const std::string& host,uint16_t port,int player){
    if(player<2||player>8)return false;
    host_=host;port_=port;player_=player;if(!wsa())return false;run_=true;

    // Capture physical mouse deltas with Windows Raw Input in a hidden sink
    // window. This is independent from cursor position and from the fullscreen
    // video viewer, so the JOIN machine always has a working relative mouse.
    capture_th_=std::thread([this]{
        const wchar_t* cls=L"DSJNetplayRawMouseSink10";
        HINSTANCE hi=GetModuleHandleW(nullptr);
        WNDCLASSW wc{};wc.lpfnWndProc=raw_mouse_wndproc;wc.hInstance=hi;wc.lpszClassName=cls;
        if(!RegisterClassW(&wc) && GetLastError()!=ERROR_CLASS_ALREADY_EXISTS){
            std::cout<<"[MOUSE P"<<player_<<"] Raw Input class registration failed, error="<<GetLastError()<<".\n";
            return;
        }
        RawMouseSinkState state{&total_dx_,&total_dy_,&buttons_,&last_raw_tick_};
        HWND hwnd=CreateWindowExW(WS_EX_TOOLWINDOW,cls,L"",WS_POPUP,0,0,1,1,nullptr,nullptr,hi,&state);
        if(!hwnd){
            std::cout<<"[MOUSE P"<<player_<<"] Raw Input sink window failed, error="<<GetLastError()<<".\n";
            return;
        }
        RAWINPUTDEVICE rid{};rid.usUsagePage=0x01;rid.usUsage=0x02;rid.dwFlags=RIDEV_INPUTSINK;rid.hwndTarget=hwnd;
        if(!RegisterRawInputDevices(&rid,1,sizeof(rid))){
            std::cout<<"[MOUSE P"<<player_<<"] RegisterRawInputDevices failed, error="<<GetLastError()<<".\n";
            DestroyWindow(hwnd);
            return;
        }
        std::cout<<"[MOUSE P"<<player_<<"] Hybrid input active - Raw Input primary; Windows cursor/touchpad fallback enabled.\n";
        std::cout<<"[MOUSE P"<<player_<<"] Precision touchpads are supported even if they do not continuously expose Raw Mouse packets.\n";
        bool close_latched=false;
        bool turn_latched=false;
        const int own_turn_vk=VK_F1+(player_-1);
        POINT last_cursor{};
        bool have_cursor=GetCursorPos(&last_cursor)!=FALSE;
        while(run_){
            MSG msg{};
            while(PeekMessageW(&msg,nullptr,0,0,PM_REMOVE)){
                if(msg.message==WM_QUIT){run_=false;break;}
                TranslateMessage(&msg);DispatchMessageW(&msg);
            }

            // Precision touchpads can synthesize normal Windows pointer motion
            // without producing a useful stream of RIM_TYPEMOUSE deltas. Raw
            // Input stays primary, but if it has been quiet for ~80 ms we use
            // global cursor motion as a fallback. This also works with laptop
            // touchpads while the viewer cursor is hidden.
            const uint64_t now=(uint64_t)GetTickCount64();
            const uint64_t last_raw=last_raw_tick_.load(std::memory_order_relaxed);
            const bool raw_recent=(last_raw!=0 && now-last_raw<80);
            POINT cur{};
            if(GetCursorPos(&cur)){
                if(!have_cursor){ last_cursor=cur; have_cursor=true; }
                else if(!raw_recent){
                    const LONG dx=cur.x-last_cursor.x;
                    const LONG dy=cur.y-last_cursor.y;
                    if(dx) total_dx_.fetch_add((int32_t)dx,std::memory_order_relaxed);
                    if(dy) total_dy_.fetch_add((int32_t)dy,std::memory_order_relaxed);
                    last_cursor=cur;

                    // Avoid losing relative motion when the hidden cursor hits
                    // a desktop edge. Re-center only while the fallback path is
                    // active; the baseline is updated immediately so the warp
                    // itself is never sent over the network.
                    const int vx=GetSystemMetrics(SM_XVIRTUALSCREEN);
                    const int vy=GetSystemMetrics(SM_YVIRTUALSCREEN);
                    const int vw=GetSystemMetrics(SM_CXVIRTUALSCREEN);
                    const int vh=GetSystemMetrics(SM_CYVIRTUALSCREEN);
                    if(vw>0&&vh>0 && (cur.x<=vx+8 || cur.x>=vx+vw-9 || cur.y<=vy+8 || cur.y>=vy+vh-9)){
                        POINT center{vx+vw/2,vy+vh/2};
                        SetCursorPos(center.x,center.y);
                        last_cursor=center;
                    }
                }else{
                    // Keep the fallback baseline synchronized while Raw Input
                    // is active so switching paths cannot cause a jump.
                    last_cursor=cur;
                }
            }

            // GetAsyncKeyState is a reliable fallback for touchpad taps/clicks
            // and also keeps physical mouse button state coherent.
            uint32_t b=0;
            if(GetAsyncKeyState(VK_LBUTTON)&0x8000)b|=1u;
            if(GetAsyncKeyState(VK_RBUTTON)&0x8000)b|=2u;
            if(GetAsyncKeyState(VK_MBUTTON)&0x8000)b|=4u;
            buttons_.store(b,std::memory_order_relaxed);

            // Each JOIN player may claim only their own turn: P2=F2, P3=F3, ... P8=F8.
            // The command is carried in the same authenticated-by-player-slot UDP stream;
            // HOST still retains F1..F8 override at all times.
            const bool take_turn=(GetAsyncKeyState(own_turn_vk)&0x8000)!=0;
            if(take_turn&&!turn_latched){
                std::cout<<"[TURN P"<<player_<<"] F"<<player_<<" pressed -> requesting own turn from HOST.\n";
            }
            if(take_turn)commands_.fetch_or(RM_TAKE_TURN,std::memory_order_relaxed);
            else commands_.fetch_and(~RM_TAKE_TURN,std::memory_order_relaxed);
            turn_latched=take_turn;

            const bool close=((GetAsyncKeyState(VK_CONTROL)&0x8000)!=0)&&((GetAsyncKeyState(VK_F9)&0x8000)!=0);
            if(close&&!close_latched)commands_.fetch_or(RM_CLOSE,std::memory_order_relaxed);
            if(!close)commands_.fetch_and(~RM_CLOSE,std::memory_order_relaxed);
            close_latched=close;
            std::this_thread::sleep_for(std::chrono::milliseconds(2));
        }
        RAWINPUTDEVICE remove{};remove.usUsagePage=0x01;remove.usUsage=0x02;remove.dwFlags=RIDEV_REMOVE;remove.hwndTarget=nullptr;
        RegisterRawInputDevices(&remove,1,sizeof(remove));
        DestroyWindow(hwnd);
    });

    send_th_=std::thread([this]{
        SOCKET s=socket(AF_INET,SOCK_DGRAM,IPPROTO_UDP);if(s==INVALID_SOCKET)return;
        sockaddr_in a{};a.sin_family=AF_INET;a.sin_port=htons(port_);
        if(inet_pton(AF_INET,host_.c_str(),&a.sin_addr)!=1){closesocket(s);return;}
        uint32_t seq=1;
        while(run_){
            Packet p{MAGIC,seq++,(uint32_t)player_,
                     total_dx_.load(std::memory_order_relaxed),total_dy_.load(std::memory_order_relaxed),
                     buttons_.load(std::memory_order_relaxed),commands_.load(std::memory_order_relaxed)};
            sendto(s,(char*)&p,sizeof(p),0,(sockaddr*)&a,sizeof(a));
            std::this_thread::sleep_for(std::chrono::milliseconds(8));
        }
        closesocket(s);
    });
    return true;
}
void RemoteMouseJoin::stop(){run_=false;if(capture_th_.joinable())capture_th_.join();if(send_th_.joinable())send_th_.join();}
#else
bool RemoteMouseHost::start(uint16_t,std::function<void(const RemoteMouseEvent&)>){return false;}void RemoteMouseHost::stop(){}
bool RemoteMouseHost::player_connected(int) const{return false;}
bool RemoteMouseJoin::start(const std::string&,uint16_t,int){return false;}void RemoteMouseJoin::stop(){}
#endif
