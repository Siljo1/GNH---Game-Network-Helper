#include "win_input.h"
#ifdef _WIN32
#include <windows.h>
#include <array>
#include <mutex>
#include <utility>
static HHOOK g_hook=nullptr; static KeyCallback g_cb;
static LRESULT CALLBACK hook_proc(int code,WPARAM wp,LPARAM lp){
    if(code==HC_ACTION&&g_cb){
        auto*k=(KBDLLHOOKSTRUCT*)lp;
        if(k->flags&LLKHF_INJECTED) return CallNextHookEx(g_hook,code,wp,lp);
        bool d=(wp==WM_KEYDOWN||wp==WM_SYSKEYDOWN),u=(wp==WM_KEYUP||wp==WM_SYSKEYUP);
        if(d||u){
            uint16_t vk=(uint16_t)k->vkCode;
            // Only suppress a key when the caller explicitly consumes it.
            // Previous builds kept global key state for every key and could
            // swallow unmatched/repeated ENTER events even though HOST wanted
            // ENTER to pass through untouched to SDL/DOSBox.
            if(g_cb(vk,d)) return 1;
        }
    }
    return CallNextHookEx(g_hook,code,wp,lp);
}
bool start_keyboard_capture(KeyCallback cb){g_cb=std::move(cb);g_hook=SetWindowsHookExW(WH_KEYBOARD_LL,hook_proc,GetModuleHandleW(nullptr),0);return g_hook!=nullptr;}
void stop_keyboard_capture(){if(g_hook){UnhookWindowsHookEx(g_hook);g_hook=nullptr;}}
static BOOL CALLBACK enum_cb(HWND h,LPARAM p){auto*out=(HWND*)p;wchar_t t[512]{};GetWindowTextW(h,t,512);std::wstring s=t;if(IsWindowVisible(h)&&s.find(L"DOSBox")!=std::wstring::npos){*out=h;return FALSE;}return TRUE;}
static HWND find_dosbox(){HWND h=nullptr;EnumWindows(enum_cb,(LPARAM)&h);return h;}
static bool force_focus_dosbox(HWND h);
bool dosbox_window_exists(){return find_dosbox()!=nullptr;}
bool focus_dosbox_window(){ HWND h=find_dosbox(); return h?force_focus_dosbox(h):false; }
bool close_dosbox_window(){ HWND h=find_dosbox(); if(!h) return false; return PostMessageW(h,WM_CLOSE,0,0)!=FALSE; }
static HWND g_last_borderless_hwnd=nullptr;
static bool apply_borderless(HWND h,bool focus,bool& changed,std::string& error){
    if(!h){error="DOSBox window not found";return false;}
    if(IsIconic(h)) ShowWindow(h,SW_RESTORE);

    HMONITOR mon=MonitorFromWindow(h,MONITOR_DEFAULTTONEAREST);
    MONITORINFO mi{};mi.cbSize=sizeof(mi);
    if(!GetMonitorInfoW(mon,&mi)){error="GetMonitorInfo failed: "+std::to_string(GetLastError());return false;}

    const LONG_PTR remove_style=(WS_CAPTION|WS_THICKFRAME|WS_MINIMIZEBOX|WS_MAXIMIZEBOX|WS_SYSMENU);
    LONG_PTR style=GetWindowLongPtrW(h,GWL_STYLE);
    LONG_PTR desired=(style & ~remove_style) | WS_POPUP | WS_VISIBLE;

    LONG_PTR ex=GetWindowLongPtrW(h,GWL_EXSTYLE);
    LONG_PTR desired_ex=ex & ~(WS_EX_DLGMODALFRAME|WS_EX_CLIENTEDGE|WS_EX_STATICEDGE|WS_EX_WINDOWEDGE);

    RECT r{}; GetWindowRect(h,&r);
    const int mw=mi.rcMonitor.right-mi.rcMonitor.left;
    const int mh=mi.rcMonitor.bottom-mi.rcMonitor.top;
    int w=mw;
    int hh=(int)((long long)w*3/4);
    if(hh>mh){hh=mh;w=(int)((long long)hh*4/3);}
    const int x=mi.rcMonitor.left+(mw-w)/2;
    const int y=mi.rcMonitor.top +(mh-hh)/2;
    bool rect_bad=(r.left!=x || r.top!=y || (r.right-r.left)!=w || (r.bottom-r.top)!=hh);
    bool recreated=(h!=g_last_borderless_hwnd);
    bool style_bad=(style!=desired) || (ex!=desired_ex);
    changed=recreated||style_bad||rect_bad;

    if(style_bad){
        SetLastError(0);
        if(SetWindowLongPtrW(h,GWL_STYLE,desired)==0 && GetLastError()!=0){
            error="SetWindowLongPtr(GWL_STYLE) failed: "+std::to_string(GetLastError());return false;
        }
        SetLastError(0);
        if(SetWindowLongPtrW(h,GWL_EXSTYLE,desired_ex)==0 && GetLastError()!=0){
            error="SetWindowLongPtr(GWL_EXSTYLE) failed: "+std::to_string(GetLastError());return false;
        }
    }
    if(changed){
        if(!SetWindowPos(h,HWND_TOP,x,y,w,hh,SWP_FRAMECHANGED|SWP_SHOWWINDOW|SWP_NOACTIVATE)){
            error="SetWindowPos failed: "+std::to_string(GetLastError());return false;
        }
        ShowWindow(h,SW_SHOW);
    }
    if(focus && (recreated || GetForegroundWindow()!=h)){
        // Best effort: the process may briefly recreate its SDL window during a mode switch.
        ShowWindow(h,SW_SHOW);
        SetForegroundWindow(h);
        BringWindowToTop(h);
    }
    g_last_borderless_hwnd=h;
    error.clear();
    return true;
}
bool make_dosbox_borderless_fullscreen(std::string& error){
    bool changed=false;
    return apply_borderless(find_dosbox(),true,changed,error);
}
bool maintain_dosbox_borderless_fullscreen(bool focus_if_recreated,bool& changed,std::string& error){
    HWND h=find_dosbox();
    if(!h){changed=false;error="DOSBox window not found";return false;}
    bool recreated=(h!=g_last_borderless_hwnd);
    return apply_borderless(h,focus_if_recreated && recreated,changed,error);
}
static bool force_focus_dosbox(HWND h){
    if(!h || !IsWindow(h)) return false;
    if(IsIconic(h)) ShowWindow(h,SW_RESTORE);
    ShowWindow(h,SW_SHOW);

    // SetForegroundWindow alone is often rejected when the presenter/console owns
    // the foreground. Temporarily attach the input queues so SetFocus can be
    // applied to the real SDL/DOSBox window while keeping the real borderless DOSBox window focused.
    HWND fg=GetForegroundWindow();
    DWORD curTid=GetCurrentThreadId();
    DWORD fgTid=fg?GetWindowThreadProcessId(fg,nullptr):0;
    DWORD dosTid=GetWindowThreadProcessId(h,nullptr);
    bool a1=false,a2=false;
    if(fgTid && fgTid!=curTid) a1=AttachThreadInput(curTid,fgTid,TRUE)!=FALSE;
    if(dosTid && dosTid!=curTid) a2=AttachThreadInput(curTid,dosTid,TRUE)!=FALSE;

    BringWindowToTop(h);
    SetForegroundWindow(h);
    SetActiveWindow(h);
    SetFocus(h);

    if(a2) AttachThreadInput(curTid,dosTid,FALSE);
    if(a1) AttachThreadInput(curTid,fgTid,FALSE);
    return GetForegroundWindow()==h || GetFocus()==h;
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
    LRESULT ok=SendMessageTimeoutW(h,msg,(WPARAM)vk,lp,SMTO_ABORTIFHUNG|SMTO_BLOCK,100,&result);
    return ok!=0;
}

