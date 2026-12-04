#include "launcher.h"
#include <filesystem>
#include <fstream>
#include <algorithm>
#include <cctype>
#ifdef _WIN32
#include <windows.h>
#endif
namespace fs=std::filesystem;
static std::string q(const std::string&s){return "\""+s+"\"";}
static std::string trim(std::string s){auto n=[](unsigned char c){return !std::isspace(c);};s.erase(s.begin(),std::find_if(s.begin(),s.end(),n));s.erase(std::find_if(s.rbegin(),s.rend(),n).base(),s.end());return s;}
static std::string lower(std::string s){std::transform(s.begin(),s.end(),s.begin(),[](unsigned char c){return (char)std::tolower(c);});return s;}

static const char* kRiseMapper=R"MAP(hand_shutdown "key 290 mod1" 
hand_capmouse "key 291 mod1" 
hand_fullscr "key 13 mod2" 
hand_pause "key 19 mod2" 
hand_mapper "key 282 mod1" 
hand_speedlock "key 293 mod2" 
hand_recwave "key 287 mod1" 
hand_caprawmidi "key 289 mod1 mod2" 
hand_scrshot "key 286 mod1" 
hand_video "key 286 mod1 mod2" 
hand_decfskip "key 288 mod1" 
hand_incfskip "key 289 mod1" 
hand_cycledown "key 292 mod1" 
hand_cycleup "key 293 mod1" 
hand_caprawopl "key 288 mod1 mod2" 
hand_swapimg "key 285 mod1" 

key_esc "key 27" 
key_f1 "key 282" 
key_f2 "key 283" 
key_f3 "key 284" 
key_f4 "key 285" 
key_f5 "key 286" 
key_f6 "key 287" 
key_f7 "key 288" 
key_f8 "key 289" 
key_f9 "key 290" 
key_f10 "key 291" 
key_f11 "key 292" 
key_f12 "key 293" 
key_grave "key 96" 

key_1 "key 49" 
key_2 "key 50" 

key_3 "key 51" 
key_4 "key 52" 
key_5 "key 53" 
key_6 "key 54" 
key_7 "key 55" 
key_8 "key 56" 
key_9 "key 57" 
key_0 "key 48" 
key_minus 
key_equals "key 61" 
key_bspace "key 8" 
key_tab "key 9" 
key_w "key 273" 
key_e "key 101" 
key_r "key 114" 
key_t 
key_y "key 121" 
key_u "key 117" 
key_o "key 111" 
key_p "key 112" 
key_lbracket "key 91" 
key_rbracket "key 93" "key 116" 
key_enter "key 13" 
key_capslock "key 301" 
key_s "key 274" 
key_d "key 275" 
key_f "key 102" 
key_g 
key_h 
key_semicolon "key 59" 
key_quote "key 39" "key 98" 
key_backslash "key 92" 
key_lshift "key 304" 
key_lessthan "key 60" 
key_x "key 120" 
key_v "key 118" 
key_b 
key_m 
key_comma "key 44" 
key_period 
key_slash 

key_lctrl "key 45" "key 47" 
key_lalt "key 46" 
key_space "key 32" 
key_ralt "key 307" 
key_rctrl "key 305" 
key_printscreen "key 316" 
key_scrolllock "key 302" 
key_pause "key 19" 
key_insert "key 277" 
key_home "key 278" 
key_pageup "key 280" 
key_delete "key 127" 
key_end "key 279" 
key_pagedown "key 281" 


key_numlock "key 300" 
key_kp_divide "key 267" 
key_kp_multiply "key 268" 
key_kp_minus "key 269" 
key_kp_7 "key 263" 
key_kp_8 "key 264" 
key_kp_9 "key 265" 
key_kp_plus "key 270" 
key_kp_4 "key 260" 
key_kp_5 "key 261" 
key_kp_6 "key 262" 
key_kp_1 "key 257" 
key_kp_2 "key 258" 
key_kp_3 "key 259" 
key_kp_enter "key 271" 
key_kp_0 "key 256" 
key_kp_period "key 266" 

jbutton_0_1 "key 109" 


