#pragma once
#include <cstdint>
#include <string>

bool dosbox_window_exists();
bool focus_dosbox_window();
bool close_dosbox_window();
// Turns the *real* DOSBox window into a centered borderless 4:3 window that
// fills the monitor height. No mirror/presenter is used, so native SDL mouse
// input stays smooth while GDI can capture the composited window for JOIN PCs.
bool make_dosbox_borderless_4x3(std::string& error);

// Low-level anti-cheat mouse guard. Player 1 uses DOSBox native mouse input.
// During a remote player's turn, physical PC1 mouse events are blocked while
// tagged SendInput events from the selected remote player are allowed through.
class LocalMouseGuard {
public:
    struct Impl;
    bool start(std::string& error);
    void set_blocked(bool blocked);
    bool blocked() const;
    void stop();
    ~LocalMouseGuard(){stop();}
private:
    Impl* p_=nullptr;
};

// Sends synthetic mouse messages directly to the DOSBox SDL window without
// moving the real Windows cursor. This is critical while a full-screen DWM
// presenter is covering the real, small DOSBox window.
bool inject_mouse_absolute_to_dosbox(int x,int y,uint32_t buttons,uint32_t& applied_buttons);
bool inject_mouse_delta_to_dosbox(int dx,int dy,uint32_t buttons,int& virtual_x,int& virtual_y,uint32_t& applied_buttons);

// Injects remote relative mouse movement/buttons through the normal Windows input
// path so DOSBox/SDL receives them exactly like a real mouse. DOSBox must be focused.
bool inject_remote_mouse_sendinput(int dx,int dy,uint32_t buttons,uint32_t& applied_buttons);
