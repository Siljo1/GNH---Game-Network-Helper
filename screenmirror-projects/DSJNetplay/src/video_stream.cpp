#include "video_stream.h"
#ifdef _WIN32
#include <winsock2.h>
#include <ws2tcpip.h>
#include <windows.h>
#include "video_support.h"
#include "video_codec.h"
#include "video_socket.h"
#include <sstream>
#include <thread>
#include <atomic>
#include <vector>
#include <mutex>
#include <condition_variable>
#include <chrono>
#include <iostream>
#include <cstdint>
#include <cstring>
#include <algorithm>
#include <memory>

static bool wsa2(){
    static bool ok=[](){ WSADATA d{}; return WSAStartup(MAKEWORD(2,2),&d)==0; }();
    return ok;
}

static BOOL CALLBACK enum_cb(HWND h, LPARAM p){
    auto* out=(HWND*)p;
    wchar_t t[512]{};
    GetWindowTextW(h,t,512);
    if(IsWindowVisible(h) && std::wstring(t).find(L"DOSBox")!=std::wstring::npos){
        *out=h;
        return FALSE;
    }
    return TRUE;
}
static HWND find_dosbox(){ HWND h=nullptr; EnumWindows(enum_cb,(LPARAM)&h); return h; }

static constexpr uint32_t FRAME_MAGIC = 0x44534A35u; // "DSJ5": 1.5/1.6 lossless video protocol
static constexpr uint32_t SHUTDOWN_MAGIC = 0x46435344u; // "FCSD" graceful host shutdown
static constexpr int FRAME_W = dsj_video::width;
static constexpr int FRAME_H = dsj_video::height;
static constexpr int FRAME_BPP = 4;
static constexpr uint32_t FRAME_BYTES = FRAME_W*FRAME_H*FRAME_BPP;

#pragma pack(push,1)
struct FrameHeader{
    uint32_t magic;
    uint32_t frame_id;
    uint16_t width;
    uint16_t height;
    uint32_t payload_size;
    uint8_t encoding;
    uint8_t reserved[3];
};
#pragma pack(pop)
static_assert(sizeof(FrameHeader)==20,"DSJ video header size changed");

// DSJ 0.9 avoids exclusive fullscreen and captures the real borderless DOSBox
// window through the normal DWM-composited desktop. This keeps the smooth native
// mouse path and avoids the black frames produced by GDI against exclusive fullscreen.
// GDI downsizes directly into one persistent 640x480 DIB.
class GdiDownscaleCapture {
public:
    ~GdiDownscaleCapture(){ reset(); }

    bool capture(std::vector<unsigned char>& out){
        if(!IsWindow(hwnd_))hwnd_=find_dosbox();
        HWND h=hwnd_;
        if(!h || !IsWindow(h) || IsIconic(h)) return false;

        RECT cr{};
        if(!GetClientRect(h,&cr)) return false;
        POINT p0{cr.left,cr.top},p1{cr.right,cr.bottom};
        if(!ClientToScreen(h,&p0) || !ClientToScreen(h,&p1)) return false;
        int sw=(int)(p1.x-p0.x),sh=(int)(p1.y-p0.y);
        if(sw<=0||sh<=0) return false;

        HDC sdc=GetDC(nullptr);
        if(!sdc) return false;
        if(!ensure(sdc)){
            ReleaseDC(nullptr,sdc);
            return false;
        }

        SetStretchBltMode(memdc_,COLORONCOLOR);
        const BOOL ok=StretchBlt(memdc_,0,0,FRAME_W,FRAME_H,
                                 sdc,p0.x,p0.y,sw,sh,SRCCOPY|CAPTUREBLT);
        const bool complete=ok && GdiFlush();
        ReleaseDC(nullptr,sdc);
        if(!complete || !bits_) return false;

        out.resize(FRAME_BYTES);
        std::memcpy(out.data(),bits_,FRAME_BYTES);
        return true;
    }

private:
    bool ensure(HDC sdc){
        if(memdc_&&dib_&&bits_) return true;
        memdc_=CreateCompatibleDC(sdc);
        if(!memdc_) return false;
        BITMAPINFO bi{};
        bi.bmiHeader.biSize=sizeof(BITMAPINFOHEADER);
        bi.bmiHeader.biWidth=FRAME_W;
        bi.bmiHeader.biHeight=-FRAME_H;
        bi.bmiHeader.biPlanes=1;
        bi.bmiHeader.biBitCount=32;
        bi.bmiHeader.biCompression=BI_RGB;
        dib_=CreateDIBSection(memdc_,&bi,DIB_RGB_COLORS,&bits_,nullptr,0);
        if(!dib_||!bits_){ reset(); return false; }
        old_=SelectObject(memdc_,dib_);
        if(!old_ || old_==HGDI_ERROR){old_=nullptr;reset();return false;}
        return true;
    }
    void reset(){
        if(memdc_&&old_){SelectObject(memdc_,old_);old_=nullptr;}
        if(dib_){DeleteObject(dib_);dib_=nullptr;}
        if(memdc_){DeleteDC(memdc_);memdc_=nullptr;}
        bits_=nullptr;
    }
    HWND hwnd_=nullptr;
    HDC memdc_=nullptr;
    HBITMAP dib_=nullptr;
    HGDIOBJ old_=nullptr;
    void* bits_=nullptr;
};

