#include "win_input.h"
#ifdef _WIN32
#include <windows.h>
#include <utility>
#include <algorithm>
static HHOOK g_hook=nullptr; static KeyCallback g_cb;
static LRESULT CALLBACK hook_proc(int code,WPARAM wp,LPARAM lp){
    if(code==HC_ACTION&&g_cb){
        auto*k=(KBDLLHOOKSTRUCT*)lp;
        if(k->flags&LLKHF_INJECTED) return CallNextHookEx(g_hook,code,wp,lp);
        bool d=(wp==WM_KEYDOWN||wp==WM_SYSKEYDOWN),u=(wp==WM_KEYUP||wp==WM_SYSKEYUP);
        if(d||u){
            if(g_cb((uint16_t)k->vkCode,(uint16_t)k->scanCode,d)) return 1;
        }
    }
    return CallNextHookEx(g_hook,code,wp,lp);
}
bool start_keyboard_capture(KeyCallback cb){g_cb=std::move(cb);g_hook=SetWindowsHookExW(WH_KEYBOARD_LL,hook_proc,GetModuleHandleW(nullptr),0);return g_hook!=nullptr;}
void stop_keyboard_capture(){if(g_hook){UnhookWindowsHookEx(g_hook);g_hook=nullptr;}}

static BOOL CALLBACK enum_cb(HWND h,LPARAM p){
    auto*out=(HWND*)p;wchar_t t[512]{};GetWindowTextW(h,t,512);std::wstring s=t;
    if(IsWindowVisible(h)&&s.find(L"DOSBox")!=std::wstring::npos){*out=h;return FALSE;}return TRUE;
}
static HWND find_dosbox(){HWND h=nullptr;EnumWindows(enum_cb,(LPARAM)&h);return h;}
static bool force_focus_dosbox(HWND h){
    if(!h || !IsWindow(h)) return false;
    if(IsIconic(h)) ShowWindow(h,SW_RESTORE);
    ShowWindow(h,SW_SHOW);
    HWND fg=GetForegroundWindow();
    DWORD curTid=GetCurrentThreadId();
    DWORD fgTid=fg?GetWindowThreadProcessId(fg,nullptr):0;
    DWORD dosTid=GetWindowThreadProcessId(h,nullptr);
    bool a1=false,a2=false;
    if(fgTid && fgTid!=curTid) a1=AttachThreadInput(curTid,fgTid,TRUE)!=FALSE;
    if(dosTid && dosTid!=curTid) a2=AttachThreadInput(curTid,dosTid,TRUE)!=FALSE;
    BringWindowToTop(h);SetForegroundWindow(h);SetActiveWindow(h);SetFocus(h);
    if(a2) AttachThreadInput(curTid,dosTid,FALSE);
    if(a1) AttachThreadInput(curTid,fgTid,FALSE);
    return GetForegroundWindow()==h || GetFocus()==h;
}
bool dosbox_window_exists(){return find_dosbox()!=nullptr;}
bool focus_dosbox_window(){HWND h=find_dosbox();return h?force_focus_dosbox(h):false;}
bool close_dosbox_window(){HWND h=find_dosbox();if(!h)return false;return PostMessageW(h,WM_CLOSE,0,0)!=FALSE;}

bool make_dosbox_borderless_4x3(std::string& error){
    HWND h=find_dosbox();
    if(!h || !IsWindow(h)){error="DOSBox window not found";return false;}
    HMONITOR mon=MonitorFromWindow(h,MONITOR_DEFAULTTOPRIMARY);
    MONITORINFO mi{};mi.cbSize=sizeof(mi);
    if(!GetMonitorInfoW(mon,&mi)){error="GetMonitorInfo failed: "+std::to_string(GetLastError());return false;}
    const int mw=(int)(mi.rcMonitor.right-mi.rcMonitor.left);
    const int mh=(int)(mi.rcMonitor.bottom-mi.rcMonitor.top);
    if(mw<=0 || mh<=0){error="Invalid monitor size";return false;}
    int tw=mw;
    int th=(int)((long long)tw*3/4);
    if(th>mh){th=mh;tw=(int)((long long)th*4/3);}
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
        error="SetWindowPos(borderless DOSBox) failed: "+std::to_string(GetLastError());return false;
    }
    force_focus_dosbox(h);
    error.clear();
    return true;
}

