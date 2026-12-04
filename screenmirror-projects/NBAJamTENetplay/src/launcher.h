#pragma once
#include <string>

struct LaunchOptions {
    std::string dosbox;
    std::string game_dir;
    std::string conf;
    std::string batch;
    bool fullscreen=true;
    bool noconsole=true;
    bool exit_when_done=true;
    bool borderless=false;
};

bool validate_original_game(const std::string& game_dir,std::string& error);
bool prepare_borderless_config(const LaunchOptions& o,std::string& generated_conf,std::string& error);
bool launch_dosbox_game(const LaunchOptions& o,std::string& error);
