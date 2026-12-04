#pragma once
#include <cstdint>
#include <functional>
#include <string>
#include <atomic>
#include <thread>

class RemoteInputHost {
public:
    // player is 2 or 3. mask is that remote player's complete current state.
    bool start(uint16_t port,std::function<void(uint32_t player,uint32_t mask)> on_state);
    void stop();
    ~RemoteInputHost(){stop();}
private:
    std::atomic<bool> run_{false}; std::thread th_;
};
class RemoteInputJoin {
public:
    bool start(const std::string& host,uint16_t port,uint32_t player=2);
    void set_mask(uint32_t mask);
    void stop();
    ~RemoteInputJoin(){stop();}
private:
    std::atomic<bool> run_{false}; std::atomic<uint32_t> mask_{0}; std::thread th_; std::string host_; uint16_t port_{}; uint32_t player_=2;
};
enum InputBits:uint32_t{B_UP=1u<<0,B_DOWN=1u<<1,B_LEFT=1u<<2,B_RIGHT=1u<<3,B_NITRO=1u<<4,B_ENTER=1u<<5,B_CTRL=1u<<6,B_F9=1u<<7};
uint32_t input_event_to_bit(uint16_t vk,uint16_t scan);
