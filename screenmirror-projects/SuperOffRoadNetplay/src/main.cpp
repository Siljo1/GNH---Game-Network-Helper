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
struct FileLogTee{
 std::mutex log_mutex;std::ofstream file;std::unique_ptr<TeeBuf>outbuf,errbuf;std::streambuf*oldout=nullptr,*olderr=nullptr;bool start(const std::string&role){
  if(const char* setting=std::getenv("GNH_NETPLAY_LOGS");setting && std::strcmp(setting,"0")==0)return true;char exe[MAX_PATH]{};GetModuleFileNameA(nullptr,exe,MAX_PATH);std::string path=exe;auto pos=path.find_last_of("\\/");if(pos!=std::string::npos)path.resize(pos+1);else path.clear();path+="super-offroad-netplay-"+role+".log";file.open(path,std::ios::out|std::ios::trunc);if(!file)return false;oldout=std::cout.rdbuf();olderr=std::cerr.rdbuf();outbuf=std::make_unique<TeeBuf>(oldout,file.rdbuf(),log_mutex);errbuf=std::make_unique<TeeBuf>(olderr,file.rdbuf(),log_mutex);std::cout.rdbuf(outbuf.get());std::cerr.rdbuf(errbuf.get());std::cout<<"Log file: "<<path<<"\n";return true;}~FileLogTee(){if(outbuf)outbuf->pubsync();if(errbuf)errbuf->pubsync();if(oldout)std::cout.rdbuf(oldout);if(olderr)std::cerr.rdbuf(olderr);}};
#endif

static void usage(){
 std::cout<<"Super Off Road Netplay 0.5.2 - host authoritative, up to 3 players\n\n"
 <<"HOST (PC1 - runs the only game instance):\n"
 <<"  super-offroad-netplay.exe host <input-port> <dosbox.exe> <game-dir> <ironman.conf> <IRONMAN.BAT>\n\n"
 <<"JOIN Player 2:\n"
 <<"  super-offroad-netplay.exe join <host-ip> <input-port> 2\n\n"
 <<"JOIN Player 3:\n"
 <<"  super-offroad-netplay.exe join <host-ip> <input-port> 3\n\n"
 <<"If player number is omitted JOIN defaults to Player 2.\n"
 <<"Video uses TCP input-port+1 and now supports both remote viewers simultaneously.\n"
 <<"All players use Up, Left/Right and Right Shift physically.\n";
}