static bool send_window_key(HWND h,uint16_t vk,bool down){
    if(!h || !IsWindow(h)) return false;
    UINT scan=MapVirtualKeyW(vk,MAPVK_VK_TO_VSC);
    bool extended=(vk==VK_LEFT||vk==VK_RIGHT||vk==VK_UP||vk==VK_DOWN||vk==VK_INSERT||vk==VK_DELETE||vk==VK_HOME||vk==VK_END||vk==VK_PRIOR||vk==VK_NEXT);
    LPARAM lp=1 | ((LPARAM)(scan & 0xff) << 16);
    if(extended) lp|=(1L<<24);
    UINT msg=down?WM_KEYDOWN:WM_KEYUP;
    if(!down) lp|=(1L<<30)|(1L<<31);
    DWORD_PTR result=0;
    return SendMessageTimeoutW(h,msg,(WPARAM)vk,lp,SMTO_ABORTIFHUNG|SMTO_BLOCK,100,&result)!=0;
}

bool inject_scancode_to_dosbox(uint16_t scan,bool down,bool extended){
    HWND h=find_dosbox();if(!h)return false;
    force_focus_dosbox(h);
    INPUT in{};in.type=INPUT_KEYBOARD;in.ki.wVk=0;in.ki.wScan=(WORD)scan;
    in.ki.dwFlags=KEYEVENTF_SCANCODE;
    if(extended)in.ki.dwFlags|=KEYEVENTF_EXTENDEDKEY;
    if(!down)in.ki.dwFlags|=KEYEVENTF_KEYUP;
    return SendInput(1,&in,sizeof(in))==1;
}

bool inject_vk_to_dosbox(uint16_t vk,bool down){
    HWND h=find_dosbox();if(!h)return false;
    force_focus_dosbox(h);
    INPUT in{};in.type=INPUT_KEYBOARD;in.ki.wVk=vk;in.ki.wScan=(WORD)MapVirtualKeyW(vk,MAPVK_VK_TO_VSC);
    if(vk==VK_LEFT||vk==VK_RIGHT||vk==VK_UP||vk==VK_DOWN)in.ki.dwFlags|=KEYEVENTF_EXTENDEDKEY;
    if(!down)in.ki.dwFlags|=KEYEVENTF_KEYUP;
    if(SendInput(1,&in,sizeof(in))==1)return true;
    return send_window_key(h,vk,down);
}

static WPARAM mouse_wparam(uint32_t buttons){
    WPARAM w=0;
    if(buttons&1u)w|=MK_LBUTTON;
    if(buttons&2u)w|=MK_RBUTTON;
    if(buttons&4u)w|=MK_MBUTTON;
    return w;
}

bool inject_mouse_absolute_to_dosbox(int x,int y,uint32_t buttons){
    static uint32_t applied_buttons=0;
    HWND h=find_dosbox();
    if(!h || !IsWindow(h)) return false;
    RECT rc{};
    if(!GetClientRect(h,&rc)) return false;
    const int cw=std::max<int>(1,(int)(rc.right-rc.left));
    const int ch=std::max<int>(1,(int)(rc.bottom-rc.top));
    x=std::clamp<int>(x,0,cw-1);
    y=std::clamp<int>(y,0,ch-1);
    const LPARAM pos=MAKELPARAM((WORD)x,(WORD)y);

    const uint32_t changed=buttons^applied_buttons;
    uint32_t state=applied_buttons;
    auto edge=[&](uint32_t bit,UINT down_msg,UINT up_msg){
        if(!(changed&bit)) return;
        if(buttons&bit){
            state|=bit;
            PostMessageW(h,down_msg,mouse_wparam(state),pos);
        }else{
            state&=~bit;
            PostMessageW(h,up_msg,mouse_wparam(state),pos);
        }
    };
    edge(1u,WM_LBUTTONDOWN,WM_LBUTTONUP);
    edge(2u,WM_RBUTTONDOWN,WM_RBUTTONUP);
    edge(4u,WM_MBUTTONDOWN,WM_MBUTTONUP);
    PostMessageW(h,WM_MOUSEMOVE,mouse_wparam(buttons),pos);
    applied_buttons=buttons;
    return true;
}
#else
bool start_keyboard_capture(KeyCallback){return false;} void stop_keyboard_capture(){}
bool inject_scancode_to_dosbox(uint16_t,bool,bool){return false;} bool inject_vk_to_dosbox(uint16_t,bool){return false;}
bool inject_mouse_absolute_to_dosbox(int,int,uint32_t){return false;}
bool dosbox_window_exists(){return false;} bool focus_dosbox_window(){return false;} bool close_dosbox_window(){return false;} bool make_dosbox_borderless_4x3(std::string& error){error="Windows only";return false;}
#endif
