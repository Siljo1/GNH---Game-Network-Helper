#include "video_stream.h"
#ifdef _WIN32
#include <winsock2.h>
#include <ws2tcpip.h>
#include <windows.h>
#include "video_support.h"
#include <d3d11.h>
#include <dxgi1_2.h>
#include <wrl/client.h>
#include <compressapi.h>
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

using Microsoft::WRL::ComPtr;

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

static constexpr uint32_t FRAME_MAGIC = 0x32524F53u; // "SOR2" - compatible Super Off Road video protocol
static constexpr uint32_t SHUTDOWN_MAGIC = 0x46435344u; // "FCSD" graceful host shutdown
static constexpr int FRAME_W = 640;
static constexpr int FRAME_H = 480;
static constexpr int FRAME_BPP = 4;
static constexpr uint32_t FRAME_BYTES = FRAME_W*FRAME_H*FRAME_BPP;

#pragma pack(push,1)
struct FrameHeader{
    uint32_t magic;
    uint32_t frame_id;
    uint16_t width;
    uint16_t height;
    uint32_t payload_size;
    uint8_t encoding; // 0=raw BGRA, 1=XPRESS-HUFF full BGRA, 2=XPRESS-HUFF XOR delta vs previous sent frame
    uint8_t reserved[3];
};
#pragma pack(pop)

class XpressCodec {
public:
    XpressCodec() = default;
    ~XpressCodec(){ close(); }
    XpressCodec(const XpressCodec&)=delete;
    XpressCodec& operator=(const XpressCodec&)=delete;

    bool init_compressor(){
        if(compressor_) return true;
        return CreateCompressor(COMPRESS_ALGORITHM_XPRESS_HUFF,nullptr,&compressor_)==TRUE;
    }
    bool init_decompressor(){
        if(decompressor_) return true;
        return CreateDecompressor(COMPRESS_ALGORITHM_XPRESS_HUFF,nullptr,&decompressor_)==TRUE;
    }
    bool compress_frame(const std::vector<unsigned char>& raw,std::vector<unsigned char>& packed){
        if(!init_compressor() || raw.empty()) return false;
        // XPRESS-HUFF is fast and lossless. Start with the raw size; retro DOS
        // frames normally compress far below this. If Windows asks for more,
        // grow once and retry.
        packed.resize(raw.size());
        SIZE_T written=0;
        if(Compress(compressor_,(PVOID)raw.data(),raw.size(),packed.data(),packed.size(),&written)){
            packed.resize(written);
            return true;
        }
        if(GetLastError()!=ERROR_INSUFFICIENT_BUFFER || written==0) return false;
        packed.resize(written);
        if(!Compress(compressor_,(PVOID)raw.data(),raw.size(),packed.data(),packed.size(),&written)) return false;
        packed.resize(written);
        return true;
    }
    bool decompress_frame(const std::vector<unsigned char>& packed,std::vector<unsigned char>& raw){
        if(!init_decompressor() || packed.empty()) return false;
        raw.resize(FRAME_BYTES);
        SIZE_T written=0;
        if(!Decompress(decompressor_,(PVOID)packed.data(),packed.size(),raw.data(),raw.size(),&written)) return false;
        if(written!=FRAME_BYTES) return false;
        return true;
    }
private:
    void close(){
        if(compressor_){CloseCompressor(compressor_);compressor_=nullptr;}
        if(decompressor_){CloseDecompressor(decompressor_);decompressor_=nullptr;}
    }
    COMPRESSOR_HANDLE compressor_=nullptr;
    DECOMPRESSOR_HANDLE decompressor_=nullptr;
};

class DxgiDesktopCapture {
public:
    enum class CaptureResult { Frame, NoNewFrame, Error };