int main(int argc,char**argv){
 if(argc<2){usage();return 0;}std::string cmd=argv[1];
#ifdef _WIN32
 FileLogTee logtee;logtee.start(cmd=="host"?"host":(cmd=="join"?"join":"run"));
#endif
 if(cmd=="host"){
  if(argc<7){usage();return 1;}uint16_t inport=(uint16_t)std::stoi(argv[2]),vport=(uint16_t)(inport+1);std::string err;
  if(!validate_original_game(argv[4],err)){std::cerr<<"ERROR: "<<err<<"\n";return 1;}
#ifdef _WIN32
  const wchar_t* guide=
   L"IVAN 'IRONMAN' STEWART'S SUPER OFF ROAD - NETPLAY GUIDE\n\n"
   L"STARTUP\n"
   L"  1. In the original video-card menu choose 4 = VGA.\n"
   L"  2. When the game asks if you are using a joystick, choose Y.\n"
   L"  3. If joystick calibration appears, use these HOST keys:\n"
   L"       I = Up, K = Down, J = Left, L = Right, N = Fire\n\n"
   L"PLAYER 1 - HOST PC\n"
   L"  Up Arrow    = Accelerate\n"
   L"  Down Arrow  = Native DOS Down key\n"
   L"  Left/Right  = Steer\n"
   L"  Right Shift = Nitro\n\n"
   L"PLAYER 2 - REMOTE\n"
   L"  Up/Down/Left/Right + Right Shift\n"
   L"  are translated to the DOS joystick.\n\n"
   L"PLAYER 3 - REMOTE\n"
   L"  Up Arrow    = Accelerate\n"
   L"  Left/Right  = Steer\n"
   L"  Right Shift = Nitro\n"
   L"  The original PC Player 3 keyboard set is used internally.\n"
   L"  Down has no race function for Player 3 (braking is automatic).\n\n"
   L"Only the HOST runs the game. Both remote PCs can watch simultaneously.\n"
   L"CTRL+F9 from any player closes game + netplay.\n\n"
   L"Press OK to start.";
  MessageBoxW(nullptr,guide,L"Super Off Road - 3 Player Netplay Guide",MB_OK|MB_ICONINFORMATION|MB_TOPMOST|MB_SETFOREGROUND);
#endif
  LaunchOptions lo{argv[3],argv[4],argv[5],argv[6],true,true,true,false};
  if(!launch_dosbox_ironman(lo,err)){std::cerr<<"ERROR: "<<err<<"\n";return 1;}
  std::cout<<"HOST mode: one authoritative Super Off Road instance only.\nWaiting for DOSBox...\n";
  for(int i=0;i<100&&!dosbox_window_exists();++i)std::this_thread::sleep_for(std::chrono::milliseconds(100));
  if(!dosbox_window_exists()){std::cerr<<"ERROR: DOSBox window not found.\n";return 1;}
  if(!make_dosbox_borderless_4x3(err)){std::cerr<<"ERROR: could not make DOSBox borderless 4:3: "<<err<<"\n";return 1;}
  std::cout<<"[DISPLAY] Real DOSBox window is centered borderless 4:3; no DWM presenter.\n";

  uint32_t applied2=0,applied3=0;bool close_latched2=false,close_latched3=false;std::atomic<bool>remote_exit{false},close_console{false};
  auto apply=[&](uint32_t player,uint32_t m){
   uint32_t& applied=(player==3)?applied3:applied2;
   bool& close_latched=(player==3)?close_latched3:close_latched2;
   const bool old_enter=((applied2|applied3)&B_ENTER)!=0;
   const bool rclose=(m&B_CTRL)&&(m&B_F9);
   if(rclose&&!close_latched){std::cout<<"[REMOTE P"<<player<<"] CTRL+F9 -> closing DOSBox and netplay.\n";close_dosbox_window();close_console=true;remote_exit=true;}
   close_latched=rclose;

   struct K{uint32_t bit;uint16_t vk;const char*name;};
   if(player==2){
    // Hidden host keys are consumed by the DOSBox mapper and become virtual joystick #1.
    K keys[]={{B_UP,'I',"JOY UP"},{B_DOWN,'K',"JOY DOWN"},{B_LEFT,'J',"JOY LEFT"},{B_RIGHT,'L',"JOY RIGHT"},{B_NITRO,'N',"JOY FIRE"}};
    for(auto&k:keys){bool was=(applied&k.bit)!=0,now=(m&k.bit)!=0;if(was!=now){bool ok=inject_vk_to_dosbox(k.vk,now);std::cout<<"[REMOTE] P2 "<<k.name<<" "<<(now?"DOWN":"UP")<<" inject="<<(ok?"OK":"FAIL")<<"\n";}}
   }else if(player==3){
    // Original IBM PC P3 keys are ]=accelerate, M/,=left, ./=right, '=nitro.
    // We inject layout-safe hidden host keys and let the DOSBox mapper translate:
    // T -> ], G -> M, H -> ., B -> '.
    K keys[]={{B_UP,'T',"ACCEL (])"},{B_LEFT,'G',"LEFT (M)"},{B_RIGHT,'H',"RIGHT (.)"},{B_NITRO,'B',"NITRO (')"}};
    for(auto&k:keys){bool was=(applied&k.bit)!=0,now=(m&k.bit)!=0;if(was!=now){bool ok=inject_vk_to_dosbox(k.vk,now);std::cout<<"[REMOTE] P3 "<<k.name<<" "<<(now?"DOWN":"UP")<<" inject="<<(ok?"OK":"FAIL")<<"\n";}}
   }
   applied=m;
   const bool new_enter=((applied2|applied3)&B_ENTER)!=0;
   if(old_enter!=new_enter){bool ok=inject_vk_to_dosbox(0x0D,new_enter);std::cout<<"[REMOTE] ENTER "<<(new_enter?"DOWN":"UP")<<" inject="<<(ok?"OK":"FAIL")<<"\n";}
  };
  RemoteInputHost ri;if(!ri.start(inport,apply)){std::cerr<<"Could not start UDP input server.\n";return 1;}
  VideoHost vh;if(!vh.start(vport)){std::cerr<<"Could not start video server.\n";return 1;}
  std::cout<<"Input UDP port "<<inport<<", video TCP port "<<vport<<".\n"
           <<"P1: keyboard Q/Z/C/A via arrows + Right Shift; Down Arrow stays native DOS Down.\n"
           <<"P2: remote arrows + Right Shift -> virtual joystick through hidden I/J/K/L/N mapper keys.\n"
           <<"P3: remote Up/Left/Right + Right Shift -> original P3 keyboard ], M, ., ' via hidden T/G/H/B mapper keys.\n"
           <<"Video TCP port accepts multiple simultaneous JOIN viewers (P2 + P3).\n"
           <<"Calibration helper on HOST: I/J/K/L + N.\n"
           <<"F10 toggles log console. F12 stops netplay. CTRL+F9 closes everything.\n";
#ifdef _WIN32
  HWND console=GetConsoleWindow();if(console)ShowWindow(console,SW_HIDE);focus_dosbox_window();bool f10p=false,f12p=false,closep=false,done=false;
  while(!done){bool f10=(GetAsyncKeyState(VK_F10)&0x8000)!=0,f12=(GetAsyncKeyState(VK_F12)&0x8000)!=0,ctrl=(GetAsyncKeyState(VK_CONTROL)&0x8000)!=0,f9=(GetAsyncKeyState(VK_F9)&0x8000)!=0,cc=ctrl&&f9;if(cc&&!closep){std::cout<<"[LOCAL] CTRL+F9 -> closing DOSBox and netplay.\n";close_dosbox_window();close_console=true;done=true;}if(remote_exit.load())done=true;if(f12&&!f12p)done=true;if(f10&&!f10p){HWND c=GetConsoleWindow();if(c){if(IsWindowVisible(c)){ShowWindow(c,SW_HIDE);focus_dosbox_window();}else{ShowWindow(c,SW_SHOW);SetForegroundWindow(c);}}}f10p=f10;f12p=f12;closep=cc;std::this_thread::sleep_for(std::chrono::milliseconds(20));}
#endif
  vh.stop();ri.stop();
#ifdef _WIN32
  if(close_console.load()){std::cout<<"[NETPLAY] Shutdown complete; closing console window.\n";std::cout.flush();HWND c=GetConsoleWindow();if(c)PostMessageW(c,WM_CLOSE,0,0);std::this_thread::sleep_for(std::chrono::milliseconds(100));}
#endif
  return 0;
 }
 if(cmd=="join"){
  if(argc<4){usage();return 1;}std::string host=argv[2];uint16_t inport=(uint16_t)std::stoi(argv[3]),vport=(uint16_t)(inport+1);uint32_t player=2;
  if(argc>=5){try{player=(uint32_t)std::stoul(argv[4]);}catch(...){std::cerr<<"Invalid player number. Use 2 or 3.\n";return 1;}}
  if(player!=2&&player!=3){std::cerr<<"Invalid player number. Use 2 or 3.\n";return 1;}
  std::atomic<uint32_t>mask{0};
  RemoteInputJoin ri;if(!ri.start(host,inport,player)){std::cerr<<"Could not start remote input sender.\n";return 1;}
  if(!start_keyboard_capture([&](uint16_t vk,uint16_t scan,bool down)->bool{uint32_t b=input_event_to_bit(vk,scan);if(!b)return false;uint32_t m=mask.load();if(down)m|=b;else m&=~b;mask=m;ri.set_mask(m);return true;})){std::cerr<<"Could not install JOIN keyboard hook.\n";return 1;}
  std::cout<<"JOIN mode: no local Super Off Road is launched.\nConnecting video to "<<host<<":"<<vport<<" ...\n";
  if(player==2)std::cout<<"Player 2 controls: Up=accelerate, Down=joystick down, Left/Right=steer, Right Shift=nitro. ENTER is forwarded. CTRL+F9 closes host; ESC closes viewer.\n";
  else std::cout<<"Player 3 controls: Up=accelerate, Left/Right=steer, Right Shift=nitro. Original P3 braking is automatic when accelerate is released; Down has no race function. ENTER is forwarded. CTRL+F9 closes host; ESC closes viewer.\n";
  VideoJoin v;int rc=v.run(host,vport);stop_keyboard_capture();ri.stop();return rc;
 }
 usage();return 1;
}
