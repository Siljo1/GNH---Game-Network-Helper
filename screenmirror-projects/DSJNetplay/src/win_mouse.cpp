#include "win_mouse.h"
#ifdef _WIN32
#include <windows.h>
#include <windowsx.h>
#include <thread>
#include <atomic>
#include <chrono>
#include <algorithm>

static BOOL CALLBACK enum_cb(HWND h,LPARAM p){
    auto*out=(HWND*)p;wchar_t t[512]{};GetWindowTextW(h,t,512);
    if(IsWindowVisible(h)&&std::wstring(t).find(L"DOSBox")!=std::wstring::npos){*out=h;return FALSE;}
    return TRUE;
}
static std::atomic<HWND> g_cached_dosbox{nullptr};
static HWND find_dosbox(){
    HWND h=g_cached_dosbox.load(std::memory_order_relaxed);
    if(h && IsWindow(h)) return h;
    h=nullptr;
    EnumWindows(enum_cb,(LPARAM)&h);
    g_cached_dosbox.store(h,std::memory_order_relaxed);
    return h;
}
static void invalidate_cached_dosbox(HWND h){
    if(h && !IsWindow(h)) g_cached_dosbox.store(nullptr,std::memory_order_relaxed);
}
static bool force_focus(HWND h){
    if(!h||!IsWindow(h))return false;
    if(IsIconic(h))ShowWindow(h,SW_RESTORE);
    ShowWindow(h,SW_SHOW);
    HWND fg=GetForegroundWindow();
    DWORD cur=GetCurrentThreadId();
    DWORD fgt=fg?GetWindowThreadProcessId(fg,nullptr):0;
    DWORD dt=GetWindowThreadProcessId(h,nullptr);
    bool a=false,b=false;
    if(fgt&&fgt!=cur)a=AttachThreadInput(cur,fgt,TRUE)!=FALSE;
    if(dt&&dt!=cur)b=AttachThreadInput(cur,dt,TRUE)!=FALSE;
    BringWindowToTop(h);SetForegroundWindow(h);SetActiveWindow(h);SetFocus(h);
    if(b)AttachThreadInput(cur,dt,FALSE);
    if(a)AttachThreadInput(cur,fgt,FALSE);
    return true;
}
bool dosbox_window_exists(){return find_dosbox()!=nullptr;}
bool focus_dosbox_window(){HWND h=find_dosbox();return h?force_focus(h):false;}
bool close_dosbox_window(){HWND h=find_dosbox();return h?PostMessageW(h,WM_CLOSE,0,0)!=FALSE:false;}

bool make_dosbox_borderless_4x3(std::string& error){
    HWND h=find_dosbox();
    if(!h || !IsWindow(h)){ error="DOSBox window not found"; return false; }

    HMONITOR mon=MonitorFromWindow(h,MONITOR_DEFAULTTOPRIMARY);
    MONITORINFO mi{};mi.cbSize=sizeof(mi);
    if(!GetMonitorInfoW(mon,&mi)){ error="GetMonitorInfo failed: "+std::to_string(GetLastError()); return false; }

    const int mw=(int)(mi.rcMonitor.right-mi.rcMonitor.left);
    const int mh=(int)(mi.rcMonitor.bottom-mi.rcMonitor.top);
    if(mw<=0 || mh<=0){ error="Invalid monitor size"; return false; }

    // Largest centered 4:3 rectangle that fits the monitor. On a 1920x1080
    // display this becomes 1440x1080, preserving DSJ's original geometry.
    int tw=mw;
    int th=(int)((int64_t)tw*3/4);
    if(th>mh){ th=mh; tw=(int)((int64_t)th*4/3); }
    const int x=mi.rcMonitor.left+(mw-tw)/2;
    const int y=mi.rcMonitor.top +(mh-th)/2;

    LONG_PTR style=GetWindowLongPtrW(h,GWL_STYLE);
    style &= ~(WS_CAPTION|WS_THICKFRAME|WS_MINIMIZEBOX|WS_MAXIMIZEBOX|WS_SYSMENU);
    style |= WS_POPUP|WS_VISIBLE;
    SetWindowLongPtrW(h,GWL_STYLE,style);

    LONG_PTR ex=GetWindowLongPtrW(h,GWL_EXSTYLE);
    ex &= ~(WS_EX_DLGMODALFRAME|WS_EX_CLIENTEDGE|WS_EX_STATICEDGE|WS_EX_WINDOWEDGE);
    SetWindowLongPtrW(h,GWL_EXSTYLE,ex);

    if(!SetWindowPos(h,HWND_TOP,x,y,tw,th,SWP_FRAMECHANGED|SWP_SHOWWINDOW)){
        error="SetWindowPos(borderless DOSBox) failed: "+std::to_string(GetLastError());
        return false;
    }
    force_focus(h);
    error.clear();
    return true;
}

