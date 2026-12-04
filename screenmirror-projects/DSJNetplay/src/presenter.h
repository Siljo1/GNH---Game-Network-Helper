#pragma once
#include <cstdint>
#include <functional>
#include <string>

struct PresenterMouseEvent {
    int dx = 0;              // raw relative X movement
    int dy = 0;              // raw relative Y movement
    uint32_t buttons = 0;    // bit0 left, bit1 right, bit2 middle
};

class LocalPresenter {
public:
    struct Impl;
    bool start(std::string& error, std::function<void(const PresenterMouseEvent&)> mouse_cb = {});
    void stop();
    ~LocalPresenter(){ stop(); }
private:
    Impl* p_ = nullptr;
};
