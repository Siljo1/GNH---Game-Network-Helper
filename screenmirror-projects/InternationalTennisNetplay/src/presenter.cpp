#include "presenter.h"
#include "win_input.h"
#ifdef _WIN32
#include <windows.h>
#include <windowsx.h>
#include <dwmapi.h>
#include <thread>
#include <atomic>
#include <chrono>
#include <iostream>
#include <string>
#include <algorithm>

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
    RECT dest_rect{};
    uint32_t mouse_buttons=0;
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
    RECT rc{}; GetClientRect(p->hwnd,&rc);
    p->dest_rect=aspect_fit_4_3(rc);
}

static bool route_presenter_mouse(LocalPresenter::Impl* p,int x,int y,uint32_t buttons){
    if(!p || !p->source || !IsWindow(p->source)) return false;
    const RECT d=p->dest_rect;
    const int dw=d.right-d.left, dh=d.bottom-d.top;
    if(dw<=0 || dh<=0) return false;

    // Keep the physical cursor inside the displayed 4:3 image meaningful.
    // When it enters the black side bars, clamp to the nearest game edge.
    x=std::clamp<int>(x,d.left,d.right-1);
    y=std::clamp<int>(y,d.top,d.bottom-1);

    RECT src{};
    if(!GetClientRect(p->source,&src)) return false;
    const int sw=std::max<int>(1,(int)(src.right-src.left));
    const int sh=std::max<int>(1,(int)(src.bottom-src.top));
    const int sx=(int)(((long long)(x-d.left)*sw)/dw);
    const int sy=(int)(((long long)(y-d.top)*sh)/dh);
    return inject_mouse_absolute_to_dosbox(sx,sy,buttons);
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
            // The DOS game draws/owns its own cursor. Hide the Windows cursor
            // over the full-screen mirror to avoid showing two cursors.
            SetCursor(nullptr);
            return TRUE;
        case WM_MOUSEMOVE:
        case WM_LBUTTONDOWN: case WM_LBUTTONUP:
        case WM_RBUTTONDOWN: case WM_RBUTTONUP:
        case WM_MBUTTONDOWN: case WM_MBUTTONUP:{
            if(!p) return 0;
            if(m==WM_LBUTTONDOWN) p->mouse_buttons|=1u;
            if(m==WM_LBUTTONUP)   p->mouse_buttons&=~1u;
            if(m==WM_RBUTTONDOWN) p->mouse_buttons|=2u;
            if(m==WM_RBUTTONUP)   p->mouse_buttons&=~2u;
            if(m==WM_MBUTTONDOWN) p->mouse_buttons|=4u;
            if(m==WM_MBUTTONUP)   p->mouse_buttons&=~4u;
            if(m==WM_LBUTTONDOWN||m==WM_RBUTTONDOWN||m==WM_MBUTTONDOWN) SetCapture(h);
            if((m==WM_LBUTTONUP||m==WM_RBUTTONUP||m==WM_MBUTTONUP) && p->mouse_buttons==0 && GetCapture()==h) ReleaseCapture();
            route_presenter_mouse(p,GET_X_LPARAM(l),GET_Y_LPARAM(l),p->mouse_buttons);
            return 0;
        }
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

bool LocalPresenter::start(std::string& error){
    if(p_){ error="Presenter already running"; return false; }
    p_=new Impl;
    p_->run=true;
    p_->ready=CreateEventW(nullptr,TRUE,FALSE,nullptr);
    if(!p_->ready){ error="CreateEvent failed: "+std::to_string(GetLastError()); delete p_; p_=nullptr; return false; }

    p_->th=std::thread([this](){
        HINSTANCE hi=GetModuleHandleW(nullptr);
        WNDCLASSW wc{};
        wc.lpfnWndProc=presenter_wndproc;
        wc.hInstance=hi;
        wc.lpszClassName=L"InternationalTennisLocalPresenter020";
        wc.hCursor=LoadCursor(nullptr,IDC_ARROW);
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
        // Unlike FIFA, this presenter intentionally owns mouse messages so they
        // can be translated back into the small DOSBox client for menu use.
        // WS_EX_NOACTIVATE keeps keyboard focus on DOSBox.
        DWORD ex=WS_EX_TOPMOST|WS_EX_TOOLWINDOW|WS_EX_NOACTIVATE;
        p_->hwnd=CreateWindowExW(ex,wc.lpszClassName,L"International Tennis Open - Local Presenter",
                                 WS_POPUP|WS_VISIBLE,x,y,w,h,nullptr,nullptr,hi,p_);
        if(!p_->hwnd){
            p_->startup_error="CreateWindowEx presenter failed: "+std::to_string(GetLastError());
            SetEvent(p_->ready);
            return;
        }
        SetWindowPos(p_->hwnd,HWND_TOPMOST,x,y,w,h,SWP_SHOWWINDOW|SWP_NOACTIVATE);
        ShowWindow(p_->hwnd,SW_SHOWNOACTIVATE);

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
        std::cout<<"[PRESENTER] Full-screen 4:3 DWM mirror active; DOSBox keeps keyboard focus and PC1 mouse is routed into the DOSBox client for menus.\n";
        SetEvent(p_->ready);

        auto last_check=std::chrono::steady_clock::now();
        MSG msg{};
        while(p_->run){
            while(PeekMessageW(&msg,nullptr,0,0,PM_REMOVE)){
                if(msg.message==WM_QUIT){ p_->run=false; break; }
                TranslateMessage(&msg); DispatchMessageW(&msg);
            }
            auto now=std::chrono::steady_clock::now();
            if(now-last_check>=std::chrono::milliseconds(250)){
                HWND cur=find_dosbox_presenter();
                if(cur && cur!=p_->source){
                    std::string e;
                    if(register_thumb(p_,cur,e)){
                        ShowWindow(cur,SW_SHOW); SetForegroundWindow(cur);
                        std::cout<<"[PRESENTER] DOSBox window recreated -> DWM mirror reattached and input focus restored.\n";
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
                        }
                        refresh_dest_rect(p_);
                        if(p_->thumb){
                            DWM_THUMBNAIL_PROPERTIES tp{};
                            tp.dwFlags=DWM_TNP_VISIBLE|DWM_TNP_RECTDESTINATION|DWM_TNP_OPACITY|DWM_TNP_SOURCECLIENTAREAONLY;
                            tp.fVisible=TRUE; tp.opacity=255; tp.rcDestination=p_->dest_rect; tp.fSourceClientAreaOnly=TRUE;
                            DwmUpdateThumbnailProperties(p_->thumb,&tp);
                        }
                    }
                }
                last_check=now;
            }
            std::this_thread::sleep_for(std::chrono::milliseconds(5));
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
bool LocalPresenter::start(std::string& error){ error="Windows only"; return false; }
void LocalPresenter::stop(){}
#endif