    CaptureResult capture(std::vector<unsigned char>& out){
        HWND hwnd=find_dosbox();
        HMONITOR wanted=hwnd ? MonitorFromWindow(hwnd,MONITOR_DEFAULTTONEAREST)
                              : MonitorFromPoint(POINT{0,0},MONITOR_DEFAULTTOPRIMARY);
        if(!dup_ || wanted!=monitor_){
            reset();
            if(!init(wanted)) return CaptureResult::Error;
        }

        DXGI_OUTDUPL_FRAME_INFO fi{};
        ComPtr<IDXGIResource> desktop_resource;
        HRESULT hr=dup_->AcquireNextFrame(17,&fi,&desktop_resource);
        // A timeout only means the desktop did not present a new frame.
        // It is NOT a capture failure. Falling back to GDI here caused the
        // stream to alternate between two capture paths, which could show up
        // as a brief flash/flicker, especially in mostly-static FIFA menus.
        if(hr==DXGI_ERROR_WAIT_TIMEOUT) return CaptureResult::NoNewFrame;
        if(hr==DXGI_ERROR_ACCESS_LOST || hr==DXGI_ERROR_INVALID_CALL){ reset(); return CaptureResult::Error; }
        if(FAILED(hr)){ last_hr_=hr; return CaptureResult::Error; }

        bool ok=false;
        do {
            ComPtr<ID3D11Texture2D> frame;
            hr=desktop_resource.As(&frame);
            if(FAILED(hr)) break;

            D3D11_TEXTURE2D_DESC desc{};
            frame->GetDesc(&desc);
            if(!staging_ || desc.Width!=staging_w_ || desc.Height!=staging_h_ || desc.Format!=staging_fmt_){
                D3D11_TEXTURE2D_DESC sd=desc;
                sd.BindFlags=0;
                sd.MiscFlags=0;
                sd.Usage=D3D11_USAGE_STAGING;
                sd.CPUAccessFlags=D3D11_CPU_ACCESS_READ;
                sd.ArraySize=1;
                sd.MipLevels=1;
                staging_.Reset();
                hr=device_->CreateTexture2D(&sd,nullptr,&staging_);
                if(FAILED(hr)) break;
                staging_w_=desc.Width;
                staging_h_=desc.Height;
                staging_fmt_=desc.Format;
            }

            context_->CopyResource(staging_.Get(),frame.Get());
            D3D11_MAPPED_SUBRESOURCE map{};
            hr=context_->Map(staging_.Get(),0,D3D11_MAP_READ,0,&map);
            if(FAILED(hr)) break;

            RECT src{0,0,(LONG)desc.Width,(LONG)desc.Height};
            if(hwnd && IsWindow(hwnd) && !IsIconic(hwnd)){
                MONITORINFO mi{}; mi.cbSize=sizeof(mi);
                GetMonitorInfoW(monitor_,&mi);
                RECT wr{}; GetWindowRect(hwnd,&wr);
                const LONG mw=mi.rcMonitor.right-mi.rcMonitor.left;
                const LONG mh=mi.rcMonitor.bottom-mi.rcMonitor.top;
                const LONG ww=wr.right-wr.left;
                const LONG wh=wr.bottom-wr.top;
                const bool fullscreenish=(ww>=mw-8 && wh>=mh-8 &&
                    wr.left<=mi.rcMonitor.left+8 && wr.top<=mi.rcMonitor.top+8);

                if(!fullscreenish){
                    RECT cr{}; GetClientRect(hwnd,&cr);
                    POINT p0{cr.left,cr.top}, p1{cr.right,cr.bottom};
                    if(ClientToScreen(hwnd,&p0) && ClientToScreen(hwnd,&p1)){
                        LONG l=std::max<LONG>(p0.x,mi.rcMonitor.left)-mi.rcMonitor.left;
                        LONG t=std::max<LONG>(p0.y,mi.rcMonitor.top)-mi.rcMonitor.top;
                        LONG r=std::min<LONG>(p1.x,mi.rcMonitor.right)-mi.rcMonitor.left;
                        LONG b=std::min<LONG>(p1.y,mi.rcMonitor.bottom)-mi.rcMonitor.top;
                        if(r>l && b>t){ src={l,t,r,b}; }
                    }
                }
            }

            src.left=std::clamp<LONG>(src.left,0,(LONG)desc.Width-1);
            src.top=std::clamp<LONG>(src.top,0,(LONG)desc.Height-1);
            src.right=std::clamp<LONG>(src.right,src.left+1,(LONG)desc.Width);
            src.bottom=std::clamp<LONG>(src.bottom,src.top+1,(LONG)desc.Height);
            const int sw=src.right-src.left, sh=src.bottom-src.top;

            out.resize(FRAME_BYTES);
            auto* dst=out.data();
            const auto* base=(const unsigned char*)map.pData;
            for(int y=0;y<FRAME_H;++y){
                int sy=src.top + (int)((int64_t)y*sh/FRAME_H);
                const unsigned char* row=base + (size_t)sy*map.RowPitch;
                for(int x=0;x<FRAME_W;++x){
                    int sx=src.left + (int)((int64_t)x*sw/FRAME_W);
                    const unsigned char* sp=row + (size_t)sx*4;
                    unsigned char* dp=dst + ((size_t)y*FRAME_W+x)*4;
                    // Desktop Duplication is normally BGRA. Handle RGBA too.
                    if(desc.Format==DXGI_FORMAT_R8G8B8A8_UNORM || desc.Format==DXGI_FORMAT_R8G8B8A8_UNORM_SRGB){
                        dp[0]=sp[2]; dp[1]=sp[1]; dp[2]=sp[0]; dp[3]=sp[3];
                    }else{
                        dp[0]=sp[0]; dp[1]=sp[1]; dp[2]=sp[2]; dp[3]=sp[3];
                    }
                }
            }
            context_->Unmap(staging_.Get(),0);
            ok=true;
        } while(false);

        dup_->ReleaseFrame();
        if(FAILED(hr)) last_hr_=hr;
        return ok ? CaptureResult::Frame : CaptureResult::Error;
    }

