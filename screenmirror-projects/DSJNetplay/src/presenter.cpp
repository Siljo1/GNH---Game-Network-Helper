#include "presenter.h"
#ifdef _WIN32
#include <windows.h>
#include <dwmapi.h>
#include <thread>
#include <atomic>
#include <chrono>
#include <iostream>
#include <string>
#include <algorithm>
#include <utility>
#include <vector>

static BOOL CALLBACK enum_dosbox_cb(HWND h, LPARAM p){
    auto* out = reinterpret_cast<HWND*>(p);
    wchar_t t[512]{};
    GetWindowTextW(h,t,512);
    if(IsWindowVisible(h) && std::wstring(t).find(L"DOSBox") != std::wstring::npos){
        *out = h;
        return FALSE;
    }
    return TRUE;
}
static HWND find_dosbox_presenter(){
    HWND h=nullptr;
    EnumWindows(enum_dosbox_cb,reinterpret_cast<LPARAM>(&h));
    return h;
}

struct LocalPresenter::Impl {
    std::atomic<bool> run{false};
    std::thread th;
    HWND hwnd=nullptr;
    HWND source=nullptr;
    HTHUMBNAIL thumb=nullptr;
    HANDLE ready=nullptr;
    std::string startup_error;
    std::function<void(const PresenterMouseEvent&)> mouse_cb;
    RECT dest_rect{0,0,0,0};
    uint32_t local_buttons=0;
    int pending_dx=0;
    int pending_dy=0;
    uint32_t pending_buttons=0;
    uint32_t emitted_buttons=0;
    std::chrono::steady_clock::time_point last_mouse_emit{};
};

static RECT aspect_fit_4_3(const RECT& rc){
    const int cw = rc.right - rc.left;
    const int ch = rc.bottom - rc.top;
    RECT out{0,0,cw,ch};
    if(cw<=0 || ch<=0) return out;
    int dw=cw;
    int dh=(int)((long long)dw*3/4);
    if(dh>ch){
        dh=ch;
        dw=(int)((long long)dh*4/3);
    }
    const int dx=(cw-dw)/2;
    const int dy=(ch-dh)/2;
    out.left=dx; out.top=dy; out.right=dx+dw; out.bottom=dy+dh;
    return out;
}

static void refresh_dest_rect(LocalPresenter::Impl* p){
    if(!p || !p->hwnd) return;
    RECT rc{};
    GetClientRect(p->hwnd,&rc);
    p->dest_rect=aspect_fit_4_3(rc);
}

static void flush_raw_mouse(LocalPresenter::Impl* p, bool force=false){
    if(!p || !p->mouse_cb) return;
    const auto now=std::chrono::steady_clock::now();
    if(!force && p->last_mouse_emit.time_since_epoch().count()!=0 &&
       now-p->last_mouse_emit < std::chrono::milliseconds(4)) return;
    if(p->pending_dx==0 && p->pending_dy==0 && p->pending_buttons==p->emitted_buttons) return;
    PresenterMouseEvent e{};
    e.dx=p->pending_dx;
    e.dy=p->pending_dy;
    e.buttons=p->pending_buttons;
    p->pending_dx=0;
    p->pending_dy=0;
    p->emitted_buttons=p->pending_buttons;
    p->last_mouse_emit=now;
    p->mouse_cb(e);
}

static void queue_raw_mouse(LocalPresenter::Impl* p, int dx, int dy, USHORT flags){
    if(!p || !p->mouse_cb) return;
    const uint32_t before=p->local_buttons;
    if(flags & RI_MOUSE_LEFT_BUTTON_DOWN)   p->local_buttons|=1u;
    if(flags & RI_MOUSE_LEFT_BUTTON_UP)     p->local_buttons&=~1u;
    if(flags & RI_MOUSE_RIGHT_BUTTON_DOWN)  p->local_buttons|=2u;
    if(flags & RI_MOUSE_RIGHT_BUTTON_UP)    p->local_buttons&=~2u;
    if(flags & RI_MOUSE_MIDDLE_BUTTON_DOWN) p->local_buttons|=4u;
    if(flags & RI_MOUSE_MIDDLE_BUTTON_UP)   p->local_buttons&=~4u;
    p->pending_dx += dx;
    p->pending_dy += dy;
    p->pending_buttons=p->local_buttons;
    // Preserve button edges immediately, but coalesce movement-only packets.
    flush_raw_mouse(p, before!=p->local_buttons);
}

