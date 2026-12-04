#include "launcher.h"
#include "win_input.h"
#include "remote_input.h"
#include "video_stream.h"
#include <iostream>
#include <string>
#include <thread>
#include <chrono>
#include <atomic>
#include <fstream>
#include <streambuf>
#include <memory>
#ifdef _WIN32
#include <windows.h>
#endif

#ifdef _WIN32
#include "log_tee.h"
struct FileLogTee {
 std::mutex log_mutex;
 std::ofstream file;std::unique_ptr<TeeBuf> outbuf,errbuf;std::streambuf *oldout=nullptr,*olderr=nullptr;
 bool start(const std::string& role){
  if(const char* setting=std::getenv("GNH_NETPLAY_LOGS");setting && std::strcmp(setting,"0")==0)return true;char exe[MAX_PATH]{};GetModuleFileNameA(nullptr,exe,MAX_PATH);std::string path=exe;auto pos=path.find_last_of("\\/");if(pos!=std::string::npos)path.resize(pos+1);else path.clear();path+="international-tennis-netplay-"+role+".log";file.open(path,std::ios::out|std::ios::trunc);if(!file)return false;oldout=std::cout.rdbuf();olderr=std::cerr.rdbuf();outbuf=std::make_unique<TeeBuf>(oldout,file.rdbuf(),log_mutex);errbuf=std::make_unique<TeeBuf>(olderr,file.rdbuf(),log_mutex);std::cout.rdbuf(outbuf.get());std::cerr.rdbuf(errbuf.get());std::cout<<"Log file: "<<path<<"\n";return true;}
 ~FileLogTee(){if(outbuf)outbuf->pubsync();if(errbuf)errbuf->pubsync();if(oldout)std::cout.rdbuf(oldout);if(olderr)std::cerr.rdbuf(olderr);}
};
#endif

static void usage(){
 std::cout<<"International Tennis Netplay 0.6.2 - host authoritative\n\n"
 <<"HOST (PC1 - runs the only game instance):\n"
 <<"  international-tennis-netplay.exe host <input-port> <dosbox.exe> <game-dir> <tennis.conf> <tennis.bat>\n\n"
 <<"JOIN (PC3 - viewer + Player 2 controller):\n"
 <<"  international-tennis-netplay.exe join <host-ip> <input-port>\n\n"
 <<"Video uses TCP input-port+1.\n"
 <<"PC1: arrows + - + .  PC3 uses the SAME physical keys and netplay translates them to W/S/A/D + Y/X for Player 2.\n";
}

