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
#include <filesystem>
#include <vector>
#include <iterator>
#ifdef _WIN32
#include <windows.h>
#endif

#ifdef _WIN32
#include "log_tee.h"
struct FileLogTee{
 std::mutex log_mutex;std::ofstream file;std::unique_ptr<TeeBuf>outbuf,errbuf;std::streambuf*oldout=nullptr,*olderr=nullptr;bool start(const std::string&role){
  if(const char* setting=std::getenv("GNH_NETPLAY_LOGS");setting && std::strcmp(setting,"0")==0)return true;char exe[MAX_PATH]{};GetModuleFileNameA(nullptr,exe,MAX_PATH);std::string path=exe;auto pos=path.find_last_of("\\/");if(pos!=std::string::npos)path.resize(pos+1);else path.clear();path+="rise-netplay-"+role+".log";file.open(path,std::ios::out|std::ios::trunc);if(!file)return false;oldout=std::cout.rdbuf();olderr=std::cerr.rdbuf();outbuf=std::make_unique<TeeBuf>(oldout,file.rdbuf(),log_mutex);errbuf=std::make_unique<TeeBuf>(olderr,file.rdbuf(),log_mutex);std::cout.rdbuf(outbuf.get());std::cerr.rdbuf(errbuf.get());std::cout<<"Log file: "<<path<<"\n";return true;}~FileLogTee(){if(outbuf)outbuf->pubsync();if(errbuf)errbuf->pubsync();if(oldout)std::cout.rdbuf(oldout);if(olderr)std::cerr.rdbuf(olderr);}};
#endif

static void usage(){
 std::cout<<"Rise of the Robots Netplay 0.5.2 - host authoritative\n\n"
 <<"HOST (PC1 runs the only game instance):\n"
 <<"  rise-netplay.exe host <input-port> <dosbox.exe> <game-dir> <rise.conf> <RISE.EXE>\n\n"
 <<"JOIN (Player 2):\n"
 <<"  rise-netplay.exe join <host-ip> <input-port>\n\n"
 <<"Video uses TCP input-port+1.\n"
 <<"Both players physically use Arrow keys + - (Fire) + . (Block).\n"
 <<"HOST arrows + - + . are mapped inside DOSBox to original P1 W/S/A/D + Ctrl/Alt.\n"
 <<"JOIN is translated to hidden I/K/J/L/N/M; DOSBox converts those to a virtual 2-button joypad mirrored to both DOS joystick slots.\n";
}

namespace fs=std::filesystem;

static void recover_previous_cfg_backup(const std::string& game_dir){
    // 0.3 used a temporary RISE.CFG patch. If a run was interrupted, restore it once.
    fs::path cfg=fs::path(game_dir)/"RISE.CFG";
    fs::path backup=fs::path(game_dir)/"RISE.CFG.netplay-backup";
    std::error_code ec;
    if(fs::exists(backup)){
        fs::copy_file(backup,cfg,fs::copy_options::overwrite_existing,ec);
        if(!ec){ fs::remove(backup,ec); std::cout<<"[CONTROLS] Recovered original RISE.CFG left by an interrupted 0.3 run.\n"; }
    }
}


static void log_rise_cfg_modes(const std::string& game_dir){
    fs::path cfg=fs::path(game_dir)/"RISE.CFG";
    std::ifstream in(cfg,std::ios::binary);
    unsigned char h[5]{};
    if(!in.read(reinterpret_cast<char*>(h),5)){
        std::cout<<"[CONTROLS] Could not inspect the first 5 bytes of RISE.CFG; continuing with virtual joypad mode.\n";
        return;
    }
    std::ios::fmtflags f=std::cout.flags();
    std::cout<<"[CONTROLS] RISE.CFG header bytes: ";
    for(int i=0;i<5;++i){
        const char* hex="0123456789ABCDEF";
        std::cout<<hex[(h[i]>>4)&15]<<hex[h[i]&15]<<(i==4?' ':' ');
    }
    std::cout<<"\n";
    std::cout.flags(f);
    if(h[3]==0 && h[4]==1)
        std::cout<<"[CONTROLS] RISE.CFG already selects P1=Keyboard and P2=Joystick/Joypad. 0.5 now supplies the missing virtual DOS joypad.\n";
    else
        std::cout<<"[CONTROLS] WARNING: expected control-mode bytes 00/01 at RISE.CFG offsets 3/4 (P1 keyboard, P2 joystick). Current values differ; run SETUP and choose Keyboard for P1, Joystick for P2.\n";
}