    HRESULT last_hr() const { return last_hr_; }
    bool ready() const { return dup_!=nullptr; }

private:
    bool init(HMONITOR wanted){
        ComPtr<IDXGIFactory1> factory;
        HRESULT hr=CreateDXGIFactory1(IID_PPV_ARGS(&factory));
        if(FAILED(hr)){ last_hr_=hr; return false; }

        for(UINT ai=0;;++ai){
            ComPtr<IDXGIAdapter1> adapter;
            if(factory->EnumAdapters1(ai,&adapter)==DXGI_ERROR_NOT_FOUND) break;
            for(UINT oi=0;;++oi){
                ComPtr<IDXGIOutput> output;
                if(adapter->EnumOutputs(oi,&output)==DXGI_ERROR_NOT_FOUND) break;
                DXGI_OUTPUT_DESC od{};
                if(FAILED(output->GetDesc(&od)) || od.Monitor!=wanted) continue;

                D3D_FEATURE_LEVEL fl_out{};
                D3D_FEATURE_LEVEL levels[]={D3D_FEATURE_LEVEL_11_1,D3D_FEATURE_LEVEL_11_0,D3D_FEATURE_LEVEL_10_1,D3D_FEATURE_LEVEL_10_0};
                UINT flags=D3D11_CREATE_DEVICE_BGRA_SUPPORT;
                hr=D3D11CreateDevice(adapter.Get(),D3D_DRIVER_TYPE_UNKNOWN,nullptr,flags,
                                     levels,(UINT)(sizeof(levels)/sizeof(levels[0])),D3D11_SDK_VERSION,
                                     &device_,&fl_out,&context_);
                if(hr==E_INVALIDARG){
                    hr=D3D11CreateDevice(adapter.Get(),D3D_DRIVER_TYPE_UNKNOWN,nullptr,flags,
                                         levels+1,(UINT)(sizeof(levels)/sizeof(levels[0])-1),D3D11_SDK_VERSION,
                                         &device_,&fl_out,&context_);
                }
                if(FAILED(hr)){ last_hr_=hr; return false; }

                ComPtr<IDXGIOutput1> output1;
                hr=output.As(&output1);
                if(FAILED(hr)){ last_hr_=hr; return false; }
                hr=output1->DuplicateOutput(device_.Get(),&dup_);
                if(FAILED(hr)){ last_hr_=hr; return false; }

                monitor_=wanted;
                monitor_rect_=od.DesktopCoordinates;
                last_hr_=S_OK;
                std::cout<<"Video capture: DXGI Desktop Duplication active on "
                         <<(monitor_rect_.right-monitor_rect_.left)<<"x"
                         <<(monitor_rect_.bottom-monitor_rect_.top)<<" output.\n";
                return true;
            }
        }
        last_hr_=DXGI_ERROR_NOT_FOUND;
        return false;
    }

    void reset(){
        staging_.Reset(); dup_.Reset(); context_.Reset(); device_.Reset();
        staging_w_=staging_h_=0; staging_fmt_=DXGI_FORMAT_UNKNOWN; monitor_=nullptr;
    }

    ComPtr<ID3D11Device> device_;
    ComPtr<ID3D11DeviceContext> context_;
    ComPtr<IDXGIOutputDuplication> dup_;
    ComPtr<ID3D11Texture2D> staging_;
    UINT staging_w_=0, staging_h_=0;
    DXGI_FORMAT staging_fmt_=DXGI_FORMAT_UNKNOWN;
    HMONITOR monitor_=nullptr;
    RECT monitor_rect_{};
    HRESULT last_hr_=S_OK;
};

