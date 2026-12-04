#include "mapper.h"
#include <fstream>
#include <sstream>
#include <string>
#include <vector>
#include <unordered_map>

static bool starts_event(const std::string& line,const std::string& event){
    if(line.size()<event.size()) return false;
    if(line.compare(0,event.size(),event)!=0) return false;
    return line.size()==event.size() || line[event.size()]==' ' || line[event.size()]=='\t';
}

bool create_netplay_mapper(const std::string& source_mapper,
                           const std::string& output_mapper,
                           std::string& error){
    std::ifstream in(source_mapper);
    if(!in){ error="Cannot open source DOSBox mapper: "+source_mapper; return false; }

    // SDL 1.2 key codes used by DOSBox 0.74 mapper files:
    // I=105 J=106 K=107 L=108 M=109 N=110.
    // These hidden keys become joystick #1 X/Y and buttons 1/2.
    std::unordered_map<std::string,std::string> repl = {
        {"jaxis_0_1-", "jaxis_0_1- \"key 105\""}, // I -> up
        {"jaxis_0_1+", "jaxis_0_1+ \"key 107\""}, // K -> down
        {"jaxis_0_0-", "jaxis_0_0- \"key 106\""}, // J -> left
        {"jaxis_0_0+", "jaxis_0_0+ \"key 108\""}, // L -> right
        {"jbutton_0_0", "jbutton_0_0 \"key 110\""}, // N -> button 1
        {"jbutton_0_1", "jbutton_0_1 \"key 109\""}, // M -> button 2
        // Remove the normal DOS keyboard meaning from hidden transport keys.
        {"key_i", "key_i"}, {"key_j", "key_j"}, {"key_k", "key_k"},
        {"key_l", "key_l"}, {"key_m", "key_m"}, {"key_n", "key_n"}
    };
    std::unordered_map<std::string,bool> seen;
    for(const auto& kv:repl) seen[kv.first]=false;

    std::vector<std::string> lines; std::string line;
    while(std::getline(in,line)){
        bool replaced=false;
        for(const auto& kv:repl){
            if(starts_event(line,kv.first)){
                lines.push_back(kv.second); seen[kv.first]=true; replaced=true; break;
            }
        }
        if(!replaced) lines.push_back(line);
    }
    // Most mapper files already contain all events, but appending missing joystick
    // events makes the patch robust across older mapper files.
    const char* required[] = {"jaxis_0_1-","jaxis_0_1+","jaxis_0_0-","jaxis_0_0+","jbutton_0_0","jbutton_0_1",
                              "key_i","key_j","key_k","key_l","key_m","key_n"};
    for(const char* e:required) if(!seen[e]) lines.push_back(repl[e]);

    std::ofstream out(output_mapper,std::ios::trunc);
    if(!out){ error="Cannot write netplay mapper: "+output_mapper; return false; }
    for(const auto& s:lines) out<<s<<"\n";
    return true;
}