bool inject_key_to_dosbox(uint16_t vk,bool down){
    HWND h=find_dosbox();
    if(!h)return false;

    // Remote controls must enter SDL through the normal keyboard input path.
    // SendMessage can return success even when old SDL/DOSBox ignores the
    // synthetic WM_KEYDOWN/WM_KEYUP message, which produced misleading
    // "inject=OK" logs while PC3 controls did nothing. Keep the real borderless DOSBox window foreground and use SendInput first.
    force_focus_dosbox(h);
    INPUT in{};
    in.type=INPUT_KEYBOARD;
    in.ki.wVk=vk;
    in.ki.wScan=(WORD)MapVirtualKeyW(vk,MAPVK_VK_TO_VSC);
    if(vk==VK_LEFT||vk==VK_RIGHT||vk==VK_UP||vk==VK_DOWN)
        in.ki.dwFlags|=KEYEVENTF_EXTENDEDKEY;
    if(!down) in.ki.dwFlags|=KEYEVENTF_KEYUP;
    if(SendInput(1,&in,sizeof(in))==1) return true;

    // Last-resort fallback only. Some Windows configurations can reject
    // SendInput (for example across integrity levels), so retain the direct
    // window message path rather than dropping the input completely.
    return send_window_key(h,vk,down);
}

bool is_game_control_key(uint16_t vk){return vk==VK_UP||vk==VK_DOWN||vk==VK_LEFT||vk==VK_RIGHT||vk==VK_RSHIFT||vk==VK_OEM_MINUS||vk==VK_OEM_2||vk==VK_OEM_PERIOD;}
uint16_t map_control_to_hidden_joystick_key(uint16_t vk){switch(vk){case VK_UP:return 'I';case VK_LEFT:return 'J';case VK_DOWN:return 'K';case VK_RIGHT:return 'L';case VK_RSHIFT:return 'N';case VK_OEM_MINUS:case VK_OEM_2:return 'M';case VK_OEM_PERIOD:return 'O';default:return vk;}}
#else
bool start_keyboard_capture(KeyCallback){return false;} void stop_keyboard_capture(){} bool is_game_control_key(uint16_t){return false;} uint16_t map_control_to_hidden_joystick_key(uint16_t v){return v;} bool inject_key_to_dosbox(uint16_t,bool){return false;} bool dosbox_window_exists(){return false;} bool focus_dosbox_window(){return false;} bool close_dosbox_window(){return false;} bool make_dosbox_borderless_fullscreen(std::string& error){error="Windows only";return false;} bool maintain_dosbox_borderless_fullscreen(bool,bool& changed,std::string& error){changed=false;error="Windows only";return false;}
#endif