// GDI fallback, retained for systems where Desktop Duplication is unavailable.
static bool capture_gdi(std::vector<unsigned char>& out){
    HWND h=find_dosbox();
    if(!h) return false;
    RECT rc{}; if(!GetClientRect(h,&rc)) return false;
    POINT pt{0,0}; if(!ClientToScreen(h,&pt)) return false;
    const int sw=rc.right-rc.left, sh=rc.bottom-rc.top;
    if(sw<=0 || sh<=0) return false;
    HDC sdc=GetDC(nullptr); if(!sdc) return false;
    HDC mdc=CreateCompatibleDC(sdc); if(!mdc){ReleaseDC(nullptr,sdc);return false;}
    BITMAPINFO bi{};
    bi.bmiHeader.biSize=sizeof(BITMAPINFOHEADER); bi.bmiHeader.biWidth=FRAME_W; bi.bmiHeader.biHeight=-FRAME_H;
    bi.bmiHeader.biPlanes=1; bi.bmiHeader.biBitCount=32; bi.bmiHeader.biCompression=BI_RGB;
    void* bits=nullptr; HBITMAP bm=CreateDIBSection(mdc,&bi,DIB_RGB_COLORS,&bits,nullptr,0);
    if(!bm||!bits){if(bm)DeleteObject(bm);DeleteDC(mdc);ReleaseDC(nullptr,sdc);return false;}
    HGDIOBJ old=SelectObject(mdc,bm); SetStretchBltMode(mdc,COLORONCOLOR);
    BOOL ok=StretchBlt(mdc,0,0,FRAME_W,FRAME_H,sdc,pt.x,pt.y,sw,sh,SRCCOPY|CAPTUREBLT);
    if(ok)ok=GdiFlush();
    if(ok){out.resize(FRAME_BYTES);std::memcpy(out.data(),bits,FRAME_BYTES);}
    SelectObject(mdc,old);DeleteObject(bm);DeleteDC(mdc);ReleaseDC(nullptr,sdc);
    return ok==TRUE;
}

static bool send_all(SOCKET s,const char* p,int n,int& out_err){
    out_err=0;
    while(n>0){
        int k=send(s,p,n,0);
        if(k==SOCKET_ERROR){int e=WSAGetLastError();if(e==WSAEINTR)continue;out_err=e;return false;}
        if(k<=0){out_err=WSAECONNRESET;return false;}
        p+=k;n-=k;
    }
    return true;
}
static bool recv_all(SOCKET s,char* p,int n,int& out_err){
    out_err=0;
    while(n>0){
        int k=recv(s,p,n,0);
        if(k==SOCKET_ERROR){int e=WSAGetLastError();if(e==WSAEINTR)continue;out_err=e;return false;}
        if(k<=0){out_err=WSAECONNRESET;return false;}
        p+=k;n-=k;
    }
    return true;
}

struct VideoHost::Impl{
    struct ClientConn{
        std::atomic<SOCKET> s{INVALID_SOCKET};
        std::mutex send_m;
        std::thread th;
        uint32_t number=0;
    };
    std::atomic<bool> run{false};
    std::atomic<bool> stopping{false};
    std::thread accept_thread;
    std::thread capture_thread;
    NetplayVideoPort port_owner;
    SOCKET listen_s=INVALID_SOCKET;
    std::atomic<int> viewer_count{0};
    std::atomic<uint32_t> next_viewer{1};
    std::mutex clients_m;
    std::vector<std::shared_ptr<ClientConn>> clients;
    std::mutex frame_m;
    std::condition_variable frame_cv;
    std::vector<unsigned char> latest;
    uint32_t latest_id=0;
};

