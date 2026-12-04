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
 std::ofstream file;
 std::unique_ptr<TeeBuf> outbuf,errbuf;
 std::streambuf *oldout=nullptr,*olderr=nullptr;
 bool start(const std::string& role){
  if(const char* setting=std::getenv("GNH_NETPLAY_LOGS");setting && std::strcmp(setting,"0")==0)return true;
   char exe[MAX_PATH]{}; GetModuleFileNameA(nullptr,exe,MAX_PATH);
   std::string path=exe; auto pos=path.find_last_of("\\/");
   if(pos!=std::string::npos) path.resize(pos+1); else path.clear();
   path += "fifaclassic-netplay-"+role+".log";
   file.open(path,std::ios::out|std::ios::trunc);
   if(!file) return false;
   oldout=std::cout.rdbuf(); olderr=std::cerr.rdbuf();
   outbuf=std::make_unique<TeeBuf>(oldout,file.rdbuf(),log_mutex);
   errbuf=std::make_unique<TeeBuf>(olderr,file.rdbuf(),log_mutex);
   std::cout.rdbuf(outbuf.get()); std::cerr.rdbuf(errbuf.get());
   std::cout<<"Log file: "<<path<<"\n";
   return true;
 }
 ~FileLogTee(){if(outbuf)outbuf->pubsync();if(errbuf)errbuf->pubsync();
   if(oldout) std::cout.rdbuf(oldout);
   if(olderr) std::cerr.rdbuf(olderr);
 }
};
#endif

static void usage(){
 std::cout<<"FIFAClassic Netplay 2.6.3 - native borderless + low-latency video\n\n"
 <<"HOST (PC1 - runs the only FIFA instance):\n"
 <<"  fifaclassic-netplay.exe host <input-port> <dosbox.exe> <game-dir> <fifa.conf> <fifa.bat>\n\n"
 <<"JOIN (PC3 - viewer + controller only):\n"
 <<"  fifaclassic-netplay.exe join <host-ip> <input-port>\n\n"
 <<"Video uses TCP input-port+1. Example: input 27960 -> video 27961.\n"
 <<"PC1 uses the real centered borderless 4:3 DOSBox window; no DWM presenter.\n"
 <<"JOIN controls: arrows + 1 + 2 = remote joystick. ENTER is also forwarded. CTRL+F9 closes the host DOSBox. ESC closes viewer. Viewer aspect-fits the full 4:3 frame into the monitor without cropping.\n";
}