jbutton_0_2 
jbutton_0_3 
jbutton_1_0 "key 110" 
jbutton_1_1 "key 109" 
jaxis_0_2- 
jaxis_0_2+ 
jaxis_0_3- 
jaxis_0_3+ 
jaxis_1_0- "key 106" 
jaxis_1_0+ "key 108" 
jaxis_1_1- "key 105" 
jaxis_1_1+ "key 107" 
jbutton_0_4 
jbutton_0_5 
jhat_0_0_0 
jhat_0_0_3 
jhat_0_0_2 
jhat_0_0_1 

mod_1 "key 305" "key 306" 
mod_2 "key 307" "key 308" 
mod_3 

key_up 
key_down 
key_left 
key_right 
key_rshift 
key_i 
key_j 
key_k 
key_l 
key_n 
key_q "key 113" 
key_z "key 122" 
key_c "key 99" 
key_a "key 276" 
jaxis_0_1- "key 105" 
jaxis_0_1+ "key 107" 
jaxis_0_0- "key 106" 
jaxis_0_0+ "key 108" 
jbutton_0_0 "key 110"

# Rise of the Robots Netplay 0.5
# P1 physical arrows -> original P1 W/S/A/D
# P1 physical -/. -> original P1 LeftCtrl/LeftAlt
# P2 hidden injected I/K/J/L/N/M -> virtual DOS joystick(s).
# The remote joystick is mirrored to both DOS joystick slots so Rise works whether it reads joystick 1 or joystick 2 for Player 2.
)MAP";


bool validate_original_game(const std::string& game_dir,std::string& error){
    if(!fs::exists(game_dir)){error="Game directory not found: "+game_dir;return false;}
    fs::path exe=fs::path(game_dir)/"RISE.EXE";
    fs::path cfg=fs::path(game_dir)/"RISE.CFG";
    if(!fs::exists(exe)){error="Original RISE.EXE not found: "+exe.string();return false;}
    if(!fs::exists(cfg)){error="Original RISE.CFG not found: "+cfg.string();return false;}
    return true;
}

static bool write_netplay_mapper(const std::string& game_dir,std::string& mapper_path,std::string& error){
    fs::path p=fs::path(game_dir)/"rise-netplay.map";
    std::ofstream out(p,std::ios::binary|std::ios::trunc);
    if(!out){error="Could not write mapper: "+p.string();return false;}
    out<<kRiseMapper;
    if(!out){error="Could not finish mapper: "+p.string();return false;}
    mapper_path=p.string();
    return true;
}

