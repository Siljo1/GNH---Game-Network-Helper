#include "launcher.h"
#include <filesystem>
#include <fstream>
#include <algorithm>
#include <cctype>
#include <cstdint>
#include <iostream>
#include <sstream>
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

// Leave explicit fixed speeds, auto mode and custom percentages alone. Only
// the old unrestricted max/100% default gets the headroom tested on the HOST.
static std::string native_host_cycles(const std::string& value){
    std::istringstream words(value);
    std::string mode,next;
    if(!(words>>mode) || lower(mode)!="max")return value;
    if(!(words>>next))return "max 80%";
    if(lower(next)=="limit"){
        std::string rest;std::getline(words,rest);
        return "max 80% limit"+rest;
    }
    if(next=="100%"){
        std::string rest;std::getline(words,rest);
        return "max 80%"+rest;
    }
    return value;
}

bool validate_original_game(const std::string& game_dir,std::string& error){
    if(!fs::exists(game_dir)){error="Game directory not found: "+game_dir;return false;}
    fs::path exe=fs::path(game_dir)/"dsj.exe";
    if(!fs::exists(exe)){error="Original dsj.exe not found: "+exe.string();return false;}
    return true;
}

bool prepare_presenter_config(const LaunchOptions& o,std::string& generated_conf,std::string& error){
    if(o.conf.empty() || !fs::exists(o.conf)){error="Config not found: "+o.conf;return false;}
    std::ifstream in(o.conf);
    if(!in){error="Could not open config: "+o.conf;return false;}

    fs::path outpath=fs::path(o.game_dir)/"dsj-netplay-presenter.conf";
    std::ofstream out(outpath,std::ios::trunc);
    if(!out){error="Could not write presenter config: "+outpath.string();return false;}

    std::string section,line;
    bool saw_sdl=false;
    bool wrote_fullscreen=false,wrote_fulldouble=false,wrote_fullresolution=false;
    bool wrote_windowresolution=false,wrote_output=false,wrote_autolock=false;

    auto flush_missing_sdl=[&](){
        if(section=="sdl"){
            if(!wrote_fullscreen){out<<"fullscreen=false\n";wrote_fullscreen=true;}
            if(!wrote_fulldouble){out<<"fulldouble=false\n";wrote_fulldouble=true;}
            if(!wrote_fullresolution){out<<"fullresolution=original\n";wrote_fullresolution=true;}
            if(!wrote_windowresolution){out<<"windowresolution=original\n";wrote_windowresolution=true;}
            if(!wrote_output){out<<"output=opengl\n";wrote_output=true;}
            if(!wrote_autolock){out<<"autolock=false\n";wrote_autolock=true;}
        }
    };

    while(std::getline(in,line)){
        std::string t=trim(line);
        if(!t.empty() && t.front()=='[' && t.back()==']'){
            flush_missing_sdl();
            section=lower(t.substr(1,t.size()-2));
            if(section=="sdl") saw_sdl=true;
            out<<line<<"\n";
            continue;
        }
        auto eq=t.find('=');
        std::string key=(eq==std::string::npos)?"":lower(trim(t.substr(0,eq)));
        if(section=="sdl" && key=="fullscreen"){out<<"fullscreen=false\n";wrote_fullscreen=true;continue;}
        if(section=="sdl" && key=="fulldouble"){out<<"fulldouble=false\n";wrote_fulldouble=true;continue;}
        if(section=="sdl" && key=="fullresolution"){out<<"fullresolution=original\n";wrote_fullresolution=true;continue;}
        if(section=="sdl" && key=="windowresolution"){out<<"windowresolution=original\n";wrote_windowresolution=true;continue;}
        if(section=="sdl" && key=="output"){out<<"output=opengl\n";wrote_output=true;continue;}
        if(section=="sdl" && key=="autolock"){out<<"autolock=false\n";wrote_autolock=true;continue;}
        out<<line<<"\n";
    }
    flush_missing_sdl();
    if(!saw_sdl){
        out<<"\n[sdl]\nfullscreen=false\nfulldouble=false\nfullresolution=original\n"
              "windowresolution=original\noutput=opengl\nautolock=false\n";
    }
    out<<"\n# Deluxe Ski Jump Netplay 0.9: legacy presenter config helper retained but native mode does not use it.\n";
    generated_conf=outpath.string();
    return true;
}