struct VideoHost::Impl {
    struct Client {
        std::atomic<SOCKET> socket{INVALID_SOCKET};std::thread thread;
        std::mutex send_mutex;std::atomic<bool> done{false};int id=0;
    };
    std::atomic<bool> run{true},stopping{false};
    std::atomic<SOCKET> listener{INVALID_SOCKET};
    NetplayVideoPort port_owner;
    std::thread accept_thread,capture_thread;
    std::mutex clients_mutex,frame_mutex;
    std::condition_variable frame_cv;
    std::vector<std::shared_ptr<Client>> clients;
    std::atomic<int> viewer_count{0};int next_client=1;
    dsj_video::Frame latest;uint32_t latest_id=0;
};

bool VideoHost::start(uint16_t port){
    if(!wsa2())return false;
    if(p_)return false;
    p_=new Impl;
    std::string error;
    if(!p_->port_owner.acquire(port,error)){std::cout<<"Video: "<<error<<".\n";stop();return false;}
    SOCKET listener=socket(AF_INET,SOCK_STREAM,IPPROTO_TCP);p_->listener=listener;
    if(listener==INVALID_SOCKET){stop();return false;}
    sockaddr_in address{};address.sin_family=AF_INET;address.sin_addr.s_addr=INADDR_ANY;address.sin_port=htons(port);
    int yes=1;setsockopt(listener,SOL_SOCKET,SO_REUSEADDR,(char*)&yes,sizeof(yes));
    if(bind(listener,(sockaddr*)&address,sizeof(address)) || listen(listener,8)){stop();return false;}
    p_->capture_thread=std::thread([this]{
        SetThreadPriority(GetCurrentThread(),THREAD_PRIORITY_BELOW_NORMAL);
        GdiDownscaleCapture capture;NetplayFrameTimer timer;
        uint32_t id=0,count=0,misses=0;uint64_t total_us=0,max_us=0,max_gap=0;
        auto report_at=netplay_tcp::Clock::now(),previous=netplay_tcp::Clock::time_point{};
        while(p_->run && !p_->stopping){
            const int viewers=p_->viewer_count.load();
            if(!viewers){
                {std::lock_guard<std::mutex> lock(p_->frame_mutex);p_->latest.reset();}
                count=misses=0;total_us=max_us=max_gap=0;previous={};report_at=netplay_tcp::Clock::now();
                std::this_thread::sleep_for(std::chrono::milliseconds(100));continue;
            }
            const auto period=std::chrono::milliseconds(viewers<=1?40:viewers<=3?50:viewers<=5?67:80);
            const auto started=netplay_tcp::Clock::now();dsj_video::Bytes raw;
            if(capture.capture(raw)){
                auto frame=std::make_shared<const dsj_video::Bytes>(std::move(raw));
                {std::lock_guard<std::mutex> lock(p_->frame_mutex);p_->latest=std::move(frame);p_->latest_id=++id;}
                p_->frame_cv.notify_all();
                const auto now=netplay_tcp::Clock::now();const auto cost=static_cast<uint64_t>(std::chrono::duration_cast<std::chrono::microseconds>(now-started).count());
                total_us+=cost;max_us=std::max(max_us,cost);++count;
                if(previous!=netplay_tcp::Clock::time_point{})max_gap=std::max(max_gap,static_cast<uint64_t>(std::chrono::duration_cast<std::chrono::microseconds>(now-previous).count()));
                previous=now;
            }else ++misses;
            const auto now=netplay_tcp::Clock::now();
            if(now-report_at>=std::chrono::seconds(2)){
                std::ostringstream text;text<<"DSJ capture 640x480: frame="<<id<<" viewers="<<viewers<<" fps="<<count/std::chrono::duration<double>(now-report_at).count()
                    <<" avg_capture_ms="<<(count?total_us/1000.0/count:0.0)<<" max_capture_ms="<<max_us/1000.0<<" max_gap_ms="<<max_gap/1000.0<<" misses="<<misses<<"\n";
                std::cout<<text.str();count=misses=0;total_us=max_us=max_gap=0;report_at=now;
            }
            timer.wait_until(started+period);
        }
    });
    p_->accept_thread=std::thread([this,listener,port]{
        std::cout<<"Video: DSJ 1.6 lossless 640x480; listening TCP "<<port<<"; up to 7 viewers.\n";
        while(p_->run && !p_->stopping){
            {std::lock_guard<std::mutex> lock(p_->clients_mutex);
                for(auto i=p_->clients.begin();i!=p_->clients.end();){
                    if((*i)->done){if((*i)->thread.joinable())(*i)->thread.join();i=p_->clients.erase(i);}else ++i;
                }
            }
            SOCKET accepted=accept(listener,nullptr,nullptr);
            if(accepted==INVALID_SOCKET){if(p_->stopping || !p_->run)break;std::this_thread::sleep_for(std::chrono::milliseconds(100));continue;}
            if(p_->stopping || !p_->run || p_->viewer_count>=7 || !netplay_tcp::nonblocking(accepted)){closesocket(accepted);continue;}
            int yes=1,buffer=256*1024;
            setsockopt(accepted,IPPROTO_TCP,TCP_NODELAY,(char*)&yes,sizeof(yes));setsockopt(accepted,SOL_SOCKET,SO_SNDBUF,(char*)&buffer,sizeof(buffer));
            auto client=std::make_shared<Impl::Client>();client->socket=accepted;client->id=p_->next_client++;
            {std::lock_guard<std::mutex> lock(p_->clients_mutex);p_->clients.push_back(client);}
            ++p_->viewer_count;
            client->thread=std::thread([this,client]{
                SetThreadPriority(GetCurrentThread(),THREAD_PRIORITY_BELOW_NORMAL);
                dsj_video::XpressCodec codec;dsj_video::Encoder encoder;dsj_video::Frame previous;
                if(!codec.init_compressor())std::cout<<"Video: XPRESS-HUFF unavailable; raw 640x480 fallback uses much more bandwidth.\n";
                uint32_t sent_id=0,count=0,skipped=0,delta_count=0;
                uint64_t bytes=0,encode_us=0,send_us=0,max_send_us=0;
                auto report_at=netplay_tcp::Clock::now();
                while(p_->run){
                    dsj_video::Frame frame;uint32_t id=0;
                    {std::unique_lock<std::mutex> lock(p_->frame_mutex);
                        p_->frame_cv.wait_for(lock,std::chrono::milliseconds(200),[&]{return !p_->run || (!p_->stopping && p_->latest && p_->latest_id!=sent_id);});
                        if(!p_->run)break;
                        if(p_->stopping || !p_->latest || p_->latest_id==sent_id)continue;
                        frame=p_->latest;id=p_->latest_id;
                    }
                    const auto encode_at=netplay_tcp::Clock::now();const auto encoded=encoder.prepare(*frame,previous,codec);
                    encode_us+=std::chrono::duration_cast<std::chrono::microseconds>(netplay_tcp::Clock::now()-encode_at).count();
                    FrameHeader header{};header.magic=htonl(FRAME_MAGIC);header.frame_id=htonl(id);header.width=htons(FRAME_W);header.height=htons(FRAME_H);
                    header.payload_size=htonl(static_cast<uint32_t>(encoded.payload->size()));header.encoding=static_cast<uint8_t>(encoded.encoding);
                    int error=0;bool sent=false,stopping=false;const auto started=netplay_tcp::Clock::now();
                    {std::lock_guard<std::mutex> lock(client->send_mutex);const auto socket=client->socket.load();stopping=p_->stopping;
                        if(!stopping && socket!=INVALID_SOCKET){
                            const auto deadline=started+std::chrono::milliseconds(1500);const auto alive=[&]{return p_->run.load();};
                            sent=netplay_tcp::send_all(socket,(char*)&header,sizeof(header),deadline,alive,error)
                                && netplay_tcp::send_all(socket,(char*)encoded.payload->data(),encoded.payload->size(),deadline,alive,error);
                            // A partial frame is unusable. Close while still owning
                            // the send lock, before Stop can append a shutdown header.
                            if(!sent){client->socket=INVALID_SOCKET;shutdown(socket,SD_BOTH);closesocket(socket);}
                        }
                    }
                    if(stopping)continue;
                    if(!sent){std::cout<<"Video viewer #"<<client->id<<" send failed/timed out; WSA="<<error<<". Closing this connection.\n";break;}
                    const auto cost=static_cast<uint64_t>(std::chrono::duration_cast<std::chrono::microseconds>(netplay_tcp::Clock::now()-started).count());
                    send_us+=cost;max_send_us=std::max(max_send_us,cost);
                    if(sent_id && id>sent_id+1)skipped+=id-sent_id-1;
                    previous=frame;sent_id=id;++count;bytes+=encoded.payload->size();if(encoded.encoding==dsj_video::Encoding::Xor)++delta_count;
                    const auto now=netplay_tcp::Clock::now();
                    if(now-report_at>=std::chrono::seconds(2)){
                        std::ostringstream text;text<<"DSJ viewer #"<<client->id<<": fps="<<count/std::chrono::duration<double>(now-report_at).count()
                            <<" avg_payload_KiB="<<bytes/1024.0/count<<" payload_percent="<<100.0*bytes/(count*double(FRAME_BYTES))
                            <<" avg_encode_ms="<<encode_us/1000.0/count<<" avg_socket_send_ms="<<send_us/1000.0/count
                            <<" max_socket_send_ms="<<max_send_us/1000.0<<" skipped_capture_ids="<<skipped<<" delta_frames="<<delta_count<<"\n";
                        std::cout<<text.str();count=skipped=delta_count=0;bytes=encode_us=send_us=max_send_us=0;report_at=now;
                    }
                }
                {std::lock_guard<std::mutex> lock(client->send_mutex);const auto socket=client->socket.exchange(INVALID_SOCKET);if(socket!=INVALID_SOCKET){shutdown(socket,SD_BOTH);closesocket(socket);}}
                --p_->viewer_count;client->done=true;
            });
        }
    });
    return true;
}
void VideoHost::stop(){
    if(!p_)return;
    p_->stopping=true;
    const auto listener=p_->listener.exchange(INVALID_SOCKET);
    if(listener!=INVALID_SOCKET){shutdown(listener,SD_BOTH);closesocket(listener);}
    // Accept must finish before the client snapshot, including its thread setup.
    if(p_->accept_thread.joinable())p_->accept_thread.join();
    std::vector<std::shared_ptr<Impl::Client>> clients;
    {std::lock_guard<std::mutex> lock(p_->clients_mutex);clients=p_->clients;}
    for(auto& client:clients){
        std::lock_guard<std::mutex> lock(client->send_mutex);const auto socket=client->socket.load();
        if(socket==INVALID_SOCKET)continue;
        FrameHeader bye{};bye.magic=htonl(SHUTDOWN_MAGIC);int error=0;
        netplay_tcp::send_all(socket,(char*)&bye,sizeof(bye),netplay_tcp::Clock::now()+std::chrono::milliseconds(250),[]{return true;},error);
    }
    std::this_thread::sleep_for(std::chrono::milliseconds(60));
    p_->run=false;p_->frame_cv.notify_all();
    for(auto& client:clients){
        std::lock_guard<std::mutex> lock(client->send_mutex);const auto socket=client->socket.exchange(INVALID_SOCKET);
        if(socket!=INVALID_SOCKET){shutdown(socket,SD_BOTH);closesocket(socket);}
    }
    for(auto& client:clients)if(client->thread.joinable())client->thread.join();
    if(p_->capture_thread.joinable())p_->capture_thread.join();
    delete p_;p_=nullptr;
}