bool VideoHost::start(uint16_t port){
    if(!wsa2()) return false;
    p_=new Impl; p_->run=true; p_->stopping=false;
    std::string port_error;
    if(!p_->port_owner.acquire(port,port_error)){std::cout<<"Video: "<<port_error<<".\n";stop();return false;}
    p_->listen_s=socket(AF_INET,SOCK_STREAM,IPPROTO_TCP);
    if(p_->listen_s==INVALID_SOCKET){stop();return false;}
    sockaddr_in a{};a.sin_family=AF_INET;a.sin_addr.s_addr=INADDR_ANY;a.sin_port=htons(port);
    int yes=1;setsockopt(p_->listen_s,SOL_SOCKET,SO_REUSEADDR,(char*)&yes,sizeof(yes));
    if(bind(p_->listen_s,(sockaddr*)&a,sizeof(a))!=0||listen(p_->listen_s,8)!=0){stop();return false;}

    p_->capture_thread=std::thread([this]{
        uint32_t id=0,failed=0,gdi_frames=0;
        auto last_report=std::chrono::steady_clock::now();
        const auto frame_period=std::chrono::milliseconds(33);
        DxgiDesktopCapture dxgi;
        SetThreadPriority(GetCurrentThread(),THREAD_PRIORITY_BELOW_NORMAL);
        while(p_->run){
            if(p_->viewer_count.load()<=0){
                std::this_thread::sleep_for(std::chrono::milliseconds(50));
                continue;
            }
            auto t0=std::chrono::steady_clock::now();
            std::vector<unsigned char> raw;
            const auto cap=dxgi.capture(raw);
            bool publish=false;
            if(cap==DxgiDesktopCapture::CaptureResult::Frame){
                publish=true;
            }else if(cap==DxgiDesktopCapture::CaptureResult::Error){
                if(capture_gdi(raw)){publish=true;++gdi_frames;}
                else ++failed;
            }
            if(publish){
                {std::lock_guard<std::mutex> lk(p_->frame_m);p_->latest.swap(raw);p_->latest_id=++id;}
                p_->frame_cv.notify_all();
            }
            auto now=std::chrono::steady_clock::now();
            if(now-last_report>=std::chrono::seconds(2)){
                std::cout<<"Video capture: latest frame #"<<id<<", viewers="<<p_->viewer_count.load();
                if(failed) std::cout<<", capture misses="<<failed;
                if(gdi_frames) std::cout<<", GDI fallback frames="<<gdi_frames;
                std::cout<<"\n";
                failed=0;gdi_frames=0;last_report=now;
            }
            if(publish){
                auto elapsed=std::chrono::steady_clock::now()-t0;
                if(elapsed<frame_period)std::this_thread::sleep_for(frame_period-elapsed);
            }else if(cap==DxgiDesktopCapture::CaptureResult::NoNewFrame){
                std::this_thread::sleep_for(std::chrono::milliseconds(1));
            }
        }
    });

    p_->accept_thread=std::thread([this,port]{
        std::cout<<"Video: waiting for JOIN viewers on TCP "<<port<<"...\n";
        while(!p_->stopping){
            sockaddr_in peer{};int plen=sizeof(peer);
            SOCKET c=accept(p_->listen_s,(sockaddr*)&peer,&plen);
            if(c==INVALID_SOCKET){
                if(p_->stopping)break;
                int e=WSAGetLastError();
                std::cout<<"Video: accept failed, WSA="<<e<<"; retrying.\n";
                std::this_thread::sleep_for(std::chrono::milliseconds(250));
                continue;
            }
            if(p_->stopping){shutdown(c,SD_BOTH);closesocket(c);break;}
            int one=1;setsockopt(c,IPPROTO_TCP,TCP_NODELAY,(char*)&one,sizeof(one));
            int sndbuf=256*1024;setsockopt(c,SOL_SOCKET,SO_SNDBUF,(char*)&sndbuf,sizeof(sndbuf));
            DWORD snd_to=1200;setsockopt(c,SOL_SOCKET,SO_SNDTIMEO,(char*)&snd_to,sizeof(snd_to));

            auto conn=std::make_shared<Impl::ClientConn>();
            conn->s=c;
            conn->number=p_->next_viewer.fetch_add(1);
            {
                std::lock_guard<std::mutex> lk(p_->clients_m);
                p_->clients.push_back(conn);
            }
            p_->viewer_count.fetch_add(1);
            char ipbuf[INET_ADDRSTRLEN]{};inet_ntop(AF_INET,&peer.sin_addr,ipbuf,sizeof(ipbuf));
            std::cout<<"Video: viewer #"<<conn->number<<" connected from "<<ipbuf
                     <<". 640x480 lossless XOR-delta-first XPRESS-HUFF @ up to 30 FPS; simultaneous P2/P3 viewers supported.\n";

            conn->th=std::thread([this,conn,port]{
                SetThreadPriority(GetCurrentThread(),THREAD_PRIORITY_BELOW_NORMAL);
                XpressCodec codec;
                if(!codec.init_compressor())std::cout<<"Video: viewer #"<<conn->number<<" XPRESS-HUFF unavailable; falling back to raw frames.\n";
                uint32_t sent_id=0,sent_count=0;uint64_t sent_bytes=0,raw_bytes=0;uint32_t delta_count=0,full_count=0;
                auto last_report=std::chrono::steady_clock::now();
                std::vector<unsigned char> previous_sent;
                static thread_local std::vector<unsigned char> packed_full,delta,packed_delta;
                while(p_->run){
                    std::vector<unsigned char> frame;uint32_t id=0;
                    {
                        std::unique_lock<std::mutex> lk(p_->frame_m);
                        p_->frame_cv.wait_for(lk,std::chrono::milliseconds(500),[&]{return !p_->run||p_->latest_id!=sent_id;});
                        if(!p_->run)break;
                        if(p_->latest_id==sent_id||p_->latest.empty())continue;
                        id=p_->latest_id;frame=p_->latest;
                    }
                    uint8_t encoding=0;
                    const std::vector<unsigned char>* payload=&frame;
                    if(previous_sent.size()==frame.size()){
                        delta.resize(frame.size());
                        for(size_t i=0;i<frame.size();++i)delta[i]=frame[i]^previous_sent[i];
                        if(codec.compress_frame(delta,packed_delta)&&packed_delta.size()<frame.size()){
                            encoding=2;payload=&packed_delta;
                            if(packed_delta.size()>frame.size()/2&&codec.compress_frame(frame,packed_full)&&packed_full.size()<payload->size()){
                                encoding=1;payload=&packed_full;
                            }
                        }else if(codec.compress_frame(frame,packed_full)&&packed_full.size()<frame.size()){
                            encoding=1;payload=&packed_full;
                        }
                    }else if(codec.compress_frame(frame,packed_full)&&packed_full.size()<frame.size()){
                        encoding=1;payload=&packed_full;
                    }
                    const size_t raw_size=frame.size(),payload_size=payload->size();
                    FrameHeader h{};h.magic=htonl(FRAME_MAGIC);h.frame_id=htonl(id);h.width=htons(FRAME_W);h.height=htons(FRAME_H);h.payload_size=htonl((uint32_t)payload_size);h.encoding=encoding;
                    int err=0;bool send_ok=false;
                    SOCKET cs=conn->s.load();
                    if(cs==INVALID_SOCKET)break;
                    {
                        std::lock_guard<std::mutex> slk(conn->send_m);
                        cs=conn->s.load();
                        if(cs!=INVALID_SOCKET)send_ok=send_all(cs,(const char*)&h,(int)sizeof(h),err)&&send_all(cs,(const char*)payload->data(),(int)payload->size(),err);
                    }
                    if(!send_ok){std::cout<<"Video: viewer #"<<conn->number<<" disconnected/send failed, WSA="<<err<<".\n";break;}
                    previous_sent.swap(frame);
                    if(encoding==2)++delta_count;else++full_count;
                    sent_id=id;++sent_count;sent_bytes+=payload_size;raw_bytes+=raw_size;
                    auto now=std::chrono::steady_clock::now();
                    if(now-last_report>=std::chrono::seconds(2)){
                        double ratio=raw_bytes?100.0*(double)sent_bytes/(double)raw_bytes:100.0;
                        double kib=sent_count?(double)sent_bytes/(double)sent_count/1024.0:0.0;
                        std::cout<<"Video send #"<<conn->number<<": frame #"<<sent_id<<", sent in last 2s="<<sent_count
                                 <<", avg payload="<<(int)kib<<" KiB ("<<(int)ratio<<"% of raw), delta="<<delta_count<<", full="<<full_count<<"\n";
                        sent_count=0;sent_bytes=0;raw_bytes=0;delta_count=0;full_count=0;last_report=now;
                    }
                }
                SOCKET old=conn->s.exchange(INVALID_SOCKET);
                if(old!=INVALID_SOCKET){shutdown(old,SD_BOTH);closesocket(old);}
                p_->viewer_count.fetch_sub(1);
                if(p_->run)std::cout<<"Video: viewer #"<<conn->number<<" closed; waiting for reconnect on TCP "<<port<<".\n";
            });
        }
    });
    return true;
}

