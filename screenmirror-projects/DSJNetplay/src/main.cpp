#include "launcher.h"
#include "win_mouse.h"
#include "remote_mouse.h"
#include "video_stream.h"
#include <iostream>
#include <string>
#include <thread>
#include <chrono>
#include <atomic>
#include <fstream>
#include <streambuf>
#include <memory>
#include <mutex>
#include <array>
#ifdef _WIN32
#include <windows.h>
#endif

#ifdef _WIN32
#include "log_tee.h"
struct FileLogTee{
 std::mutex log_mutex;
 std::ofstream file;std::unique_ptr<TeeBuf> outbuf,errbuf;std::streambuf*oldout=nullptr,*olderr=nullptr;
 bool start(const std::string& role){
  if(const char* setting=std::getenv("GNH_NETPLAY_LOGS");setting && std::strcmp(setting,"0")==0)return true;
  char exe[MAX_PATH]{};GetModuleFileNameA(nullptr,exe,MAX_PATH);std::string path=exe;auto pos=path.find_last_of("\\/");
  if(pos!=std::string::npos)path.resize(pos+1);else path.clear();path+="dsj-netplay-"+role+".log";
  file.open(path,std::ios::out|std::ios::trunc);if(!file)return false;oldout=std::cout.rdbuf();olderr=std::cerr.rdbuf();
  outbuf=std::make_unique<TeeBuf>(oldout,file.rdbuf(),log_mutex);errbuf=std::make_unique<TeeBuf>(olderr,file.rdbuf(),log_mutex);
  std::cout.rdbuf(outbuf.get());std::cerr.rdbuf(errbuf.get());std::cout<<"Log file: "<<path<<"\n";return true;
 }
 ~FileLogTee(){if(outbuf)outbuf->pubsync();if(errbuf)errbuf->pubsync();if(oldout)std::cout.rdbuf(oldout);if(olderr)std::cerr.rdbuf(olderr);}
};
#endif

static void usage(){
 std::cout<<"Deluxe Ski Jump Netplay 1.6.1 - self-select turns + up to 8 players\n\n"
 <<"HOST (Player 1):\n  dsj-netplay.exe host <input-port> <dosbox.exe> <game-dir> <dsj.conf> <dsj.bat>\n\n"
 <<"JOIN (Players 2-8):\n  dsj-netplay.exe join <host-ip> <input-port> <player-number>\n\n"
 <<"Example Player 2: dsj-netplay.exe join 192.168.1.9 2000 2\n"
 <<"Example Player 8: dsj-netplay.exe join 192.168.1.9 2000 8\n\n"
 <<"HOST F1..F8 selects whose mouse controls DSJ. Each JOIN player can also press their own F-key (P2=F2 ... P8=F8) to take their turn.\n"
 <<"Only the selected player's mouse is forwarded. HOST can always override with F1..F8.\n"
 <<"F10 toggles log console, F12 stops netplay, CTRL+F9 closes everything. ESC closes a JOIN viewer.\n";
}