static std::mutex g_frame_m;
static dsj_video::Frame g_frame;
static uint32_t g_frame_id=0;
static NetplayViewerSurface g_viewer_surface;
static HWND g_hwnd=nullptr;
static std::atomic<bool> g_viewer_alive{true};

static LRESULT CALLBACK wnd_proc(HWND h,UINT m,WPARAM w,LPARAM l){
    switch(m){
    case WM_CREATE:return 0;
    case WM_ERASEBKGND:return 1;
    case WM_KEYDOWN:if(w==VK_ESCAPE){DestroyWindow(h);return 0;}break;
    case WM_PAINT:{
        PAINTSTRUCT ps{};
        HDC dc=BeginPaint(h,&ps);
        RECT rc{}; GetClientRect(h,&rc);
        const int cw=std::max<int>(1, static_cast<int>(rc.right-rc.left));
        const int ch=std::max<int>(1, static_cast<int>(rc.bottom-rc.top));

        // Double-buffer the complete viewer. This removes the visible black
        // erase/stretch cycle that caused flicker on the JOIN machine.
        HDC mem=g_viewer_surface.get(dc,cw,ch);
        HDC outdc=mem?mem:dc;
        RECT br{0,0,cw,ch};
        FillRect(outdc,&br,(HBRUSH)GetStockObject(BLACK_BRUSH));

        dsj_video::Frame frame;
        {std::lock_guard<std::mutex> lk(g_frame_m);frame=g_frame;}
        if(frame && frame->size()==FRAME_BYTES){
            BITMAPINFO bi{};
            bi.bmiHeader.biSize=sizeof(BITMAPINFOHEADER);
            bi.bmiHeader.biWidth=FRAME_W;
            bi.bmiHeader.biHeight=-FRAME_H;
            bi.bmiHeader.biPlanes=1;
            bi.bmiHeader.biBitCount=32;
            bi.bmiHeader.biCompression=BI_RGB;

            // Aspect-fit the complete 4:3 stream into the physical client area.
            // On the user's 1440x900 JOIN display this is 1200x900, centered
            // with 120-pixel black bars on the left and right. No crop/zoom.
            int dw=cw;
            int dh=(int)((int64_t)dw*FRAME_H/FRAME_W);
            if(dh>ch){
                dh=ch;
                dw=(int)((int64_t)dh*FRAME_W/FRAME_H);
            }
            const int dx=(cw-dw)/2;
            const int dy=(ch-dh)/2;
            SetStretchBltMode(outdc,COLORONCOLOR);
            StretchDIBits(outdc,dx,dy,dw,dh,0,0,FRAME_W,FRAME_H,frame->data(),&bi,DIB_RGB_COLORS,SRCCOPY);
        }else{
            const wchar_t* txt=L"Waiting for video frames / reconnecting...";
            SetBkMode(outdc,TRANSPARENT);SetTextColor(outdc,RGB(255,255,255));
            DrawTextW(outdc,txt,-1,&br,DT_CENTER|DT_VCENTER|DT_SINGLELINE);
        }

        if(mem) BitBlt(dc,0,0,cw,ch,mem,0,0,SRCCOPY);
        EndPaint(h,&ps);
        return 0;}
    case WM_DESTROY:g_viewer_surface.reset();g_viewer_alive=false;ShowCursor(TRUE);PostQuitMessage(0);return 0;
    }
    return DefWindowProcW(h,m,w,l);
}