void VideoHost::stop(){
    if(!p_)return;
    // Freeze the accept side first so every connected viewer gets the graceful
    // shutdown marker and no new connection can slip in during shutdown.
    p_->stopping=true;
    if(p_->listen_s!=INVALID_SOCKET){shutdown(p_->listen_s,SD_BOTH);closesocket(p_->listen_s);p_->listen_s=INVALID_SOCKET;}
    if(p_->accept_thread.joinable())p_->accept_thread.join();

    std::vector<std::shared_ptr<Impl::ClientConn>> clients;
    {std::lock_guard<std::mutex> lk(p_->clients_m);clients=p_->clients;}
    for(auto& conn:clients){
        SOCKET c=conn->s.load();
        if(c==INVALID_SOCKET)continue;
        FrameHeader bye{};bye.magic=htonl(SHUTDOWN_MAGIC);int err=0;
        std::lock_guard<std::mutex> slk(conn->send_m);
        c=conn->s.load();
        if(c!=INVALID_SOCKET){
            if(send_all(c,(const char*)&bye,(int)sizeof(bye),err))std::cout<<"Video: sent graceful shutdown notice to viewer #"<<conn->number<<".\n";
            else std::cout<<"Video: graceful shutdown notice to viewer #"<<conn->number<<" failed, WSA="<<err<<".\n";
        }
    }
    std::this_thread::sleep_for(std::chrono::milliseconds(60));
    p_->run=false;p_->frame_cv.notify_all();
    for(auto& conn:clients){
        SOCKET c=conn->s.exchange(INVALID_SOCKET);
        if(c!=INVALID_SOCKET){shutdown(c,SD_BOTH);closesocket(c);}
    }
    for(auto& conn:clients)if(conn->th.joinable())conn->th.join();
    if(p_->capture_thread.joinable())p_->capture_thread.join();
    delete p_;p_=nullptr;
}

