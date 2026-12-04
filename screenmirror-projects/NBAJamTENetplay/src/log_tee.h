#pragma once
#include <streambuf>
#include <mutex>
#include <cstring>
#include <cstdlib>
class TeeBuf final:public std::streambuf {
public:
    TeeBuf(std::streambuf* console,std::streambuf* file,std::mutex& lock):console_(console),file_(file),lock_(lock){}
protected:
    int_type overflow(int_type value) override {
        if(traits_type::eq_int_type(value,traits_type::eof()))return traits_type::not_eof(value);
        const char ch=traits_type::to_char_type(value);
        return xsputn(&ch,1)==1?value:traits_type::eof();
    }
    std::streamsize xsputn(const char* data,std::streamsize size) override {
        if(size<=0)return 0;
        std::lock_guard<std::mutex> guard(lock_);
        const bool a=!console_ || console_->sputn(data,size)==size;
        const bool b=!file_ || file_->sputn(data,size)==size;
        const bool flush=!std::memchr(data,'\n',static_cast<std::size_t>(size)) || !file_ || file_->pubsync()==0;
        return a && b && flush?size:0;
    }
    int sync() override {
        std::lock_guard<std::mutex> guard(lock_);
        const int a=console_?console_->pubsync():0,b=file_?file_->pubsync():0;
        return a==0 && b==0?0:-1;
    }
private:
    std::streambuf* console_;std::streambuf* file_;std::mutex& lock_;
};
