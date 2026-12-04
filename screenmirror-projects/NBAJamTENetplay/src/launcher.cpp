#include "launcher.h"
#include <filesystem>
#include <fstream>
#include <algorithm>
#include <cctype>
#include <vector>
#include <iostream>
#ifdef _WIN32
#include <windows.h>
#endif
namespace fs=std::filesystem;

static std::string q(const std::string&s){return "\""+s+"\"";}
static std::string trim(std::string s){
    auto notsp=[](unsigned char c){return !std::isspace(c);};
    s.erase(s.begin(),std::find_if(s.begin(),s.end(),notsp));
    s.erase(std::find_if(s.rbegin(),s.rend(),notsp).base(),s.end());
    return s;
}
static std::string lower(std::string s){
    std::transform(s.begin(),s.end(),s.begin(),[](unsigned char c){return (char)std::tolower(c);});
    return s;
}


bool validate_original_game(const std::string& game_dir,std::string& error){
    if(!fs::exists(game_dir)){error="Game directory not found: "+game_dir;return false;}
    fs::path jam=fs::path(game_dir)/"JAM.COM";
    fs::path front=fs::path(game_dir)/")-----(.EXE";
    fs::path game=fs::path(game_dir)/"(O)_(-).EXE";
    if(!fs::exists(jam)){error="Original JAM.COM not found: "+jam.string();return false;}
    if(!fs::exists(front)){error="Original NBA Jam TE front-end EXE not found: "+front.string();return false;}
    if(!fs::exists(game)){error="Original NBA Jam TE game EXE not found: "+game.string();return false;}
    return true;
}

static bool starts_event(const std::string& line,const std::string& event){
    std::string t=trim(line);
    if(t.size()<event.size()) return false;
    if(lower(t.substr(0,event.size()))!=lower(event)) return false;
    return t.size()==event.size() || std::isspace((unsigned char)t[event.size()]);
}