static std::mutex g_frame_m;
static std::vector<unsigned char> g_frame;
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

        std::vector<unsigned char> frame;
        {std::lock_guard<std::mutex> lk(g_frame_m);frame=g_frame;}
        if(frame.size()==FRAME_BYTES){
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
            StretchDIBits(outdc,dx,dy,dw,dh,0,0,FRAME_W,FRAME_H,frame.data(),&bi,DIB_RGB_COLORS,SRCCOPY);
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
    HINSTANCE hi=GetModuleHandleW(nullptr);WNDCLASSW wc{};wc.lpfnWndProc=wnd_proc;wc.hInstance=hi;wc.lpszClassName=L"SuperOffRoadViewer050";wc.hCursor=LoadCursor(nullptr,IDC_ARROW);wc.hbrBackground=nullptr;wc.style=CS_OWNDC;RegisterClassW(&wc);g_viewer_alive=true;{std::lock_guard<std::mutex> lk(g_frame_m);g_frame.clear();g_frame_id=0;}
    // JOIN is a viewer/controller appliance: use a borderless monitor-sized
    // window. StretchDIBits below scales the decoded 640x480 frame to the
    // full 4:3 display area.
    POINT pt{0,0};
    HMONITOR mon=MonitorFromPoint(pt,MONITOR_DEFAULTTOPRIMARY);
    MONITORINFO mi{};mi.cbSize=sizeof(mi);
    if(!GetMonitorInfoW(mon,&mi)) return 1;
    int vx=mi.rcMonitor.left,vy=mi.rcMonitor.top;
    int vw=mi.rcMonitor.right-mi.rcMonitor.left,vh=mi.rcMonitor.bottom-mi.rcMonitor.top;
    g_hwnd=CreateWindowExW(WS_EX_APPWINDOW,wc.lpszClassName,L"Super Off Road Netplay 0.5.2 - JOIN Viewer",WS_POPUP|WS_VISIBLE,vx,vy,vw,vh,nullptr,nullptr,hi,nullptr);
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
        while(g_viewer_alive){
            SOCKET s=socket(AF_INET,SOCK_STREAM,IPPROTO_TCP);if(s==INVALID_SOCKET){std::this_thread::sleep_for(std::chrono::milliseconds(500));continue;}sockaddr_in a{};a.sin_family=AF_INET;a.sin_port=htons(port);if(inet_pton(AF_INET,host.c_str(),&a.sin_addr)!=1||connect(s,(sockaddr*)&a,sizeof(a))!=0){closesocket(s);std::this_thread::sleep_for(std::chrono::milliseconds(500));continue;}int one=1;setsockopt(s,IPPROTO_TCP,TCP_NODELAY,(char*)&one,sizeof(one));int rcvbuf=256*1024;setsockopt(s,SOL_SOCKET,SO_RCVBUF,(char*)&rcvbuf,sizeof(rcvbuf));DWORD rcv_to=2000;setsockopt(s,SOL_SOCKET,SO_RCVTIMEO,(char*)&rcv_to,sizeof(rcv_to));std::cout<<"Video viewer: connected to "<<host<<":"<<port<<" (lossless delta-compressed low-latency stream)\n";XpressCodec codec;codec.init_decompressor();uint32_t got_count=0;uint64_t got_bytes=0,raw_bytes=0;auto last_report=std::chrono::steady_clock::now();
            std::vector<unsigned char> previous_decoded;
            while(g_viewer_alive){
                FrameHeader h{};int err=0;if(!recv_all(s,(char*)&h,(int)sizeof(h),err)){std::cout<<"Video viewer: header receive failed, WSA="<<err<<"; reconnecting.\n";break;}uint32_t magic=ntohl(h.magic);if(magic==SHUTDOWN_MAGIC){std::cout<<"Video viewer: host requested shutdown; closing JOIN viewer.\n";g_viewer_alive=false;if(g_hwnd)PostMessageW(g_hwnd,WM_CLOSE,0,0);break;}uint32_t id=ntohl(h.frame_id);uint16_t w=ntohs(h.width),hh=ntohs(h.height);uint32_t len=ntohl(h.payload_size);uint8_t encoding=h.encoding;if(magic!=FRAME_MAGIC||w!=FRAME_W||hh!=FRAME_H||len==0||len>FRAME_BYTES+65536u||(encoding!=0&&encoding!=1&&encoding!=2)){std::cout<<"Video viewer: bad frame header; reconnecting.\n";break;}std::vector<unsigned char>payload(len);if(!recv_all(s,(char*)payload.data(),(int)len,err)){std::cout<<"Video viewer: payload receive failed for frame #"<<id<<", WSA="<<err<<"; reconnecting.\n";break;}std::vector<unsigned char>b;if(encoding==0){if(len!=FRAME_BYTES){std::cout<<"Video viewer: bad raw frame size; reconnecting.\n";break;}b.swap(payload);}else if(encoding==1){if(!codec.decompress_frame(payload,b)){std::cout<<"Video viewer: XPRESS-HUFF full-frame decode failed for frame #"<<id<<"; reconnecting.\n";break;}}else{std::vector<unsigned char>delta;if(previous_decoded.size()!=FRAME_BYTES){std::cout<<"Video viewer: delta frame arrived without a base frame; reconnecting.\n";break;}if(!codec.decompress_frame(payload,delta)){std::cout<<"Video viewer: XPRESS-HUFF delta decode failed for frame #"<<id<<"; reconnecting.\n";break;}b.resize(FRAME_BYTES);for(size_t i=0;i<FRAME_BYTES;++i)b[i]=delta[i]^previous_decoded[i];}previous_decoded=b;{std::lock_guard<std::mutex> lk(g_frame_m);g_frame.swap(b);g_frame_id=id;} if(g_hwnd) InvalidateRect(g_hwnd,nullptr,FALSE); ++got_count;got_bytes+=len;raw_bytes+=FRAME_BYTES;auto now=std::chrono::steady_clock::now();if(now-last_report>=std::chrono::seconds(2)){double ratio=raw_bytes?100.0*(double)got_bytes/(double)raw_bytes:100.0;std::cout<<"Video viewer: frame #"<<id<<", received in last 2s="<<got_count<<", network payload="<<(int)ratio<<"% of raw\n";got_count=0;got_bytes=0;raw_bytes=0;last_report=now;}
            }
            shutdown(s,SD_BOTH);closesocket(s);if(g_viewer_alive)std::this_thread::sleep_for(std::chrono::milliseconds(300));
        }
    });
    MSG msg{};while(GetMessageW(&msg,nullptr,0,0)>0){TranslateMessage(&msg);DispatchMessageW(&msg);}g_viewer_alive=false;if(rx.joinable())rx.join();return 0;
}

#else
bool VideoHost::start(uint16_t){return false;}
void VideoHost::stop(){}
int VideoJoin::run(const std::string&,uint16_t){return 1;}
#endif
