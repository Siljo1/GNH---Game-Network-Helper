#pragma once
#include <cstdint>
#include <functional>
#include <string>
using KeyCallback=std::function<bool(uint16_t,bool)>;
bool start_keyboard_capture(KeyCallback cb);
void stop_keyboard_capture();
bool is_game_control_key(uint16_t vk);
uint16_t map_control_to_hidden_joystick_key(uint16_t vk);
bool inject_key_to_dosbox(uint16_t vk,bool down);
bool dosbox_window_exists();
bool focus_dosbox_window();
bool close_dosbox_window();
bool make_dosbox_borderless_fullscreen(std::string& error);
bool maintain_dosbox_borderless_fullscreen(bool focus_if_recreated, bool& changed, std::string& error);
