#pragma once
#include <atomic>
#include <cstdint>
#include <functional>
#include <string>
#include <thread>
#include <mutex>
#include <unordered_map>
#include <chrono>

struct InputEvent {
    uint32_t seq = 0;
    uint16_t vk = 0;
    uint8_t down = 0;
    uint8_t player = 0;
};

struct NetplayStats {
    uint64_t sent_inputs = 0;
    uint64_t received_inputs = 0;
    uint64_t retransmits = 0;
    uint64_t state_repairs = 0;
    uint64_t duplicate_inputs = 0;
    uint64_t expired_packets = 0;
};

class NetplayPeer {
public:
    using ReceiveFn = std::function<void(const InputEvent&)>;
    ~NetplayPeer();
    bool host(uint16_t port, ReceiveFn receive);
    bool join(const std::string& host, uint16_t port, ReceiveFn receive);
    bool send_input(uint16_t vk, bool down, uint8_t player);
    bool request_sync_enter();
    bool request_sync_start();
    void stop();
    bool connected() const { return connected_.load(); }
    bool peer_alive() const { return peer_alive_.load(); }
    NetplayStats stats() const;

private:
    struct PendingPacket {
        uint8_t bytes[16]{};
        std::chrono::steady_clock::time_point last_sent{};
        int retries = 0;
    };
    bool start_threads(ReceiveFn receive);
    bool send_raw(const void* data, int bytes);
    void receiver_loop(ReceiveFn receive);
    void maintenance_loop();
    void handle_state(uint8_t player, uint32_t seq, uint32_t mask, ReceiveFn receive);

    void* sock_ = nullptr;
    std::atomic<bool> running_{false};
    std::atomic<bool> connected_{false};
    std::atomic<bool> peer_alive_{false};
    std::atomic<uint32_t> next_seq_{1};
    std::atomic<uint32_t> next_state_seq_{1};
    uint32_t peer_addr_ = 0;
    uint16_t peer_port_ = 0;

    std::thread recv_thread_;
    std::thread maintenance_thread_;
    mutable std::mutex send_mutex_;
    mutable std::mutex pending_mutex_;
    mutable std::mutex state_mutex_;
    std::unordered_map<uint32_t, PendingPacket> pending_;
    uint32_t local_state_[3]{};
    uint32_t remote_state_[3]{};
    uint32_t last_input_seq_[3]{};
    uint32_t last_state_seq_[3]{};
    std::chrono::steady_clock::time_point last_peer_seen_{};
    bool warned_timeout_ = false;
    bool is_host_ = false;
    std::atomic<uint32_t> next_sync_id_{1};
    std::atomic<uint32_t> last_sync_commit_{0};
    std::atomic<uint32_t> last_sync_request_{0};
    std::atomic<uint32_t> last_start_commit_{0};
    std::atomic<uint32_t> last_start_request_{0};
    std::atomic<uint32_t> last_input_request_{0};
    std::atomic<uint32_t> last_input_commit_{0};
    ReceiveFn receive_cb_{};

    std::atomic<uint64_t> sent_inputs_{0};
    std::atomic<uint64_t> received_inputs_{0};
    std::atomic<uint64_t> retransmits_{0};
    std::atomic<uint64_t> state_repairs_{0};
    std::atomic<uint64_t> duplicate_inputs_{0};
    std::atomic<uint64_t> expired_packets_{0};
};
