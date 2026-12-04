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
    fs::path exe=fs::path(game_dir)/"TENNIS.EXE";
    if(!fs::exists(exe)){error="Original TENNIS.EXE not found: "+exe.string();return false;}
    return true;
}

bool prepare_presenter_config(const LaunchOptions& o,std::string& generated_conf,std::string& error){
    if(o.conf.empty() || !fs::exists(o.conf)){error="Config not found: "+o.conf;return false;}
    std::ifstream in(o.conf);
    if(!in){error="Could not open config: "+o.conf;return false;}

    fs::path outpath=fs::path(o.game_dir)/"tennis-netplay-presenter.conf";
    std::ofstream out(outpath,std::ios::trunc);
    if(!out){error="Could not write generated config: "+outpath.string();return false;}

    std::string section,line;
    bool saw_sdl=false;
    bool wrote_fullscreen=false,wrote_fulldouble=false,wrote_fullresolution=false;
    bool wrote_windowresolution=false,wrote_output=false;

    auto flush_missing_sdl_keys=[&](){
        if(section=="sdl"){
            if(!wrote_fullscreen){out<<"fullscreen=false\n";wrote_fullscreen=true;}
            if(!wrote_fulldouble){out<<"fulldouble=false\n";wrote_fulldouble=true;}
            if(!wrote_fullresolution){out<<"fullresolution=original\n";wrote_fullresolution=true;}
            if(!wrote_windowresolution){out<<"windowresolution=original\n";wrote_windowresolution=true;}
            if(!wrote_output){out<<"output=opengl\n";wrote_output=true;}
        }
    };

    while(std::getline(in,line)){
        std::string t=trim(line);
        if(!t.empty() && t.front()=='[' && t.back()==']'){
            flush_missing_sdl_keys();
            section=lower(t.substr(1,t.size()-2));
            if(section=="sdl") saw_sdl=true;
            out<<line<<"\n";
            continue;
        }
        auto eq=t.find('=');
        std::string key=(eq==std::string::npos)?"":lower(trim(t.substr(0,eq)));
        if(section=="sdl" && key=="fullscreen"){
            out<<"fullscreen=false\n";wrote_fullscreen=true;continue;
        }
        if(section=="sdl" && key=="fulldouble"){
            out<<"fulldouble=false\n";wrote_fulldouble=true;continue;
        }
        if(section=="sdl" && key=="fullresolution"){
            out<<"fullresolution=original\n";wrote_fullresolution=true;continue;
        }
        if(section=="sdl" && key=="windowresolution"){
            out<<"windowresolution=original\n";wrote_windowresolution=true;continue;
        }
        if(section=="sdl" && key=="output"){
            out<<"output=opengl\n";wrote_output=true;continue;
        }
        out<<line<<"\n";
    }
    flush_missing_sdl_keys();
    if(!saw_sdl){
        out<<"\n[sdl]\n"
              "fullscreen=false\n"
              "fulldouble=false\n"
              "fullresolution=original\n"
              "windowresolution=original\n"
              "output=opengl\n";
    }
    out<<"\n# International Tennis Netplay: stable windowed DOSBox + 4:3 DWM presenter.\n";
    generated_conf=outpath.string();
    return true;
}


bool prepare_native_config(const LaunchOptions& o,std::string& generated_conf,std::string& error){
    if(o.conf.empty() || !fs::exists(o.conf)){error="Config not found: "+o.conf;return false;}
    std::ifstream in(o.conf);
    if(!in){error="Could not open config: "+o.conf;return false;}

    fs::path outpath=fs::path(o.game_dir)/"tennis-netplay-native.conf";
    std::ofstream out(outpath,std::ios::trunc);
    if(!out){error="Could not write native config: "+outpath.string();return false;}

#ifdef _WIN32
    int screen_w=GetSystemMetrics(SM_CXSCREEN);
    int screen_h=GetSystemMetrics(SM_CYSCREEN);
#else
    int screen_w=1440,screen_h=1080;
#endif
    int target_w=screen_w;
    int target_h=(int)((long long)target_w*3/4);
    if(target_h>screen_h){target_h=screen_h;target_w=(int)((long long)target_h*4/3);}
    if(target_w<640) target_w=640;
    if(target_h<480) target_h=480;
    const std::string windowres=std::to_string(target_w)+"x"+std::to_string(target_h);

    std::string section,line;
    bool saw_sdl=false;
    bool wrote_fullscreen=false,wrote_fulldouble=false,wrote_windowresolution=false;
    bool wrote_output=false,wrote_autolock=false;
    auto flush_missing_sdl=[&](){
        if(section=="sdl"){
            if(!wrote_fullscreen){out<<"fullscreen=false\n";wrote_fullscreen=true;}
            if(!wrote_fulldouble){out<<"fulldouble=false\n";wrote_fulldouble=true;}
            if(!wrote_windowresolution){out<<"windowresolution="<<windowres<<"\n";wrote_windowresolution=true;}
            if(!wrote_output){out<<"output=opengl\n";wrote_output=true;}
            if(!wrote_autolock){out<<"autolock=true\n";wrote_autolock=true;}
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
        out<<line<<"\n";
    }
    flush_missing_sdl();
    if(!saw_sdl){
        out<<"\n[sdl]\nfullscreen=false\nfulldouble=false\nwindowresolution="<<windowres
           <<"\noutput=opengl\nautolock=true\n";
    }
    out<<"\n# International Tennis Netplay 0.3: real DOSBox centered borderless 4:3; native mouse + keyboard, no DWM presenter.\n";
    generated_conf=outpath.string();
    return true;
}

bool launch_dosbox_tennis(const LaunchOptions& o,std::string& error){
#ifdef _WIN32
    if(!fs::exists(o.dosbox)){error="DOSBox not found: "+o.dosbox;return false;}
    if(!o.conf.empty()&&!fs::exists(o.conf)){error="Config not found: "+o.conf;return false;}
    if(!o.batch.empty()&&!fs::exists(o.batch)){error="Batch not found: "+o.batch;return false;}

    std::string conf_to_use=o.conf;
    if(o.presenter_mode){
        if(!prepare_presenter_config(o,conf_to_use,error)) return false;
    }else if(o.fullscreen){
        // "fullscreen" means native borderless 4:3 in 0.3. Do not use
        // DOSBox exclusive fullscreen because PC1 should keep normal SDL input.
        if(!prepare_native_config(o,conf_to_use,error)) return false;
    }

    std::string cmd=q(o.dosbox);
    if(!conf_to_use.empty()) cmd += " -conf "+q(conf_to_use);
    if(!o.batch.empty()) cmd += " "+q(o.batch);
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