int main(int argc,char**argv){
 if(argc<2){usage();return 0;}std::string cmd=argv[1];
#ifdef _WIN32
 FileLogTee logtee;logtee.start(cmd=="host"?"host":(cmd=="join"?"join":"run"));
#endif
 if(cmd=="host"){
  if(argc<7){usage();return 1;}
  uint16_t inport=(uint16_t)std::stoi(argv[2]),vport=(uint16_t)(inport+1);std::string err;
  if(!validate_original_game(argv[4],err)){std::cerr<<"ERROR: "<<err<<"\n";return 1;}
#ifdef _WIN32
  const wchar_t* guide=
   L"RISE OF THE ROBOTS - NETPLAY GUIDE\n\n"
   L"BOTH PCS USE THE SAME PHYSICAL CONTROLS\n"
   L"  Arrow keys = Up / Down / Left / Right\n"
   L"  -          = Fire\n"
   L"  .          = Block\n\n"
   L"HOST / Player 1 is mapped inside DOSBox to the game's original P1 keys (W/S/A/D + Ctrl/Alt).\n\n"
   L"REMOTE / Player 2 is translated to hidden I/K/J/L/N/M. DOSBox turns those hidden keys into a real virtual 2-button DOS joypad.\n"
   L"The joypad is mirrored to BOTH DOS joystick slots so it works whichever joystick slot Rise assigns to Player 2.\n\n"
   L"RISE.CFG stays original; the supplied config already has Player 2 set to Joystick/Joypad.\n"
   L"Only the HOST runs Rise of the Robots.\n"
   L"CTRL+F9 from either PC closes the game and netplay.\n\n"
   L"Press OK to start.";
  MessageBoxW(nullptr,guide,L"Rise of the Robots - Netplay Guide",MB_OK|MB_ICONINFORMATION|MB_TOPMOST|MB_SETFOREGROUND);
#endif
  recover_previous_cfg_backup(argv[4]);
  log_rise_cfg_modes(argv[4]);
  std::cout<<"[CONTROLS] 0.5 P2 path: remote arrows/-/. -> hidden I/K/J/L/N/M -> virtual DOS joypad axes/buttons (mirrored to joystick 1 + 2).\n";
  LaunchOptions lo{argv[3],argv[4],argv[5],argv[6],true,true,true,false};
  if(!launch_dosbox_rise(lo,err)){std::cerr<<"ERROR: "<<err<<"\n";return 1;}
  std::cout<<"HOST mode: one authoritative Rise of the Robots instance only.\nWaiting for DOSBox...\n";
  for(int i=0;i<120&&!dosbox_window_exists();++i)std::this_thread::sleep_for(std::chrono::milliseconds(100));
  if(!dosbox_window_exists()){std::cerr<<"ERROR: DOSBox window not found.\n";return 1;}
  if(!make_dosbox_borderless_4x3(err)){std::cerr<<"ERROR: could not make DOSBox borderless 4:3: "<<err<<"\n";return 1;}
  std::cout<<"[DISPLAY] Real DOSBox window is centered borderless 4:3; no DWM presenter.\n";

  uint32_t applied=0;bool close_latched=false;std::atomic<bool>remote_exit{false},close_console{false};
  auto apply=[&](uint32_t m){
   const bool rclose=(m&B_CTRL)&&(m&B_F9);
   if(rclose&&!close_latched){std::cout<<"[REMOTE] CTRL+F9 -> closing DOSBox and netplay.\n";close_dosbox_window();close_console=true;remote_exit=true;}
   close_latched=rclose;
   struct K{uint32_t bit;uint16_t scan;bool ext;const char*name;};
   // Remote input injects ordinary hidden host keys. The DOSBox mapper binds
   // those keys to a virtual two-axis/two-button DOS joypad, mirrored to both
   // emulated joystick slots. Rise's supplied config already selects Joystick for P2.
   K keys[]={{B_UP,0x17,false,"JOY UP->I"},{B_DOWN,0x25,false,"JOY DOWN->K"},{B_LEFT,0x24,false,"JOY LEFT->J"},{B_RIGHT,0x26,false,"JOY RIGHT->L"},{B_FIRE,0x31,false,"JOY FIRE->N"},{B_BLOCK,0x32,false,"JOY BLOCK->M"}};
   for(auto&k:keys){bool was=(applied&k.bit)!=0,now=(m&k.bit)!=0;if(was!=now){bool ok=inject_scancode_to_dosbox(k.scan,now,k.ext);std::cout<<"[REMOTE] P2 "<<k.name<<" "<<(now?"DOWN":"UP")<<" inject="<<(ok?"OK":"FAIL")<<"\n";}}
   applied=m;
  };
  RemoteInputHost ri;if(!ri.start(inport,apply)){std::cerr<<"Could not start UDP input server.\n";return 1;}
  VideoHost vh;if(!vh.start(vport)){std::cerr<<"Could not start video server.\n";return 1;}
  std::cout<<"Input UDP port "<<inport<<", video TCP port "<<vport<<".\n"
           <<"P1 HOST physical: arrows + - + . -> DOSBox mapper -> original P1 W/S/A/D + Ctrl/Alt.\n"
           <<"P2 JOIN physical: arrows + - + . -> hidden I/K/J/L/N/M -> virtual DOS joypad (2 axes + 2 buttons, mirrored to both joystick slots).\n"
           <<"Video: 640x480 lossless XOR-delta XPRESS-HUFF, latest-frame-only, up to 30 FPS.\n"
           <<"F10 toggles log console. F12 stops netplay. CTRL+F9 closes everything.\n";
#ifdef _WIN32
  HWND console=GetConsoleWindow();if(console)ShowWindow(console,SW_HIDE);focus_dosbox_window();bool f10p=false,f12p=false,closep=false,done=false;
  while(!done){bool f10=(GetAsyncKeyState(VK_F10)&0x8000)!=0,f12=(GetAsyncKeyState(VK_F12)&0x8000)!=0,ctrl=(GetAsyncKeyState(VK_CONTROL)&0x8000)!=0,f9=(GetAsyncKeyState(VK_F9)&0x8000)!=0,cc=ctrl&&f9;if(cc&&!closep){std::cout<<"[LOCAL] CTRL+F9 -> closing DOSBox and netplay.\n";close_dosbox_window();close_console=true;done=true;}if(remote_exit.load())done=true;if(f12&&!f12p)done=true;if(f10&&!f10p){HWND c=GetConsoleWindow();if(c){if(IsWindowVisible(c)){ShowWindow(c,SW_HIDE);focus_dosbox_window();}else{ShowWindow(c,SW_SHOW);SetForegroundWindow(c);}}}f10p=f10;f12p=f12;closep=cc;std::this_thread::sleep_for(std::chrono::milliseconds(15));}
#endif
  vh.stop();ri.stop();
#ifdef _WIN32
  if(close_console.load()){std::cout<<"[NETPLAY] Shutdown complete; closing console window.\n";std::cout.flush();HWND c=GetConsoleWindow();if(c)PostMessageW(c,WM_CLOSE,0,0);std::this_thread::sleep_for(std::chrono::milliseconds(100));}
#endif
  return 0;
 }
 if(cmd=="join"){
  if(argc<4){usage();return 1;}std::string host=argv[2];uint16_t inport=(uint16_t)std::stoi(argv[3]),vport=(uint16_t)(inport+1);
  std::atomic<uint32_t>mask{0};
  RemoteInputJoin ri;if(!ri.start(host,inport)){std::cerr<<"Could not start remote input sender.\n";return 1;}
  if(!start_keyboard_capture([&](uint16_t vk,uint16_t scan,bool down)->bool{uint32_t b=input_event_to_bit(vk,scan);if(!b)return false;uint32_t m=mask.load();if(down)m|=b;else m&=~b;mask=m;ri.set_mask(m);return true;})){std::cerr<<"Could not install JOIN keyboard hook.\n";return 1;}
  std::cout<<"JOIN mode: no local Rise of the Robots is launched.\nConnecting video to "<<host<<":"<<vport<<" ...\n"
           <<"Player 2 controls: Arrow keys = joypad directions, - = joypad Fire, . = joypad Block. CTRL+F9 closes host; ESC closes viewer.\n";
  VideoJoin v;int rc=v.run(host,vport);stop_keyboard_capture();ri.stop();return rc;
 }
 usage();return 1;
}