static bool prepare_nba_mapper(const LaunchOptions& o,const std::string& source_conf,std::string& generated_mapper,std::string& error){
    fs::path confp(source_conf);
    fs::path base;
    std::string mapper_name="mapper-0.74.map";
    {
        std::ifstream ci(source_conf);
        std::string sec,line;
        while(std::getline(ci,line)){
            std::string t=trim(line);
            if(!t.empty()&&t.front()=='['&&t.back()==']'){
                sec=lower(t.substr(1,t.size()-2));
                continue;
            }
            auto eq=t.find('=');
            if(sec=="sdl"&&eq!=std::string::npos&&lower(trim(t.substr(0,eq)))=="mapperfile")
                mapper_name=trim(t.substr(eq+1));
        }
    }

    std::vector<fs::path> candidates;
    fs::path mp(mapper_name);
    if(mp.is_absolute()) candidates.push_back(mp);
    else {
        candidates.push_back(confp.parent_path()/mp);
        candidates.push_back(fs::path(o.game_dir)/mp);
        candidates.push_back(fs::path(o.dosbox).parent_path()/mp);
    }
    candidates.push_back(fs::path(o.game_dir).parent_path()/"fifa"/"fifa-netplay.map");
    for(const auto& c:candidates){ if(fs::exists(c)){base=c;break;} }
    if(base.empty()){
        error="Could not find a base DOSBox mapper. Put mapper-0.74.map next to nba.conf, or keep the working FIFA fifa-netplay.map in the sibling fifa folder.";
        return false;
    }

    fs::path outp=fs::path(o.game_dir)/"nbajamte-netplay.map";
    std::ifstream in(base);
    std::ofstream out(outp,std::ios::trunc);
    if(!in||!out){error="Could not create NBA Jam TE mapper: "+outp.string();return false;}

    // 1.6: use the joystick ONLY as a calibration helper. Gameplay is keyboard-vs-keyboard.
    // P1 stays on the existing keyboard layout. P2 uses W/A/S/D + B/N/M.
    // PC3 is translated by the netplay host to that P2 keyboard layout.
    // Calibration-only joystick keys are isolated from the DOS keyboard:
    // J/L/I/K = left/right/up/down and O = calibration FIRE (bound to all gamepad buttons).
    const std::vector<std::string> replaced={
        "key_up","key_down","key_left","key_right","key_rshift","key_minus","key_period",
        "key_w","key_a","key_s","key_d","key_b","key_n","key_m",
        "key_i","key_j","key_k","key_l","key_o",
        "jaxis_0_0-","jaxis_0_0+","jaxis_0_1-","jaxis_0_1+",
        "jaxis_0_2-","jaxis_0_2+","jaxis_0_3-","jaxis_0_3+",
        "jaxis_1_0-","jaxis_1_0+","jaxis_1_1-","jaxis_1_1+",
        "jbutton_0_0","jbutton_0_1","jbutton_0_2","jbutton_0_3","jbutton_0_4","jbutton_0_5",
        "jbutton_1_0","jbutton_1_1"
    };

    // Remove inherited aliases for every key whose role we define explicitly.
    const int reserved_keycodes[] = {
        273,274,275,276, // arrows
        303,45,46,      // Right Shift, '-', '.'
        119,97,115,100,98,110,109, // W/A/S/D + B/N/M
        105,106,107,108,111 // calibration I/J/K/L + O
    };
    auto contains_reserved_bind=[&](const std::string& l){
        for(int code:reserved_keycodes){
            const std::string needle="\"key "+std::to_string(code)+"\"";
            if(l.find(needle)!=std::string::npos) return true;
        }
        return false;
    };

    std::string line;
    while(std::getline(in,line)){
        bool skip=false;
        for(const auto& e:replaced) if(starts_event(line,e)){skip=true;break;}
        if(!skip && contains_reserved_bind(line)) skip=true;
        if(!skip) out<<line<<"\n";
    }

    // P1 keyboard -- unchanged from the user's current layout.
    out<<"key_up \"key 273\"\n";
    out<<"key_down \"key 274\"\n";
    out<<"key_left \"key 276\"\n";
    out<<"key_right \"key 275\"\n";
    out<<"key_rshift \"key 303\"\n";
    out<<"key_minus \"key 45\"\n";
    out<<"key_period \"key 46\"\n";

    // P2 keyboard -- configure NBA Jam TE to use exactly these keys.
    out<<"key_w \"key 119\"\n";
    out<<"key_a \"key 97\"\n";
    out<<"key_s \"key 115\"\n";
    out<<"key_d \"key 100\"\n";
    out<<"key_b \"key 98\"\n";
    out<<"key_n \"key 110\"\n";
    out<<"key_m \"key 109\"\n";

    // Calibration keys must not also enter DOS as keyboard characters.
    out<<"key_i\nkey_j\nkey_k\nkey_l\nkey_o\n";

    // One calibration-only virtual gamepad.
    out<<"jaxis_0_0- \"key 106\"\n"; // J = LEFT
    out<<"jaxis_0_0+ \"key 108\"\n"; // L = RIGHT
    out<<"jaxis_0_1- \"key 105\"\n"; // I = UP
    out<<"jaxis_0_1+ \"key 107\"\n"; // K = DOWN
    // O drives all three gamepad buttons during calibration. NBA Jam only needs a FIRE press,
    // and this keeps calibration independent of which joystick button it recognizes as FIRE.
    out<<"jbutton_0_0 \"key 111\"\n";
    out<<"jbutton_0_1 \"key 111\"\n";
    out<<"jbutton_0_2 \"key 111\"\n";
    out<<"jbutton_0_3\n";

    // No second joystick is needed at all in 1.6.
    out<<"jaxis_1_0-\njaxis_1_0+\njaxis_1_1-\njaxis_1_1+\n";
    out<<"jbutton_1_0\njbutton_1_1\n";

    generated_mapper=outp.string();
    std::cout<<"Generated calibration-gamepad + two-keyboard mapper: "<<generated_mapper<<" (base: "<<base.string()<<")\n";
    return true;
}