bool prepare_native_config(const LaunchOptions& o,std::string& generated_conf,std::string& error){
    if(o.conf.empty()||!fs::exists(o.conf)){error="Config not found: "+o.conf;return false;}
    std::string mapper_path;
    if(!write_netplay_mapper(o.game_dir,mapper_path,error)) return false;
    std::ifstream in(o.conf);if(!in){error="Could not open config: "+o.conf;return false;}
    fs::path outpath=fs::path(o.game_dir)/"rise-netplay-native.conf";
    std::ofstream out(outpath,std::ios::trunc);if(!out){error="Could not write native config: "+outpath.string();return false;}
#ifdef _WIN32
    int screen_w=GetSystemMetrics(SM_CXSCREEN),screen_h=GetSystemMetrics(SM_CYSCREEN);
#else
    int screen_w=1440,screen_h=1080;
#endif
    int target_w=screen_w,target_h=(int)((long long)target_w*3/4);
    if(target_h>screen_h){target_h=screen_h;target_w=(int)((long long)target_h*4/3);}
    if(target_w<640)target_w=640;if(target_h<480)target_h=480;
    const std::string windowres=std::to_string(target_w)+"x"+std::to_string(target_h);

    std::string section,line;bool saw_sdl=false,saw_joy=false;
    bool fscr=false,fdouble=false,wres=false,output=false,autolock=false,mapper=false;
    bool jtype=false,timed=false,autofire=false,swap34=false,buttonwrap=false;
    auto flush=[&](){
        if(section=="sdl"){
            if(!fscr){out<<"fullscreen=false\n";fscr=true;}
            if(!fdouble){out<<"fulldouble=false\n";fdouble=true;}
            if(!wres){out<<"windowresolution="<<windowres<<"\n";wres=true;}
            if(!output){out<<"output=opengl\n";output=true;}
            if(!autolock){out<<"autolock=false\n";autolock=true;}
            if(!mapper){out<<"mapperfile=rise-netplay.map\n";mapper=true;}
        }else if(section=="joystick"){
            if(!jtype){out<<"joysticktype=2axis\n";jtype=true;}
            if(!timed){out<<"timed=false\n";timed=true;}
            if(!autofire){out<<"autofire=false\n";autofire=true;}
            if(!swap34){out<<"swap34=false\n";swap34=true;}
            if(!buttonwrap){out<<"buttonwrap=false\n";buttonwrap=true;}
        }
    };
    while(std::getline(in,line)){
        std::string t=trim(line);
        if(!t.empty()&&t.front()=='['&&t.back()==']'){
            flush();
            section=lower(t.substr(1,t.size()-2));
            if(section=="sdl")saw_sdl=true;
            if(section=="joystick")saw_joy=true;
            out<<line<<"\n";continue;
        }
        auto eq=t.find('=');std::string key=(eq==std::string::npos)?"":lower(trim(t.substr(0,eq)));
        if(section=="sdl"){
            if(key=="fullscreen"){out<<"fullscreen=false\n";fscr=true;continue;}
            if(key=="fulldouble"){out<<"fulldouble=false\n";fdouble=true;continue;}
            if(key=="windowresolution"){out<<"windowresolution="<<windowres<<"\n";wres=true;continue;}
            if(key=="output"){out<<"output=opengl\n";output=true;continue;}
            if(key=="autolock"){out<<"autolock=false\n";autolock=true;continue;}
            if(key=="mapperfile"){out<<"mapperfile=rise-netplay.map\n";mapper=true;continue;}
        }else if(section=="joystick"){
            if(key=="joysticktype"){out<<"joysticktype=2axis\n";jtype=true;continue;}
            if(key=="timed"){out<<"timed=false\n";timed=true;continue;}
            if(key=="autofire"){out<<"autofire=false\n";autofire=true;continue;}
            if(key=="swap34"){out<<"swap34=false\n";swap34=true;continue;}
            if(key=="buttonwrap"){out<<"buttonwrap=false\n";buttonwrap=true;continue;}
        }
        out<<line<<"\n";
    }
    flush();
    if(!saw_sdl)out<<"\n[sdl]\nfullscreen=false\nfulldouble=false\nwindowresolution="<<windowres<<"\noutput=opengl\nautolock=false\nmapperfile=rise-netplay.map\n";
    if(!saw_joy)out<<"\n[joystick]\njoysticktype=2axis\ntimed=false\nautofire=false\nswap34=false\nbuttonwrap=false\n";
    out<<"\n# Rise of the Robots Netplay 0.5: native P1 keyboard mapping + P2 virtual joypad mirrored to both DOS joystick slots.\n";
    generated_conf=outpath.string();return true;
}

bool launch_dosbox_rise(const LaunchOptions& o,std::string& error){
#ifdef _WIN32
    if(!fs::exists(o.dosbox)){error="DOSBox not found: "+o.dosbox;return false;}
    if(!o.conf.empty()&&!fs::exists(o.conf)){error="Config not found: "+o.conf;return false;}
    if(!o.program.empty()&&!fs::exists(o.program)){error="Program not found: "+o.program;return false;}
    std::string conf_to_use=o.conf;
    if(o.fullscreen||o.presenter_mode){if(!prepare_native_config(o,conf_to_use,error))return false;}
    std::string cmd=q(o.dosbox);
    if(!conf_to_use.empty())cmd+=" -conf "+q(conf_to_use);
    if(!o.program.empty())cmd+=" "+q(o.program);
    if(o.noconsole)cmd+=" -noconsole";
    if(o.exit_when_done)cmd+=" -exit";
    STARTUPINFOA si{};si.cb=sizeof(si);PROCESS_INFORMATION pi{};std::string mut=cmd;
    if(!CreateProcessA(nullptr,mut.data(),nullptr,nullptr,FALSE,0,nullptr,o.game_dir.c_str(),&si,&pi)){error="CreateProcess failed: "+std::to_string(GetLastError());return false;}
    CloseHandle(pi.hThread);CloseHandle(pi.hProcess);return true;
#else
    error="Windows only";return false;
#endif
}