static constexpr ULONG_PTR REMOTE_MOUSE_TAG=(ULONG_PTR)0x44534A4E45544D53ull;
struct LocalMouseGuard::Impl{
    std::atomic<bool> run{false};
    std::atomic<bool> blocked{false};
    std::thread th;
    HHOOK hook=nullptr;
    HANDLE ready=nullptr;
    std::string error;
};
static std::atomic<bool>* g_blocked=nullptr;
static LRESULT CALLBACK mouse_hook(int code,WPARAM wp,LPARAM lp){
    if(code>=0&&g_blocked&&g_blocked->load()){
        auto* m=reinterpret_cast<MSLLHOOKSTRUCT*>(lp);
        const bool ours=(m && m->dwExtraInfo==REMOTE_MOUSE_TAG);
        // While a remote player is active, ONLY our tagged synthetic mouse is
        // allowed through. Physical PC1 input (and unrelated injected input) is
        // swallowed before DOSBox/SDL receives it.
        if(!ours){
            switch(wp){
                case WM_MOUSEMOVE:case WM_LBUTTONDOWN:case WM_LBUTTONUP:
                case WM_RBUTTONDOWN:case WM_RBUTTONUP:case WM_MBUTTONDOWN:
                case WM_MBUTTONUP:case WM_MOUSEWHEEL:case WM_MOUSEHWHEEL:
                    return 1;
            }
        }
    }
    return CallNextHookEx(nullptr,code,wp,lp);
}
bool LocalMouseGuard::start(std::string& error){
    if(p_){error="Mouse guard already running";return false;}
    p_=new Impl;p_->run=true;p_->ready=CreateEventW(nullptr,TRUE,FALSE,nullptr);
    p_->th=std::thread([this]{
        g_blocked=&p_->blocked;
        p_->hook=SetWindowsHookExW(WH_MOUSE_LL,mouse_hook,GetModuleHandleW(nullptr),0);
        if(!p_->hook)p_->error="SetWindowsHookEx(WH_MOUSE_LL) failed: "+std::to_string(GetLastError());
        SetEvent(p_->ready);
        MSG msg{};
        while(p_->run){
            while(PeekMessageW(&msg,nullptr,0,0,PM_REMOVE)){TranslateMessage(&msg);DispatchMessageW(&msg);}
            std::this_thread::sleep_for(std::chrono::milliseconds(5));
        }
        if(p_->hook){UnhookWindowsHookEx(p_->hook);p_->hook=nullptr;}
        g_blocked=nullptr;
    });
    WaitForSingleObject(p_->ready,3000);
    if(!p_->error.empty()){error=p_->error;stop();return false;}
    error.clear();return true;
}
void LocalMouseGuard::set_blocked(bool b){if(p_)p_->blocked=b;}
bool LocalMouseGuard::blocked()const{return p_&&p_->blocked.load();}
void LocalMouseGuard::stop(){
    if(!p_)return;p_->run=false;
    if(p_->th.joinable())p_->th.join();
    if(p_->ready)CloseHandle(p_->ready);
    delete p_;p_=nullptr;
}

static WPARAM mouse_wparam(uint32_t buttons){
    WPARAM w=0;
    if(buttons&1u)w|=MK_LBUTTON;
    if(buttons&2u)w|=MK_RBUTTON;
    if(buttons&4u)w|=MK_MBUTTON;
    return w;
}

static bool cached_client_size(HWND h,int& cw,int& ch){
    static HWND cached_h=nullptr;
    static int cached_w=0,cached_hgt=0;
    static ULONGLONG last_refresh=0;
    const ULONGLONG now=GetTickCount64();
    if(h!=cached_h || cached_w<=0 || cached_hgt<=0 || now-last_refresh>=250){
        RECT rc{};
        if(!GetClientRect(h,&rc)){
            invalidate_cached_dosbox(h);
            return false;
        }
        cached_h=h;
        cached_w=std::max<int>(1,(int)(rc.right-rc.left));
        cached_hgt=std::max<int>(1,(int)(rc.bottom-rc.top));
        last_refresh=now;
    }
    cw=cached_w;
    ch=cached_hgt;
    return true;
}

