#pragma once
#include <string>
struct LaunchOptions{std::string dosbox,game_dir,conf,batch;bool fullscreen=true,noconsole=true,exit_when_done=true,presenter_mode=false;};
bool validate_original_game(const std::string&,std::string&);
bool prepare_presenter_config(const LaunchOptions&,std::string&,std::string&);
bool prepare_native_config(const LaunchOptions&,std::string&,std::string&);
bool launch_dosbox_ironman(const LaunchOptions&,std::string&);
