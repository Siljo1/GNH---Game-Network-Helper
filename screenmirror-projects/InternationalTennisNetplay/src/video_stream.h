#pragma once
#include <cstdint>
#include <string>
class VideoHost { public: bool start(uint16_t port); void stop(); ~VideoHost(){stop();} private: struct Impl; Impl* p_=nullptr; };
class VideoJoin { public: int run(const std::string& host,uint16_t port); };