int VideoJoin::run(const std::string& host,uint16_t port){
    if(!wsa2())return 1;
    // The process owns a console window before main(), so changing process DPI
    // awareness here can be rejected.  Set the *viewer thread* to PMv2 instead;
    // this prevents a 200% display from creating a 2x-wide/2x-high window where
    // only the top-left quarter is visible.
    HMODULE user32=GetModuleHandleW(L"user32.dll");
    if(user32){
        using SetThreadDpiCtxFn=HANDLE (WINAPI*)(HANDLE);
        auto fn=(SetThreadDpiCtxFn)GetProcAddress(user32,"SetThreadDpiAwarenessContext");
        if(fn) fn((HANDLE)-4); // DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2
    }
    HINSTANCE hi=GetModuleHandleW(nullptr);WNDCLASSW wc{};wc.lpfnWndProc=wnd_proc;wc.hInstance=hi;wc.lpszClassName=L"DSJNetplayViewer09";wc.hCursor=LoadCursor(nullptr,IDC_ARROW);wc.hbrBackground=nullptr;wc.style=CS_OWNDC;RegisterClassW(&wc);g_viewer_alive=true;{std::lock_guard<std::mutex> lk(g_frame_m);g_frame.reset();g_frame_id=0;}
    // JOIN is a viewer/controller appliance: use a borderless monitor-sized
    // window instead of the old fixed 960x760 desktop window. StretchDIBits
    // below already scales every received 640x480 frame to the whole client.
    POINT pt{0,0};
    HMONITOR mon=MonitorFromPoint(pt,MONITOR_DEFAULTTOPRIMARY);
    MONITORINFO mi{};mi.cbSize=sizeof(mi);
    if(!GetMonitorInfoW(mon,&mi)) return 1;
    int vx=mi.rcMonitor.left,vy=mi.rcMonitor.top;
    int vw=mi.rcMonitor.right-mi.rcMonitor.left,vh=mi.rcMonitor.bottom-mi.rcMonitor.top;
    g_hwnd=CreateWindowExW(WS_EX_APPWINDOW,wc.lpszClassName,L"Deluxe Ski Jump Netplay 1.6 - JOIN Viewer",WS_POPUP|WS_VISIBLE,vx,vy,vw,vh,nullptr,nullptr,hi,nullptr);
    if(!g_hwnd)return 1;
    SetWindowPos(g_hwnd,HWND_TOP,vx,vy,vw,vh,SWP_SHOWWINDOW);
    RECT actual{}; GetClientRect(g_hwnd,&actual);
    UINT dpi=96;
    if(user32){
        using GetDpiForWindowFn=UINT (WINAPI*)(HWND);
        auto gdpi=(GetDpiForWindowFn)GetProcAddress(user32,"GetDpiForWindow");
        if(gdpi) dpi=gdpi(g_hwnd);
    }
    std::cout<<"Viewer fullscreen client: "<<(actual.right-actual.left)<<"x"<<(actual.bottom-actual.top)
             <<" (monitor "<<vw<<"x"<<vh<<", DPI="<<dpi<<")\n"
             <<"Viewer render target: full-client aspect-fit 4:3, centered, no crop (double-buffered).\n";
    SetForegroundWindow(g_hwnd);
    SetFocus(g_hwnd);
    ShowCursor(FALSE);
    std::thread rx([&]{
        const auto alive=[]{return g_viewer_alive.load();};
        auto retry_log_at=netplay_tcp::Clock::now();
        while(alive()){
            SOCKET socket=::socket(AF_INET,SOCK_STREAM,IPPROTO_TCP);int error=0;
            if(socket==INVALID_SOCKET){std::this_thread::sleep_for(std::chrono::milliseconds(300));continue;}
            if(!netplay_tcp::connect_numeric(socket,host,port,netplay_tcp::Clock::now()+std::chrono::seconds(3),alive,error)){
                if(alive() && netplay_tcp::Clock::now()>=retry_log_at){
                    std::cout<<"Video viewer: cannot connect to "<<host<<":"<<port<<", WSA="<<error<<"; retrying.\n";
                    retry_log_at=netplay_tcp::Clock::now()+std::chrono::seconds(2);
                }
                closesocket(socket);if(alive())std::this_thread::sleep_for(std::chrono::milliseconds(300));continue;
            }
            int yes=1,buffer=256*1024;setsockopt(socket,IPPROTO_TCP,TCP_NODELAY,(char*)&yes,sizeof(yes));setsockopt(socket,SOL_SOCKET,SO_RCVBUF,(char*)&buffer,sizeof(buffer));
            std::cout<<"Video viewer: DSJ 1.6 lossless 640x480 connected to "<<host<<":"<<port<<".\n";
            dsj_video::XpressCodec codec;dsj_video::Decoder decoder;uint32_t count=0;uint64_t bytes=0;
            auto report_at=netplay_tcp::Clock::now();
            while(alive()){
                const auto deadline=netplay_tcp::Clock::now()+std::chrono::seconds(5);
                FrameHeader header{};
                if(!netplay_tcp::recv_all(socket,(char*)&header,sizeof(header),deadline,alive,error))break;
                const auto magic=ntohl(header.magic);
                if(magic==SHUTDOWN_MAGIC){std::cout<<"Video viewer: HOST shutdown.\n";g_viewer_alive=false;PostMessageW(g_hwnd,WM_CLOSE,0,0);break;}
                const auto encoding=static_cast<dsj_video::Encoding>(header.encoding);const auto length=ntohl(header.payload_size);
                if(magic!=FRAME_MAGIC || ntohs(header.width)!=FRAME_W || ntohs(header.height)!=FRAME_H || !dsj_video::valid_payload(encoding,length)
                    || header.reserved[0] || header.reserved[1] || header.reserved[2]){
                    std::cout<<"Video viewer: incompatible/invalid frame. Update HOST and JOIN to DSJ Netplay 1.6 (1.4 raw video is incompatible).\n";break;
                }
                dsj_video::Bytes payload(length);
                if(!netplay_tcp::recv_all(socket,(char*)payload.data(),payload.size(),deadline,alive,error))break;
                auto frame=decoder.decode(encoding,std::move(payload),codec);
                if(!frame){std::cout<<"Video viewer: lossless decode failed; reconnecting with a fresh base.\n";break;}
                {std::lock_guard<std::mutex> lock(g_frame_m);g_frame=std::move(frame);g_frame_id=ntohl(header.frame_id);}
                if(alive())InvalidateRect(g_hwnd,nullptr,FALSE);
                ++count;bytes+=length;const auto now=netplay_tcp::Clock::now();
                if(now-report_at>=std::chrono::seconds(2)){
                    std::ostringstream text;text<<"DSJ receive: fps="<<count/std::chrono::duration<double>(now-report_at).count()<<" payload_percent="<<100.0*bytes/(count*double(FRAME_BYTES))<<"\n";
                    std::cout<<text.str();count=0;bytes=0;report_at=now;
                }
            }
            shutdown(socket,SD_BOTH);closesocket(socket);
            if(alive()){
                std::cout<<"Video viewer: reconnecting; WSA="<<error<<".\n";
                {std::lock_guard<std::mutex> lock(g_frame_m);g_frame.reset();}
                InvalidateRect(g_hwnd,nullptr,FALSE);std::this_thread::sleep_for(std::chrono::milliseconds(300));
            }
        }
    });
    MSG msg{};while(GetMessageW(&msg,nullptr,0,0)>0){TranslateMessage(&msg);DispatchMessageW(&msg);}g_viewer_alive=false;if(rx.joinable())rx.join();return 0;
}

#else
bool VideoHost::start(uint16_t){return false;}
void VideoHost::stop(){}
int VideoJoin::run(const std::string&,uint16_t){return 1;}
#endif