bool inject_mouse_absolute_to_dosbox(int x,int y,uint32_t buttons,uint32_t& applied){
    HWND h=find_dosbox();if(!h)return false;
    int cw=0,ch=0;if(!cached_client_size(h,cw,ch))return false;
    x=std::clamp<int>(x,0,cw-1);
    y=std::clamp<int>(y,0,ch-1);
    const LPARAM pos=MAKELPARAM((WORD)x,(WORD)y);

    const uint32_t changed=buttons^applied;
    uint32_t state=applied;
    auto send_transition=[&](uint32_t bit,UINT down_msg,UINT up_msg){
        if(!(changed&bit))return;
        if(buttons&bit){
            state|=bit;
            PostMessageW(h,down_msg,mouse_wparam(state),pos);
        }else{
            state&=~bit;
            PostMessageW(h,up_msg,mouse_wparam(state),pos);
        }
    };
    send_transition(1u,WM_LBUTTONDOWN,WM_LBUTTONUP);
    send_transition(2u,WM_RBUTTONDOWN,WM_RBUTTONUP);
    send_transition(4u,WM_MBUTTONDOWN,WM_MBUTTONUP);
    PostMessageW(h,WM_MOUSEMOVE,mouse_wparam(buttons),pos);
    applied=buttons;
    return true;
}

bool inject_mouse_delta_to_dosbox(int dx,int dy,uint32_t buttons,int& vx,int& vy,uint32_t& applied){
    HWND h=find_dosbox();if(!h)return false;
    int cw=0,ch=0;if(!cached_client_size(h,cw,ch))return false;
    if(vx<0||vy<0){vx=cw/2;vy=ch/2;}
    vx=std::clamp<int>(vx+dx,0,cw-1);
    vy=std::clamp<int>(vy+dy,0,ch-1);
    return inject_mouse_absolute_to_dosbox(vx,vy,buttons,applied);
}

bool inject_remote_mouse_sendinput(int dx,int dy,uint32_t buttons,uint32_t& applied){
    HWND h=find_dosbox();
    if(!h || !IsWindow(h)) return false;

    INPUT in[8]{};
    UINT n=0;
    auto add_mouse=[&](DWORD flags,LONG mx=0,LONG my=0){
        INPUT &e=in[n++];
        e.type=INPUT_MOUSE;
        e.mi.dx=mx;
        e.mi.dy=my;
        e.mi.mouseData=0;
        e.mi.dwFlags=flags;
        e.mi.time=0;
        e.mi.dwExtraInfo=REMOTE_MOUSE_TAG;
    };

    // Relative movement goes through the same Windows -> SDL -> DOSBox path as
    // a real mouse. This avoids the old WM_MOUSEMOVE/client-coordinate router.
    if(dx || dy) add_mouse(MOUSEEVENTF_MOVE,(LONG)dx,(LONG)dy);

    const uint32_t changed=buttons^applied;
    auto edge=[&](uint32_t bit,DWORD down,DWORD up){
        if(changed&bit) add_mouse((buttons&bit)?down:up);
    };
    edge(1u,MOUSEEVENTF_LEFTDOWN,MOUSEEVENTF_LEFTUP);
    edge(2u,MOUSEEVENTF_RIGHTDOWN,MOUSEEVENTF_RIGHTUP);
    edge(4u,MOUSEEVENTF_MIDDLEDOWN,MOUSEEVENTF_MIDDLEUP);

    if(n){
        const UINT sent=SendInput(n,in,sizeof(INPUT));
        if(sent!=n) return false;
    }
    applied=buttons;
    return true;
}

#else
bool dosbox_window_exists(){return false;}bool focus_dosbox_window(){return false;}bool close_dosbox_window(){return false;}bool make_dosbox_borderless_4x3(std::string& error){error="Windows only";return false;}
struct LocalMouseGuard::Impl{};
bool LocalMouseGuard::start(std::string& error){error="Windows only";return false;}void LocalMouseGuard::set_blocked(bool){}bool LocalMouseGuard::blocked()const{return false;}void LocalMouseGuard::stop(){}
bool inject_mouse_absolute_to_dosbox(int,int,uint32_t,uint32_t&){return false;}
bool inject_mouse_delta_to_dosbox(int,int,uint32_t,int&,int&,uint32_t&){return false;}
bool inject_remote_mouse_sendinput(int,int,uint32_t,uint32_t&){return false;}
#endif