static LRESULT CALLBACK presenter_wndproc(HWND h, UINT m, WPARAM w, LPARAM l){
    LocalPresenter::Impl* p=reinterpret_cast<LocalPresenter::Impl*>(GetWindowLongPtrW(h,GWLP_USERDATA));
    if(m==WM_NCCREATE){
        auto* cs=reinterpret_cast<CREATESTRUCTW*>(l);
        p=reinterpret_cast<LocalPresenter::Impl*>(cs->lpCreateParams);
        SetWindowLongPtrW(h,GWLP_USERDATA,reinterpret_cast<LONG_PTR>(p));
    }

    switch(m){
        case WM_ERASEBKGND: return 1;
        case WM_MOUSEACTIVATE: return MA_NOACTIVATE;
        case WM_SETCURSOR:
            // DSJ draws its own DOS cursor. Hiding the Windows cursor also means
            // it cannot hit a screen edge and visually suggest that input stopped.
            SetCursor(nullptr);
            return TRUE;
        case WM_INPUT:{
            if(!p) return 0;
            RAWINPUT ri{};
            UINT size=sizeof(ri);
            const UINT got=GetRawInputData(reinterpret_cast<HRAWINPUT>(l),RID_INPUT,&ri,&size,sizeof(RAWINPUTHEADER));
            if(got==(UINT)-1 || got==0 || ri.header.dwType!=RIM_TYPEMOUSE) return 0;
            const RAWMOUSE& rm=ri.data.mouse;
            int dx=0,dy=0;
            if((rm.usFlags & MOUSE_MOVE_ABSOLUTE)==0){
                dx=(int)rm.lLastX;
                dy=(int)rm.lLastY;
            }
            queue_raw_mouse(p,dx,dy,rm.usButtonFlags);
            return 0;
        }
        // The presenter intentionally swallows normal mouse messages. Actual
        // gameplay input comes from WM_INPUT above, which gives unscaled raw
        // deltas and avoids quantization/stutter from mapping 1920x1080 to the
        // small hidden DOSBox client area.
        case WM_MOUSEMOVE:
        case WM_LBUTTONDOWN: case WM_LBUTTONUP:
        case WM_RBUTTONDOWN: case WM_RBUTTONUP:
        case WM_MBUTTONDOWN: case WM_MBUTTONUP:
        case WM_MOUSEWHEEL: case WM_MOUSEHWHEEL:
            return 0;
        case WM_PAINT:{
            PAINTSTRUCT ps{};
            HDC dc=BeginPaint(h,&ps);
            RECT rc{}; GetClientRect(h,&rc);
            FillRect(dc,&rc,(HBRUSH)GetStockObject(BLACK_BRUSH));
            EndPaint(h,&ps);
            return 0;
        }
        case WM_DESTROY: PostQuitMessage(0); return 0;
    }
    return DefWindowProcW(h,m,w,l);
}

static bool register_thumb(LocalPresenter::Impl* p, HWND source, std::string& err){
    if(p->thumb){ DwmUnregisterThumbnail(p->thumb); p->thumb=nullptr; }
    HRESULT hr=DwmRegisterThumbnail(p->hwnd,source,&p->thumb);
    if(FAILED(hr)){
        err="DwmRegisterThumbnail failed: 0x"+std::to_string((unsigned long)hr);
        return false;
    }
    refresh_dest_rect(p);
    DWM_THUMBNAIL_PROPERTIES tp{};
    tp.dwFlags=DWM_TNP_VISIBLE|DWM_TNP_RECTDESTINATION|DWM_TNP_OPACITY|DWM_TNP_SOURCECLIENTAREAONLY;
    tp.fVisible=TRUE;
    tp.opacity=255;
    tp.rcDestination=p->dest_rect;
    tp.fSourceClientAreaOnly=TRUE;
    hr=DwmUpdateThumbnailProperties(p->thumb,&tp);
    if(FAILED(hr)){
        err="DwmUpdateThumbnailProperties failed: 0x"+std::to_string((unsigned long)hr);
        return false;
    }
    p->source=source;
    return true;
}

