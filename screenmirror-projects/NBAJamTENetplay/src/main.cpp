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
   path += "nbajamte-netplay-"+role+".log";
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
 std::cout<<"NBA Jam TE Netplay 1.8.3 - native borderless + optimized video\n\n"
 <<"HOST (PC1 - runs the only NBA Jam TE instance):\n"
 <<"  nbajamte-netplay.exe host <input-port> <dosbox.exe> <game-dir> <nba.conf> <nbajamte.bat>\n\n"
 <<"JOIN (PC3 - viewer + controller only):\n"
 <<"  nbajamte-netplay.exe join <host-ip> <input-port>\n\n"
 <<"PC1 keyboard: arrows, Right Shift, -, .\n"
 <<"PC2 keyboard in NBA Jam TE: W/A/S/D + B/N/M.\n"
 <<"PC3 uses arrows, Right Shift, -, . locally; the wrapper translates them to host W/A/S/D + B/N/M.\n"
 <<"Calibration-only virtual gamepad on PC1: J/L/I/K for Left/Right/Up/Down, O=FIRE.\n"
 <<"CONTROL.DAT and JOYSTICK.CAL are never modified by the wrapper.\n";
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
      "NBA JAM TOURNAMENT EDITION - NETPLAY SETUP\n\n"
      "1. JOYSTICK CALIBRATION (if the game asks for it)\n"
      "   I = Up    K = Down    J = Left    L = Right\n"
      "   O = Fire\n"
      "   At the first calibration prompt use ENTER + O, then follow the\n"
      "   on-screen direction order with I/J/K/L and finish with O.\n\n"
      "2. CONTROLLER SETTINGS\n"
      "   Open the game's controller/options menu before playing and set:\n"
      "   Player 1 = Keyboard 1\n"
      "   Player 3 = Keyboard 2\n\n"
      "3. GAMEPLAY CONTROLS - SAME PHYSICAL KEYS ON BOTH PCs\n"
      "   Arrow keys  = Move\n"
      "   Right Shift = Turbo\n"
      "   -           = Shoot / Jump\n"
      "   .           = Pass / Steal\n\n"
      "PC3 uses the same keys; netplay translates them to Keyboard 2\n"
      "automatically.\n\n"
      "Press OK to start NBA Jam TE.";
   MessageBoxA(nullptr, quickGuide, "NBA Jam TE Netplay - Quick Setup",
               MB_OK | MB_ICONINFORMATION | MB_TOPMOST | MB_SETFOREGROUND);
#endif

   LaunchOptions lo{argv[3],argv[4],argv[5],argv[6],false,true,true,true};
   if(!launch_dosbox_game(lo,err)){std::cerr<<"ERROR: "<<err<<"\n";return 1;}
   std::cout<<"HOST mode: one authoritative NBA Jam TE instance only.\nWaiting for DOSBox...\n";
   for(int i=0;i<100&&!dosbox_window_exists();++i) std::this_thread::sleep_for(std::chrono::milliseconds(100));
   if(!dosbox_window_exists()){
      std::cerr<<"ERROR: DOSBox window not found.\n";
      return 1;
   }

   if(!make_dosbox_borderless_fullscreen(err)){
      std::cerr<<"ERROR: could not make DOSBox centered borderless 4:3: "<<err<<"\n";
      return 1;
   }
   std::cout<<"[DISPLAY] Real DOSBox window is centered borderless 4:3; DWM presenter is disabled.\n";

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
      // PC3 is translated directly into NBA Jam TE's second keyboard layout on HOST.
      // No gameplay joystick is involved after calibration.
      K ks[]={{B_UP,'W'},{B_DOWN,'S'},{B_LEFT,'A'},{B_RIGHT,'D'},{B_B1,'B'},{B_B2,'N'},{B_B3,'M'},{B_ENTER,VK_RETURN}};
      for(auto&k:ks){
         const bool was=(applied&k.b)!=0,now=(m&k.b)!=0;
         if(was!=now){
            const bool ok=inject_key_to_dosbox(k.vk,now);
            std::cout<<"[REMOTE] vk="<<k.vk<<" "<<(now?"DOWN":"UP")<<" inject="<<(ok?"OK":"FAIL")<<" (SendInput-first)\n";
         }
      }
      applied=m;
   };

   RemoteInputHost ri;
   if(!ri.start(inport,[&](uint32_t m){apply(m);})){std::cerr<<"Could not start UDP input server.\n";return 1;}
   VideoHost vh;
   if(!vh.start(vport)){std::cerr<<"Could not start video server.\n";return 1;}

   std::cout<<"Input UDP port "<<inport<<", video TCP port "<<vport<<".\n"
            <<"1.7 setup: the joystick is ONLY for NBA Jam TE calibration. Gameplay is keyboard-vs-keyboard.\n"
            <<"Calibration gamepad on PC1: J=Left, L=Right, I=Up, K=Down; O=FIRE. For the first calibration prompt use Enter+O.\n"
            <<"After calibration set BOTH players to Keyboard in NBA Jam TE.\n"
            <<"P1 keyboard: arrows; Right Shift=Turbo; -=Shoot/Jump; .=Pass/Steal.\n"
            <<"P2 keyboard: W/A/S/D; B=Turbo; N=Shoot/Jump; M=Pass/Steal.\n"
            <<"PC3 still presses arrows/Right Shift/-/.; HOST translates those to W/A/S/D+B/N/M.\n"
            <<"The wrapper does NOT touch CONTROL.DAT or JOYSTICK.CAL.\n"
            <<"PC1 uses the real centered borderless 4:3 DOSBox window; no DWM presenter is used.\n"
            <<"Video is 640x480 lossless XOR-delta, latest-frame-only, up to 30 FPS. F10 toggles the log console, F12 stops netplay, Ctrl+F9 closes everything.\n";

   HWND console=GetConsoleWindow();
   if(console) ShowWindow(console,SW_HIDE);
   focus_dosbox_window();

   bool f10_prev=false,f12_prev=false,close_prev=false;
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
      std::cout.flush(); std::cerr.flush();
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
   std::cout<<"JOIN mode: no local NBA Jam TE is launched.\nConnecting video to "<<host<<":"<<vport<<" ...\n"
            <<"Controls on PC3: arrows; Right Shift=Turbo; -=Shoot/Jump; .=Pass/Steal. HOST translates these to P2 keyboard W/A/S/D+B/N/M. ENTER is forwarded. CTRL+F9 closes the host. ESC closes viewer.\n";
   VideoJoin v;
   int rc=v.run(host,vport);
   stop_keyboard_capture();ri.stop();return rc;
 }
 usage();return 1;
}