int main(int argc,char**argv){
 if(argc<2){usage();return 0;}
 std::string cmd=argv[1];
#ifdef _WIN32
 FileLogTee logtee;
 logtee.start(cmd=="host"?"host":(cmd=="join"?"join":"run"));
#endif
 if(cmd=="host"){
   if(argc<7){usage();return 1;}
   uint16_t inport=(uint16_t)std::stoi(argv[2]),vport=(uint16_t)(inport+1);
   std::string err;
   if(!validate_original_game(argv[4],err)){std::cerr<<"ERROR: "<<err<<"\n";return 1;}

#ifdef _WIN32
   const char* quickGuide =
      "FIFA CLASSIC - NETPLAY SETUP\n\n"
      "1. CONTROLLER SETTINGS\n"
      "   Before playing, open FIFA's controller settings and select:\n"
      "   Player 1 = Keyboard\n"
      "   Player 2 = Joystick / Gamepad\n\n"
      "2. GAMEPLAY CONTROLS - SAME PHYSICAL KEYS ON BOTH PCs\n"
      "   Arrow keys = Move\n"
      "   1          = Action button 1\n"
      "   2          = Action button 2\n\n"
      "PC1 controls Player 1 with the keyboard.\n"
      "PC3 uses the same Arrow + 1 + 2 keys; netplay translates them\n"
      "automatically to Player 2's virtual gamepad.\n\n"
      "Press OK to start FIFA.";
   MessageBoxA(nullptr, quickGuide, "FIFA Classic Netplay - Quick Setup",
               MB_OK | MB_ICONINFORMATION | MB_TOPMOST | MB_SETFOREGROUND);
#endif

   LaunchOptions lo{argv[3],argv[4],argv[5],argv[6],false,true,true,true};
   if(!launch_dosbox_fifa(lo,err)){std::cerr<<"ERROR: "<<err<<"\n";return 1;}
   std::cout<<"HOST mode: one authoritative FIFA instance only.\nWaiting for DOSBox...\n";
   for(int i=0;i<100&&!dosbox_window_exists();++i)std::this_thread::sleep_for(std::chrono::milliseconds(100));
   if(!dosbox_window_exists()){
      std::cerr<<"ERROR: DOSBox window not found.\n";
      return 1;
   }

   if(!make_dosbox_borderless_fullscreen(err)){
      std::cerr<<"ERROR: could not make DOSBox centered borderless 4:3: "<<err<<"\n";
      return 1;
   }
   std::cout<<"[DISPLAY] Real DOSBox window is centered borderless 4:3; DWM presenter is disabled.\n";

   std::atomic<uint32_t>remote_mask{0};
   uint32_t applied=0;
   bool remote_close_latched=false;
   std::atomic<bool> remote_exit_requested{false};
   std::atomic<bool> close_console_on_exit{false};
   auto apply=[&](uint32_t m){
      const bool remote_close=((m&B_CTRL)!=0)&&((m&B_F9)!=0);
      if(remote_close && !remote_close_latched){
         std::cout<<"[REMOTE] CTRL+F9 -> closing DOSBox and netplay console.\n";
         close_dosbox_window();
         close_console_on_exit.store(true);
         remote_exit_requested.store(true);
      }
      remote_close_latched=remote_close;
      struct K{uint32_t b;uint16_t vk;};
      K ks[]={{B_UP,'I'},{B_DOWN,'K'},{B_LEFT,'J'},{B_RIGHT,'L'},{B_1,'N'},{B_2,'M'},{B_ENTER,VK_RETURN}};
      for(auto&k:ks){
         bool was=(applied&k.b)!=0,now=(m&k.b)!=0;
         if(was!=now){
            bool ok=inject_key_to_dosbox(k.vk,now);
            std::cout<<"[REMOTE] vk="<<k.vk<<" "<<(now?"DOWN":"UP")<<" inject="<<(ok?"OK":"FAIL")<<" (SendInput-first)\n";
         }
      }
      applied=m;
   };

   RemoteInputHost ri;
   if(!ri.start(inport,[&](uint32_t m){remote_mask=m;apply(m);})){std::cerr<<"Could not start UDP input server.\n";return 1;}
   VideoHost vh;
   if(!vh.start(vport)){std::cerr<<"Could not start video server.\n";return 1;}
   std::cout<<"Input UDP port "<<inport<<", video TCP port "<<vport<<".\n"
            <<"PC1 plays normally on the real DOSBox keyboard focus. PC3 is injected as DOSBox joystick via I/J/K/L/N/M.\n"
            <<"PC1 uses the real centered borderless 4:3 DOSBox window; native keyboard focus stays on DOSBox.\n"
            <<"Video is 640x480 lossless XOR-delta, latest-frame-only, up to 30 FPS. Press F12 to stop netplay.\n";

   // The wrapper console can steal keyboard focus from DOSBox.  Hide it once
   // startup is complete and let the host's physical keyboard (including ENTER)
   // go directly to SDL/DOSBox.  F10 toggles the console for diagnostics.
   HWND console=GetConsoleWindow();
   if(console) ShowWindow(console,SW_HIDE);
   focus_dosbox_window();

   // HOST deliberately installs NO global keyboard hook. Even a pass-through
   // WH_KEYBOARD_LL hook can perturb old SDL/DOSBox keyboard handling on some
   // systems. Poll only our two wrapper hotkeys so ENTER and all FIFA keys are
   // completely untouched physical input.
   bool f10_prev=false, f12_prev=false, close_prev=false;
   bool done=false;
   while(!done){
      const bool f10=(GetAsyncKeyState(VK_F10)&0x8000)!=0;
      const bool f12=(GetAsyncKeyState(VK_F12)&0x8000)!=0;
      const bool ctrl=((GetAsyncKeyState(VK_CONTROL)&0x8000)!=0);
      const bool f9=((GetAsyncKeyState(VK_F9)&0x8000)!=0);
      const bool close_chord=ctrl&&f9;
      if(close_chord && !close_prev){
         std::cout<<"[LOCAL] CTRL+F9 -> closing DOSBox and netplay console.\n";
         close_dosbox_window();
         close_console_on_exit.store(true);
         done=true;
      }
      if(remote_exit_requested.load()) done=true;
      if(f12 && !f12_prev) done=true;
      if(f10 && !f10_prev){
         HWND c=GetConsoleWindow();
         if(c){
            if(IsWindowVisible(c)){ ShowWindow(c,SW_HIDE); focus_dosbox_window(); }
            else { ShowWindow(c,SW_SHOW); SetForegroundWindow(c); }
         }
      }
      f10_prev=f10; f12_prev=f12; close_prev=close_chord;
      std::this_thread::sleep_for(std::chrono::milliseconds(20));
   }
   vh.stop();
   ri.stop();
   if(close_console_on_exit.load()){
      std::cout<<"[NETPLAY] Shutdown complete; closing console window.\n";
      std::cout.flush();
      std::cerr.flush();
      HWND c=GetConsoleWindow();
      if(c) PostMessageW(c,WM_CLOSE,0,0);
      std::this_thread::sleep_for(std::chrono::milliseconds(100));
   }
   return 0;
 }
 if(cmd=="join"){
   if(argc<4){usage();return 1;}
   std::string host=argv[2];
   uint16_t inport=(uint16_t)std::stoi(argv[3]),vport=(uint16_t)(inport+1);
   std::atomic<uint32_t>mask{0};
   RemoteInputJoin ri;
   if(!ri.start(host,inport)){std::cerr<<"Could not start remote input sender.\n";return 1;}
   if(!start_keyboard_capture([&](uint16_t vk,bool down)->bool{
      uint32_t b=vk_to_input_bit(vk);
      if(!b)return false;
      uint32_t m=mask.load();
      if(down)m|=b;else m&=~b;
      mask=m;ri.set_mask(m);return true;
   })){std::cerr<<"Could not install JOIN keyboard hook.\n";return 1;}
   std::cout<<"JOIN mode: no local FIFA is launched.\nConnecting video to "<<host<<":"<<vport<<" ...\n"
            <<"Controls: arrows + 1 + 2. ENTER is forwarded. CTRL+F9 closes the host DOSBox. ESC closes viewer.\n";
   VideoJoin v;
   int rc=v.run(host,vport);
   stop_keyboard_capture();ri.stop();return rc;
 }
 usage();return 1;
}
