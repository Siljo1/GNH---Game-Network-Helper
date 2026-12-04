#pragma once
#include <cstdint>
#include <functional>
#include <string>
using KeyCallback=std::function<bool(uint16_t,uint16_t,bool)>;
bool start_keyboard_capture(KeyCallback cb);
void stop_keyboard_capture();
bool inject_scancode_to_dosbox(uint16_t scan,bool down,bool extended=false);
bool inject_vk_to_dosbox(uint16_t vk,bool down);
bool inject_mouse_absolute_to_dosbox(int x,int y,uint32_t buttons);
bool dosbox_window_exists();
bool focus_dosbox_window();
bool close_dosbox_window();
bool make_dosbox_borderless_4x3(std::string& error);
