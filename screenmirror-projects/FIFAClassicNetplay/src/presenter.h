#pragma once
#include <string>

class LocalPresenter {
public:
    struct Impl;
    bool start(std::string& error);
    void stop();
    ~LocalPresenter(){ stop(); }
private:
    Impl* p_ = nullptr;
};