bool prepare_native_config(const LaunchOptions& o,std::string& generated_conf,std::string& error){
    if(o.conf.empty() || !fs::exists(o.conf)){error="Config not found: "+o.conf;return false;}
    std::ifstream in(o.conf);
    if(!in){error="Could not open config: "+o.conf;return false;}

    fs::path outpath=fs::path(o.game_dir)/"dsj-netplay-native.conf";
    std::ofstream out(outpath,std::ios::trunc);
    if(!out){error="Could not write native config: "+outpath.string();return false;}

    // 0.9 deliberately runs the REAL DOSBox window in compositor/windowed mode
    // and then removes its borders after launch. This keeps Player 1 on DOSBox's
    // native SDL mouse path, but unlike exclusive fullscreen it is visible to GDI
    // capture, so remote viewers do not receive black frames.
#ifdef _WIN32
    int screen_w=GetSystemMetrics(SM_CXSCREEN);
    int screen_h=GetSystemMetrics(SM_CYSCREEN);
#else
    int screen_w=1440,screen_h=1080;
#endif
    int target_w=screen_w;
    int target_h=(int)((int64_t)target_w*3/4);
    if(target_h>screen_h){target_h=screen_h;target_w=(int)((int64_t)target_h*4/3);}
    if(target_w<640)target_w=640;
    if(target_h<480)target_h=480;
    const std::string windowres=std::to_string(target_w)+"x"+std::to_string(target_h);

    std::string section,line;
    std::string effective_cycles="not specified (DOSBox default)";
    bool cycles_adjusted=false;
    bool saw_sdl=false;
    bool wrote_fullscreen=false,wrote_fulldouble=false,wrote_windowresolution=false;
    bool wrote_output=false,wrote_autolock=false,wrote_sensitivity=false;
    auto flush_missing_sdl=[&](){
        if(section=="sdl"){
            if(!wrote_fullscreen){out<<"fullscreen=false\n";wrote_fullscreen=true;}
            if(!wrote_fulldouble){out<<"fulldouble=false\n";wrote_fulldouble=true;}
            if(!wrote_windowresolution){out<<"windowresolution="<<windowres<<"\n";wrote_windowresolution=true;}
            if(!wrote_output){out<<"output=opengl\n";wrote_output=true;}
            if(!wrote_autolock){out<<"autolock=true\n";wrote_autolock=true;}
            if(!wrote_sensitivity){out<<"sensitivity=15\n";wrote_sensitivity=true;}
        }
    };

    while(std::getline(in,line)){
        std::string t=trim(line);
        if(!t.empty() && t.front()=='[' && t.back()==']'){
            flush_missing_sdl();
            section=lower(t.substr(1,t.size()-2));
            if(section=="sdl") saw_sdl=true;
            out<<line<<"\n";
            continue;
        }
        auto eq=t.find('=');
        std::string key=(eq==std::string::npos)?"":lower(trim(t.substr(0,eq)));
        if(section=="sdl" && key=="fullscreen"){out<<"fullscreen=false\n";wrote_fullscreen=true;continue;}
        if(section=="sdl" && key=="fulldouble"){out<<"fulldouble=false\n";wrote_fulldouble=true;continue;}
        if(section=="sdl" && key=="windowresolution"){out<<"windowresolution="<<windowres<<"\n";wrote_windowresolution=true;continue;}
        if(section=="sdl" && key=="output"){out<<"output=opengl\n";wrote_output=true;continue;}
        if(section=="sdl" && key=="autolock"){out<<"autolock=true\n";wrote_autolock=true;continue;}
        if(section=="sdl" && key=="sensitivity"){out<<"sensitivity=15\n";wrote_sensitivity=true;continue;}
        if(section=="cpu" && key=="cycles"){
            const std::string original=trim(t.substr(eq+1));
            effective_cycles=native_host_cycles(original);
            if(effective_cycles!=original){
                cycles_adjusted=true;
                out<<"cycles="<<effective_cycles<<"\n";
                continue;
            }
        }
        out<<line<<"\n";
    }
    flush_missing_sdl();
    if(!saw_sdl){
        out<<"\n[sdl]\nfullscreen=false\nfulldouble=false\nwindowresolution="<<windowres
           <<"\noutput=opengl\nautolock=true\nsensitivity=15\n";
    }
    out<<"\n# Deluxe Ski Jump Netplay 1.6.1: native borderless display; unrestricted max CPU defaults to 80%.\n";
    out.close();
    if(!out){error="Could not finish native config: "+outpath.string();return false;}
    generated_conf=outpath.string();
    std::cout<<"[DOSBOX CONFIG] DSJ 1.6.1 source=\""<<o.conf<<"\" generated=\""<<generated_conf
             <<"\" cycles="<<effective_cycles
             <<(cycles_adjusted?"; unrestricted max changed to the 80% HOST default":"; source CPU setting preserved")<<"\n";
    return true;
}

bool launch_dosbox_dsj(const LaunchOptions& o,std::string& error){
#ifdef _WIN32
    if(!fs::exists(o.dosbox)){error="DOSBox not found: "+o.dosbox;return false;}
    if(!o.conf.empty()&&!fs::exists(o.conf)){error="Config not found: "+o.conf;return false;}
    if(!o.batch.empty()&&!fs::exists(o.batch)){error="Batch not found: "+o.batch;return false;}

    std::string conf_to_use=o.conf;
    if(o.presenter_mode){
        if(!prepare_presenter_config(o,conf_to_use,error))return false;
    }else if(o.fullscreen){
        if(!prepare_native_config(o,conf_to_use,error))return false;
    }
    std::string cmd=q(o.dosbox);
    if(!conf_to_use.empty()) cmd += " -conf "+q(conf_to_use);
    if(!o.batch.empty()) cmd += " "+q(o.batch);
    if(o.noconsole) cmd += " -noconsole";
    if(o.exit_when_done) cmd += " -exit";
    STARTUPINFOA si{};si.cb=sizeof(si);PROCESS_INFORMATION pi{};
    std::string mut=cmd;
    if(!CreateProcessA(nullptr,mut.data(),nullptr,nullptr,FALSE,0,nullptr,o.game_dir.c_str(),&si,&pi)){
        error="CreateProcess failed: "+std::to_string(GetLastError());return false;
    }
    CloseHandle(pi.hThread);CloseHandle(pi.hProcess);return true;
#else
    error="Windows only";return false;
#endif
}