bool LocalPresenter::start(std::string& error, std::function<void(const PresenterMouseEvent&)> mouse_cb){
    if(p_){ error="Presenter already running"; return false; }
    p_=new Impl;
    p_->mouse_cb=std::move(mouse_cb);
    p_->run=true;
    p_->ready=CreateEventW(nullptr,TRUE,FALSE,nullptr);
    if(!p_->ready){ error="CreateEvent failed: "+std::to_string(GetLastError()); delete p_; p_=nullptr; return false; }

    p_->th=std::thread([this](){
        SetThreadPriority(GetCurrentThread(),THREAD_PRIORITY_BELOW_NORMAL);
        HINSTANCE hi=GetModuleHandleW(nullptr);
        WNDCLASSW wc{};
        wc.lpfnWndProc=presenter_wndproc;
        wc.hInstance=hi;
        wc.lpszClassName=L"DSJLocalPresenter050";
        wc.hCursor=nullptr;
        wc.hbrBackground=(HBRUSH)GetStockObject(BLACK_BRUSH);
        RegisterClassW(&wc);

        HWND source=nullptr;
        for(int i=0;i<100 && p_->run && !source;++i){
            source=find_dosbox_presenter();
            if(!source) std::this_thread::sleep_for(std::chrono::milliseconds(100));
        }
        if(!source){
            p_->startup_error="DOSBox window not found for presenter";
            SetEvent(p_->ready);
            return;
        }

        HMONITOR mon=MonitorFromWindow(source,MONITOR_DEFAULTTONEAREST);
        MONITORINFO mi{}; mi.cbSize=sizeof(mi);
        if(!GetMonitorInfoW(mon,&mi)){
            p_->startup_error="GetMonitorInfo failed: "+std::to_string(GetLastError());
            SetEvent(p_->ready);
            return;
        }
        int x=mi.rcMonitor.left, y=mi.rcMonitor.top;
        int w=mi.rcMonitor.right-mi.rcMonitor.left, h=mi.rcMonitor.bottom-mi.rcMonitor.top;

        DWORD ex=WS_EX_TOPMOST|WS_EX_TOOLWINDOW|WS_EX_NOACTIVATE;
        p_->hwnd=CreateWindowExW(ex,wc.lpszClassName,L"Deluxe Ski Jump Netplay - Local Presenter",
                                 WS_POPUP|WS_VISIBLE,x,y,w,h,nullptr,nullptr,hi,p_);
        if(!p_->hwnd){
            p_->startup_error="CreateWindowEx presenter failed: "+std::to_string(GetLastError());
            SetEvent(p_->ready);
            return;
        }
        SetWindowPos(p_->hwnd,HWND_TOPMOST,x,y,w,h,SWP_SHOWWINDOW|SWP_NOACTIVATE);
        ShowWindow(p_->hwnd,SW_SHOWNOACTIVATE);

        RAWINPUTDEVICE rid{};
        rid.usUsagePage=0x01;
        rid.usUsage=0x02;
        rid.dwFlags=RIDEV_INPUTSINK;
        rid.hwndTarget=p_->hwnd;
        if(!RegisterRawInputDevices(&rid,1,sizeof(rid))){
            p_->startup_error="RegisterRawInputDevices(mouse) failed: "+std::to_string(GetLastError());
            SetEvent(p_->ready);
            DestroyWindow(p_->hwnd);p_->hwnd=nullptr;
            return;
        }

#ifndef WDA_EXCLUDEFROMCAPTURE
#define WDA_EXCLUDEFROMCAPTURE 0x00000011
#endif
        if(SetWindowDisplayAffinity(p_->hwnd,WDA_EXCLUDEFROMCAPTURE))
            std::cout<<"[PRESENTER] Excluded local mirror from screen capture.\n";
        else
            std::cout<<"[PRESENTER] WARNING: SetWindowDisplayAffinity(EXCLUDEFROMCAPTURE) failed, error="<<GetLastError()<<".\n";

        std::string terr;
        if(!register_thumb(p_,source,terr)){
            p_->startup_error=terr;
            SetEvent(p_->ready);
            DestroyWindow(p_->hwnd); p_->hwnd=nullptr;
            return;
        }
        ShowWindow(source,SW_SHOW);
        SetForegroundWindow(source);
        BringWindowToTop(source);
        SetWindowPos(p_->hwnd,HWND_TOPMOST,x,y,w,h,SWP_SHOWWINDOW|SWP_NOACTIVATE);
        std::cout<<"[PRESENTER] Full-screen 4:3 DWM mirror active; raw mouse input is coalesced to <=250 Hz and routed with low-priority presenter processing.\n";
        SetEvent(p_->ready);

        auto last_check=std::chrono::steady_clock::now();
        MSG msg{};
        while(p_->run){
            while(PeekMessageW(&msg,nullptr,0,0,PM_REMOVE)){
                if(msg.message==WM_QUIT){ p_->run=false; break; }
                TranslateMessage(&msg); DispatchMessageW(&msg);
            }
            flush_raw_mouse(p_);
            auto now=std::chrono::steady_clock::now();
            if(now-last_check>=std::chrono::milliseconds(500)){
                HWND cur=find_dosbox_presenter();
                if(cur && cur!=p_->source){
                    std::string e;
                    if(register_thumb(p_,cur,e)){
                        ShowWindow(cur,SW_SHOW); SetForegroundWindow(cur);
                        std::cout<<"[PRESENTER] DOSBox window recreated -> DWM mirror reattached.\n";
                    } else {
                        std::cout<<"[PRESENTER] Reattach failed: "<<e<<"\n";
                    }
                }
                if(p_->hwnd && IsWindow(p_->hwnd)){
                    HMONITOR cm=MonitorFromWindow(p_->source?p_->source:p_->hwnd,MONITOR_DEFAULTTONEAREST);
                    MONITORINFO cmi{}; cmi.cbSize=sizeof(cmi);
                    if(GetMonitorInfoW(cm,&cmi)){
                        int cx=cmi.rcMonitor.left, cy=cmi.rcMonitor.top;
                        int cw=cmi.rcMonitor.right-cmi.rcMonitor.left, ch=cmi.rcMonitor.bottom-cmi.rcMonitor.top;
                        RECT wr{}; GetWindowRect(p_->hwnd,&wr);
                        if(wr.left!=cx||wr.top!=cy||(wr.right-wr.left)!=cw||(wr.bottom-wr.top)!=ch){
                            SetWindowPos(p_->hwnd,HWND_TOPMOST,cx,cy,cw,ch,SWP_SHOWWINDOW|SWP_NOACTIVATE);
                            refresh_dest_rect(p_);
                            if(p_->thumb){
                                DWM_THUMBNAIL_PROPERTIES tp{};
                                tp.dwFlags=DWM_TNP_VISIBLE|DWM_TNP_RECTDESTINATION|DWM_TNP_OPACITY|DWM_TNP_SOURCECLIENTAREAONLY;
                                tp.fVisible=TRUE; tp.opacity=255; tp.rcDestination=p_->dest_rect; tp.fSourceClientAreaOnly=TRUE;
                                DwmUpdateThumbnailProperties(p_->thumb,&tp);
                            }
                        }
                    }
                }
                last_check=now;
            }
            std::this_thread::sleep_for(std::chrono::milliseconds(4));
        }
        if(p_->thumb){DwmUnregisterThumbnail(p_->thumb);p_->thumb=nullptr;}
        if(p_->hwnd&&IsWindow(p_->hwnd)){DestroyWindow(p_->hwnd);p_->hwnd=nullptr;}
    });

    DWORD wr=WaitForSingleObject(p_->ready,12000);
    if(wr!=WAIT_OBJECT_0){ error="Presenter initialization timed out"; stop(); return false; }
    if(!p_->startup_error.empty()){ error=p_->startup_error; stop(); return false; }
    error.clear();
    return true;
}

void LocalPresenter::stop(){
    if(!p_) return;
    p_->run=false;
    if(p_->hwnd&&IsWindow(p_->hwnd)) PostMessageW(p_->hwnd,WM_CLOSE,0,0);
    if(p_->th.joinable()) p_->th.join();
    if(p_->ready) CloseHandle(p_->ready);
    delete p_; p_=nullptr;
}

#else
bool LocalPresenter::start(std::string& error, std::function<void(const PresenterMouseEvent&)>){ error="Windows only"; return false; }
void LocalPresenter::stop(){}
#endif