int main(int argc,char**argv){
 if(argc<2){usage();return 0;}
 std::string cmd=argv[1];
#ifdef _WIN32
 FileLogTee logtee;logtee.start(cmd=="host"?"host":(cmd=="join"?"join":"run"));
#endif
 if(cmd=="host"){
   if(argc<7){usage();return 1;}
   uint16_t inport=(uint16_t)std::stoi(argv[2]),vport=(uint16_t)(inport+1);
   std::string err;
   if(!validate_original_game(argv[4],err)){std::cerr<<"ERROR: "<<err<<"\n";return 1;}
#ifdef _WIN32
   const wchar_t* quickGuide =
      L"INTERNATIONAL TENNIS OPEN - NETPLAY GUIDE\n\n"
      L"PLAYER 1 - HOST PC\n"
      L"  Mouse      = Menus\n"
      L"  Arrow keys = Move\n"
      L"  -          = Action 1\n"
      L"  .          = Action 2\n\n"
      L"PLAYER 2 - REMOTE PC\n"
      L"  Use the SAME physical controls on the JOIN PC:\n"
      L"  Arrow keys + - + .\n\n"
      L"Netplay automatically translates Player 2 to:\n"
      L"  W / S / A / D = Move\n"
      L"  Y             = Action 1\n"
      L"  X             = Action 2\n\n"
      L"Only the HOST runs International Tennis Open.\n"
      L"CTRL+F9 closes the game and netplay on both PCs.\n\n"
      L"Press OK to start the game.";
   MessageBoxW(nullptr,quickGuide,L"International Tennis Open - Netplay Guide",MB_OK|MB_ICONINFORMATION|MB_TOPMOST|MB_SETFOREGROUND);
#endif

   LaunchOptions lo{argv[3],argv[4],argv[5],argv[6],true,true,true,false};
   if(!launch_dosbox_tennis(lo,err)){std::cerr<<"ERROR: "<<err<<"\n";return 1;}
   std::cout<<"HOST mode: one authoritative International Tennis Open instance only.\nWaiting for DOSBox...\n";
   for(int i=0;i<100&&!dosbox_window_exists();++i)std::this_thread::sleep_for(std::chrono::milliseconds(100));
   if(!dosbox_window_exists()){std::cerr<<"ERROR: DOSBox window not found.\n";return 1;}
   if(!make_dosbox_borderless_4x3(err)){std::cerr<<"ERROR: could not make DOSBox borderless 4:3: "<<err<<"\n";return 1;}
   std::cout<<"[DISPLAY] Real DOSBox window is centered borderless 4:3; DWM presenter is disabled, so PC1 mouse and keyboard stay native.\n";

   uint32_t applied=0;bool remote_close_latched=false;std::atomic<bool> remote_exit_requested{false};std::atomic<bool> close_console_on_exit{false};
   auto apply=[&](uint32_t m){
      const bool remote_close=((m&B_CTRL)!=0)&&((m&B_F9)!=0);
      if(remote_close&&!remote_close_latched){std::cout<<"[REMOTE] CTRL+F9 -> closing DOSBox and netplay.\n";close_dosbox_window();close_console_on_exit=true;remote_exit_requested=true;}
      remote_close_latched=remote_close;
      struct K{uint32_t bit;uint16_t vk;const char* name;};
      // Inject the logical Player 2 letters exactly as configured in the game.
      // This deliberately uses Windows virtual keys (not US physical scans),
      // so Y stays Y on the HOST's Slovenian/QWERTZ keyboard layout.
      K keys[]={{B_UP,'W',"W"},{B_DOWN,'S',"S"},{B_LEFT,'A',"A"},{B_RIGHT,'D',"D"},{B_ACTION1,'Y',"Y"},{B_ACTION2,'X',"X"}};
      for(auto&k:keys){bool was=(applied&k.bit)!=0,now=(m&k.bit)!=0;if(was!=now){bool ok=inject_vk_to_dosbox(k.vk,now);std::cout<<"[REMOTE] P2 "<<k.name<<" "<<(now?"DOWN":"UP")<<" inject="<<(ok?"OK":"FAIL")<<"\n";}}
      bool was_enter=(applied&B_ENTER)!=0,now_enter=(m&B_ENTER)!=0;
      if(was_enter!=now_enter){bool ok=inject_vk_to_dosbox(0x0D,now_enter);std::cout<<"[REMOTE] ENTER "<<(now_enter?"DOWN":"UP")<<" inject="<<(ok?"OK":"FAIL")<<"\n";}
      applied=m;
   };

   RemoteInputHost ri;if(!ri.start(inport,apply)){std::cerr<<"Could not start UDP input server.\n";return 1;}
   VideoHost vh;if(!vh.start(vport)){std::cerr<<"Could not start video server.\n";return 1;}
   std::cout<<"Input UDP port "<<inport<<", video TCP port "<<vport<<".\n"
            <<"PC1 Player 1: arrows + - + .\n"
            <<"PC3 uses the same physical controls (arrows + - + .); wrapper maps them to Player 2 W/S/A/D + Y/X.\n"
            <<"PC1 uses the real centered borderless 4:3 DOSBox window; no DWM presenter is used.\n"
            <<"PC1 mouse and keyboard go directly to DOSBox through its native SDL input path.\n"
            <<"F10 toggles the log console. F12 stops netplay. CTRL+F9 closes everything.\n";
#ifdef _WIN32
   HWND console=GetConsoleWindow();if(console)ShowWindow(console,SW_HIDE);focus_dosbox_window();
   bool f10_prev=false,f12_prev=false,close_prev=false;bool done=false;
   while(!done){
      bool f10=(GetAsyncKeyState(VK_F10)&0x8000)!=0;bool f12=(GetAsyncKeyState(VK_F12)&0x8000)!=0;bool ctrl=(GetAsyncKeyState(VK_CONTROL)&0x8000)!=0;bool f9=(GetAsyncKeyState(VK_F9)&0x8000)!=0;bool close_chord=ctrl&&f9;
      if(close_chord&&!close_prev){std::cout<<"[LOCAL] CTRL+F9 -> closing DOSBox and netplay.\n";close_dosbox_window();close_console_on_exit=true;done=true;}
      if(remote_exit_requested.load())done=true;if(f12&&!f12_prev)done=true;
      if(f10&&!f10_prev){HWND c=GetConsoleWindow();if(c){if(IsWindowVisible(c)){ShowWindow(c,SW_HIDE);focus_dosbox_window();}else{ShowWindow(c,SW_SHOW);SetForegroundWindow(c);}}}
      f10_prev=f10;f12_prev=f12;close_prev=close_chord;std::this_thread::sleep_for(std::chrono::milliseconds(20));
   }
#endif
   vh.stop();ri.stop();
#ifdef _WIN32
   if(close_console_on_exit.load()){std::cout<<"[NETPLAY] Shutdown complete; closing console window.\n";std::cout.flush();std::cerr.flush();HWND c=GetConsoleWindow();if(c)PostMessageW(c,WM_CLOSE,0,0);std::this_thread::sleep_for(std::chrono::milliseconds(100));}
#endif
   return 0;
 }
 if(cmd=="join"){
   if(argc<4){usage();return 1;}
   std::string host=argv[2];uint16_t inport=(uint16_t)std::stoi(argv[3]),vport=(uint16_t)(inport+1);std::atomic<uint32_t>mask{0};
   RemoteInputJoin ri;if(!ri.start(host,inport)){std::cerr<<"Could not start remote input sender.\n";return 1;}
   if(!start_keyboard_capture([&](uint16_t vk,uint16_t scan,bool down)->bool{
      uint32_t b=input_event_to_bit(vk,scan);if(!b)return false;uint32_t m=mask.load();if(down)m|=b;else m&=~b;mask=m;ri.set_mask(m);return true;
   })){std::cerr<<"Could not install JOIN keyboard hook.\n";return 1;}
   std::cout<<"JOIN mode: no local International Tennis Open is launched.\nConnecting video to "<<host<<":"<<vport<<" ...\n"
            <<"Player 2 controls: SAME physical keys as PC1 - arrows + - + .\n"
            <<"They are translated to W/S/A/D + Y/X on the HOST. ENTER is forwarded. CTRL+F9 closes host; ESC closes viewer.\n";
   VideoJoin v;int rc=v.run(host,vport);stop_keyboard_capture();ri.stop();return rc;
 }
 usage();return 1;
}
