#pragma once
#include <cstdint>
#include <functional>
#include <string>
#include <atomic>
#include <thread>

struct RemoteMouseEvent{
    int player=2;           // remote player number, 2..8
    int dx=0;
    int dy=0;
    uint32_t buttons=0;     // bit0 left, bit1 right, bit2 middle
    uint32_t commands=0;
};
enum RemoteMouseCommands:uint32_t{RM_CLOSE=1u<<0,RM_TAKE_TURN=1u<<1};

class RemoteMouseHost{
public:
    bool start(uint16_t port,std::function<void(const RemoteMouseEvent&)> cb);
    void stop();
    bool player_connected(int player) const;
    ~RemoteMouseHost(){stop();}
private:
    std::atomic<bool> run_{false};std::thread th_;
    std::atomic<uint32_t> connected_mask_{0};
};

class RemoteMouseJoin{
public:
    bool start(const std::string& host,uint16_t port,int player);
    void stop();
    ~RemoteMouseJoin(){stop();}
private:
    std::atomic<bool> run_{false};
    std::thread send_th_,capture_th_;
    std::atomic<int32_t> total_dx_{0},total_dy_{0};
    std::atomic<uint32_t> buttons_{0},commands_{0};
    std::atomic<uint64_t> last_raw_tick_{0};
    std::string host_;uint16_t port_{};int player_=2;
};