int main(int argc,char**argv){
 if(argc<2){usage();return 0;}std::string cmd=argv[1];
#ifdef _WIN32
 FileLogTee log;log.start(cmd=="host"?"host":(cmd=="join"?"join":"run"));
#endif
 if(cmd=="host"){
  if(argc<7){usage();return 1;}
  uint16_t inport=(uint16_t)std::stoi(argv[2]),vport=(uint16_t)(inport+1);std::string err;
  if(!validate_original_game(argv[4],err)){std::cerr<<"ERROR: "<<err<<"\n";return 1;}
#ifdef _WIN32
  const char* quickGuide =
      "DELUXE SKI JUMP 2.1 - NETPLAY GUIDE\n\n"
      "1. PLAYER TURNS\n"
      "   Player 1 = HOST PC\n"
      "   Players 2-8 = JOIN PCs\n"
      "   HOST can select any active jumper with F1-F8.\n"
      "   Each remote player can also select THEMSELVES with their own key:\n"
      "      Player 2 = F2, Player 3 = F3, ... Player 8 = F8\n"
      "   A remote player cannot select another player's slot.\n"
      "   HOST can always override the active player with F1-F8.\n"
      "   Only the selected player's mouse can control Deluxe Ski Jump.\n"
      "   When a remote player is selected, the HOST mouse is locked.\n\n"
      "2. CONTROLS\n"
      "   Use the mouse or touchpad for the menus and for jumping.\n"
      "   On a JOIN PC, press your own F-key when it is your turn, then use\n"
      "   your mouse/touchpad normally.\n\n"
      "3. NETPLAY KEYS\n"
      "   HOST F1-F8 = Select Player 1-8\n"
      "   JOIN P2 F2 / P3 F3 / ... / P8 F8 = Select yourself\n"
      "   F10       = Show / hide log console on HOST\n"
      "   F12       = Stop netplay on HOST\n"
      "   CTRL+F9   = Close Deluxe Ski Jump and netplay\n"
      "   ESC on a JOIN PC closes only that viewer.\n\n"
      "Press OK to start Deluxe Ski Jump 2.1.";
  MessageBoxA(nullptr, quickGuide, "Deluxe Ski Jump 2.1 Netplay - Quick Guide",
              MB_OK | MB_ICONINFORMATION | MB_TOPMOST | MB_SETFOREGROUND);
#endif
  LaunchOptions lo{argv[3],argv[4],argv[5],argv[6],true,true,true,false};
  if(!launch_dosbox_dsj(lo,err)){std::cerr<<"ERROR: "<<err<<"\n";return 1;}
  std::cout<<"HOST mode: one authoritative Deluxe Ski Jump instance, up to 8 players.\nWaiting for DOSBox...\n";
  for(int i=0;i<100&&!dosbox_window_exists();++i)std::this_thread::sleep_for(std::chrono::milliseconds(100));
  if(!dosbox_window_exists()){std::cerr<<"ERROR: DOSBox window not found.\n";return 1;}
  if(!make_dosbox_borderless_4x3(err)){std::cerr<<"ERROR: could not make DOSBox borderless: "<<err<<"\n";return 1;}
  std::cout<<"[DISPLAY] Real DOSBox window is now centered borderless 4:3; no DWM mirror and no exclusive fullscreen.\n";

  std::atomic<int> active_player{1};
  std::atomic<bool> remote_exit{false},close_console{false};
  std::mutex mouse_mutex;
  std::array<uint32_t,9> remote_applied_buttons{};
  std::array<int,9> remote_vx{},remote_vy{};
  remote_vx.fill(-1); remote_vy.fill(-1);
  std::array<bool,9> remote_close_latched{};
  std::array<bool,9> remote_turn_latched{};
  std::array<bool,9> remote_motion_logged{};

  // 0.6+: no DWM presenter and no local mouse re-routing. Player 1 talks
  // directly to DOSBox/SDL using the game's normal native mouse path.
  LocalMouseGuard mouse_guard;
  if(!mouse_guard.start(err)){
      std::cerr<<"ERROR: local mouse anti-cheat guard failed: "<<err<<"\n";
      return 1;
  }
  mouse_guard.set_blocked(false);

  RemoteMouseHost rm;
  std::mutex turn_mutex;

  auto release_player=[&](int player){
      if(player<2||player>8)return;
      std::lock_guard<std::mutex> lock(mouse_mutex);
      if(remote_applied_buttons[player])
          inject_mouse_delta_to_dosbox(0,0,0,remote_vx[player],remote_vy[player],remote_applied_buttons[player]);
  };

  auto select_player=[&](int player,const char* source){
      if(player<1||player>8)return;
      std::lock_guard<std::mutex> turn_lock(turn_mutex);
      const int old=active_player.load();
      if(old==player)return;
      release_player(old);
      active_player=player;
      mouse_guard.set_blocked(player!=1);
      focus_dosbox_window();
      std::cout<<"[TURN] PLAYER "<<player<<" ACTIVE";
      if(source&&*source)std::cout<<" - "<<source;
      std::cout<<". "<<(player==1?"PC1 native mouse enabled.":"PC1 mouse blocked; only selected remote mouse enabled.")<<"\n";
      if(player>=2&&!rm.player_connected(player)){
          std::cout<<"[TURN] Player "<<player<<" has NO JOIN input connection yet. "
                   <<"Start JOIN with player number "<<player<<"; until then the mouse cannot move.\n";
      }
#ifdef _WIN32
      Beep(500+player*70,70);
#endif
  };

  if(!rm.start(inport,[&](const RemoteMouseEvent&e){
      if(e.player<2||e.player>8)return;
      const bool close=(e.commands&RM_CLOSE)!=0;
      if(close&&!remote_close_latched[e.player]){
          std::cout<<"[REMOTE P"<<e.player<<"] CTRL+F9 -> closing DOSBox and netplay.\n";
          close_dosbox_window();close_console=true;remote_exit=true;
      }
      remote_close_latched[e.player]=close;

      const bool take_turn=(e.commands&RM_TAKE_TURN)!=0;
      if(take_turn&&!remote_turn_latched[e.player]){
          std::cout<<"[REMOTE P"<<e.player<<"] F"<<e.player<<" -> requesting own turn.\n";
          std::string src="requested by remote P"+std::to_string(e.player)+" F"+std::to_string(e.player);
          select_player(e.player,src.c_str());
      }
      remote_turn_latched[e.player]=take_turn;

      if(active_player.load()!=e.player)return;
      std::lock_guard<std::mutex> lock(mouse_mutex);
      if(e.dx||e.dy||e.buttons!=remote_applied_buttons[e.player]){
          if((e.dx||e.dy) && !remote_motion_logged[e.player]){
              std::cout<<"[P"<<e.player<<" MOUSE] first remote movement received: dx="<<e.dx<<", dy="<<e.dy<<".\n";
              remote_motion_logged[e.player]=true;
          }
          if(!inject_mouse_delta_to_dosbox(e.dx,e.dy,e.buttons,
                                             remote_vx[e.player],remote_vy[e.player],
                                             remote_applied_buttons[e.player]))
              std::cout<<"[P"<<e.player<<" MOUSE] direct DOSBox mouse route failed.\n";
      }
  })){std::cerr<<"Could not start UDP mouse server.\n";return 1;}

  VideoHost vh;if(!vh.start(vport)){std::cerr<<"Could not start video server.\n";return 1;}

  std::cout<<"Input UDP port "<<inport<<", video TCP port "<<vport<<".\n"
           <<"PLAYER 1 is local HOST. Players 2-8 can JOIN from separate PCs.\n"
           <<"HOST F1..F8 selects the active jumper/mouse. Each JOIN player may also press only their own F-key (P2=F2 ... P8=F8) to take control.\n"
           <<"HOST can always override. Only the selected player's mouse reaches DOSBox.\n"
           <<"BORDERLESS NATIVE MODE: the real DOSBox window is used directly. Player 1 keeps DOSBox native mouse input.\n"
           <<"Netplay mouse sensitivity is reduced to 15 for smoother menu control.\n"
           <<"When a remote player is active, PC1's physical mouse is blocked by a low-level anti-cheat hook.\n"
           <<"The selected remote mouse is routed directly into the DOSBox client; it does not depend on the host cursor position.\n"
           <<"Video capture reads the visible borderless DOSBox from the DWM-composited desktop with low-impact GDI; DXGI stays disabled.\n";
#ifdef _WIN32
  HWND console=GetConsoleWindow();if(console)ShowWindow(console,SW_HIDE);focus_dosbox_window();
  std::array<bool,9> fp{};
  bool f10p=false,f12p=false,closep=false;bool done=false;

  while(!done){
      for(int p=1;p<=8;++p){
          const int vk=VK_F1+(p-1);
          bool down=(GetAsyncKeyState(vk)&0x8000)!=0;
          if(down&&!fp[p]){
              std::string src="selected by HOST F"+std::to_string(p);
              select_player(p,src.c_str());
          }
          fp[p]=down;
      }
      bool f10=(GetAsyncKeyState(VK_F10)&0x8000)!=0,f12=(GetAsyncKeyState(VK_F12)&0x8000)!=0;
      bool close=((GetAsyncKeyState(VK_CONTROL)&0x8000)!=0)&&((GetAsyncKeyState(VK_F9)&0x8000)!=0);
      if(f10&&!f10p){HWND c=GetConsoleWindow();if(c){if(IsWindowVisible(c)){ShowWindow(c,SW_HIDE);focus_dosbox_window();}else{ShowWindow(c,SW_SHOW);SetForegroundWindow(c);}}}
      if(close&&!closep){std::cout<<"[LOCAL] CTRL+F9 -> closing DOSBox and netplay.\n";close_dosbox_window();close_console=true;done=true;}
      if(f12&&!f12p)done=true;if(remote_exit.load())done=true;
      f10p=f10;f12p=f12;closep=close;
      std::this_thread::sleep_for(std::chrono::milliseconds(15));
  }
#endif
  mouse_guard.set_blocked(false);
  {
      std::lock_guard<std::mutex> lock(mouse_mutex);
      for(int p=2;p<=8;++p){
          if(remote_applied_buttons[p])
              inject_mouse_delta_to_dosbox(0,0,0,remote_vx[p],remote_vy[p],remote_applied_buttons[p]);
      }
  }
  vh.stop();rm.stop();mouse_guard.stop();
#ifdef _WIN32
  if(close_console.load()){std::cout<<"[NETPLAY] Shutdown complete; closing console window.\n";std::cout.flush();HWND c=GetConsoleWindow();if(c)PostMessageW(c,WM_CLOSE,0,0);std::this_thread::sleep_for(std::chrono::milliseconds(100));}
#endif
  return 0;
 }
 if(cmd=="join"){
  if(argc<4){usage();return 1;}
  std::string host=argv[2];uint16_t inport=(uint16_t)std::stoi(argv[3]),vport=(uint16_t)(inport+1);
  int player=2;
  if(argc>=5)player=std::stoi(argv[4]);
  if(player<2||player>8){std::cerr<<"ERROR: JOIN player number must be 2..8.\n";return 1;}
  RemoteMouseJoin rm;if(!rm.start(host,inport,player)){std::cerr<<"Could not start remote mouse sender for Player "<<player<<".\n";return 1;}
  std::cout<<"JOIN mode: this PC is PLAYER "<<player<<"; no local Deluxe Ski Jump is launched.\n"
           <<"Connecting video to "<<host<<":"<<vport<<" ...\n"
           <<"Press F"<<player<<" on THIS PC to select yourself as PLAYER "<<player<<".\n"
           <<"Only your own F"<<player<<" turn request is sent; HOST can still override with F1-F8.\n"
           <<"Your mouse controls DSJ only while PLAYER "<<player<<" is active.\n"
           <<"CTRL+F9 closes the host. ESC closes this viewer.\n";
  VideoJoin v;int rc=v.run(host,vport);rm.stop();return rc;
 }
 usage();return 1;
}