bool prepare_borderless_config(const LaunchOptions& o,std::string& generated_conf,std::string& error){
    if(o.conf.empty() || !fs::exists(o.conf)){error="Config not found: "+o.conf;return false;}
    std::ifstream in(o.conf);
    if(!in){error="Could not open config: "+o.conf;return false;}

    std::string generated_mapper;
    if(!prepare_nba_mapper(o,o.conf,generated_mapper,error)) return false;

    fs::path outpath=fs::path(o.game_dir)/"nbajamte-netplay-native.conf";
    std::ofstream out(outpath,std::ios::trunc);
    if(!out){error="Could not write native config: "+outpath.string();return false;}

#ifdef _WIN32
    int screen_w=GetSystemMetrics(SM_CXSCREEN), screen_h=GetSystemMetrics(SM_CYSCREEN);
#else
    int screen_w=1440, screen_h=1080;
#endif
    int target_w=screen_w;
    int target_h=(int)((long long)target_w*3/4);
    if(target_h>screen_h){target_h=screen_h;target_w=(int)((long long)target_h*4/3);}
    if(target_w<640)target_w=640; if(target_h<480)target_h=480;
    const std::string windowres=std::to_string(target_w)+"x"+std::to_string(target_h);

    std::string section,line;
    bool saw_sdl=false,saw_joystick=false;
    bool wrote_fullscreen=false,wrote_fulldouble=false,wrote_fullresolution=false;
    bool wrote_windowresolution=false,wrote_output=false,wrote_mapper=false;
    bool wrote_joytype=false,wrote_timed=false;

    auto flush_section=[&](){
        if(section=="sdl"){
            if(!wrote_fullscreen){out<<"fullscreen=false\n";wrote_fullscreen=true;}
            if(!wrote_fulldouble){out<<"fulldouble=false\n";wrote_fulldouble=true;}
            if(!wrote_fullresolution){out<<"fullresolution=original\n";wrote_fullresolution=true;}
            if(!wrote_windowresolution){out<<"windowresolution="<<windowres<<"\n";wrote_windowresolution=true;}
            if(!wrote_output){out<<"output=opengl\n";wrote_output=true;}
            if(!wrote_mapper){out<<"mapperfile="<<generated_mapper<<"\n";wrote_mapper=true;}
        } else if(section=="joystick"){
            if(!wrote_joytype){out<<"joysticktype=4axis\n";wrote_joytype=true;}
            if(!wrote_timed){out<<"timed=true\n";wrote_timed=true;}
        }
    };

    while(std::getline(in,line)){
        std::string t=trim(line);
        if(!t.empty() && t.front()=='[' && t.back()==']'){
            flush_section();
            section=lower(t.substr(1,t.size()-2));
            if(section=="sdl") saw_sdl=true;
            if(section=="joystick") saw_joystick=true;
            out<<line<<"\n";
            continue;
        }
        auto eq=t.find('=');
        std::string key=(eq==std::string::npos)?"":lower(trim(t.substr(0,eq)));
        if(section=="sdl" && key=="fullscreen"){out<<"fullscreen=false\n";wrote_fullscreen=true;continue;}
        if(section=="sdl" && key=="fulldouble"){out<<"fulldouble=false\n";wrote_fulldouble=true;continue;}
        if(section=="sdl" && key=="fullresolution"){out<<"fullresolution=original\n";wrote_fullresolution=true;continue;}
        if(section=="sdl" && key=="windowresolution"){out<<"windowresolution="<<windowres<<"\n";wrote_windowresolution=true;continue;}
        if(section=="sdl" && key=="output"){out<<"output=opengl\n";wrote_output=true;continue;}
        if(section=="sdl" && key=="mapperfile"){out<<"mapperfile="<<generated_mapper<<"\n";wrote_mapper=true;continue;}
        if(section=="joystick" && key=="joysticktype"){out<<"joysticktype=4axis\n";wrote_joytype=true;continue;}
        if(section=="joystick" && key=="timed"){out<<"timed=true\n";wrote_timed=true;continue;}
        out<<line<<"\n";
    }
    flush_section();

    if(!saw_sdl){
        out<<"\n[sdl]\n"
              "fullscreen=false\n"
              "fulldouble=false\n"
              "fullresolution=original\n"
              "windowresolution="<<windowres<<"\n"
              "output=opengl\n"
              "mapperfile="<<generated_mapper<<"\n";
    }
    if(!saw_joystick){
        out<<"\n[joystick]\n"
              "joysticktype=4axis\n";
        out<<"timed=true\n";
        out<<              "autofire=false\n"
              "swap34=false\n"
              "buttonwrap=false\n";
    }
    out<<"\n# NBA Jam TE Netplay 1.8: native borderless 4:3 + calibration-only 4axis gamepad + keyboard gameplay.\n";
    generated_conf=outpath.string();
    return true;
}

bool launch_dosbox_game(const LaunchOptions& o,std::string& error){
#ifdef _WIN32
    if(!fs::exists(o.dosbox)){error="DOSBox not found: "+o.dosbox;return false;}
    if(!o.conf.empty()&&!fs::exists(o.conf)){error="Config not found: "+o.conf;return false;}
    if(!o.batch.empty()&&!fs::exists(o.batch)){error="Batch not found: "+o.batch;return false;}

    std::string conf_to_use=o.conf;
    if(o.borderless){
        if(!prepare_borderless_config(o,conf_to_use,error)) return false;
    }

    std::string cmd=q(o.dosbox);
    if(!conf_to_use.empty()) cmd += " -conf "+q(conf_to_use);
    if(!o.batch.empty()) cmd += " "+q(o.batch);
    if(o.fullscreen && !o.borderless) cmd += " -fullscreen";
    if(o.noconsole) cmd += " -noconsole";
    if(o.exit_when_done) cmd += " -exit";
    STARTUPINFOA si{}; si.cb=sizeof(si); PROCESS_INFORMATION pi{};
    std::string mut=cmd;
    if(!CreateProcessA(nullptr,mut.data(),nullptr,nullptr,FALSE,0,nullptr,o.game_dir.c_str(),&si,&pi)){
        error="CreateProcess failed: "+std::to_string(GetLastError()); return false;
    }
    CloseHandle(pi.hThread); CloseHandle(pi.hProcess); return true;
#else
    error="Windows only"; return false;
#endif
}
