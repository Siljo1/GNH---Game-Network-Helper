#include "video_socket.h"
#include "video_codec.h"
#include "video_support.h"
#include "log_tee.h"
#include <atomic>
#include <iostream>
#include <sstream>
#include <stdexcept>
#include <set>
#include <thread>
using namespace dsj_video;
static void check(bool value,const char* message){if(!value)throw std::runtime_error(message);}
struct RleOracle {
    bool compress_frame(const Bytes& in,Bytes& out){out.clear();for(std::size_t i=0;i<in.size();){std::size_t n=1;while(n<255 && i+n<in.size() && in[i+n]==in[i])++n;out.push_back(static_cast<unsigned char>(n));out.push_back(in[i]);i+=n;}return true;}
    bool decompress_frame(const Bytes& in,Bytes& out){out.clear();if(in.size()%2)return false;for(std::size_t i=0;i<in.size();i+=2){if(!in[i] || out.size()+in[i]>frame_bytes)return false;out.insert(out.end(),in[i],in[i+1]);}return true;}
};
struct Unavailable {bool compress_frame(const Bytes&,Bytes&){return false;}bool decompress_frame(const Bytes&,Bytes&){return false;}};
static Bytes noise(){Bytes value(frame_bytes);std::uint32_t x=0xa2491bcdu;for(auto& b:value){x^=x<<13;x^=x>>17;x^=x<<5;b=static_cast<unsigned char>(x);}return value;}
template<class Codec>static Encoding deliver(Encoder& tx,Decoder& rx,Codec& codec,Frame& previous,const Bytes& frame){
    auto encoded=tx.prepare(frame,previous,codec);check(valid_payload(encoded.encoding,encoded.payload->size()),"invalid encoded frame");
    const auto decoded=rx.decode(encoded.encoding,*encoded.payload,codec);check(decoded && *decoded==frame,"pixels changed");
    previous=std::make_shared<const Bytes>(frame);return encoded.encoding;
}
static void codec_tests(){
    static_assert(width==640 && height==480 && frame_bytes==1228800,"wrong video resolution");
    RleOracle codec;Encoder fast,slow;Decoder fast_rx,slow_rx;Frame a,b;auto frame=noise();
    check(deliver(fast,fast_rx,codec,a,frame)==Encoding::Raw,"incompressible frame must use raw fallback");deliver(slow,slow_rx,codec,b,frame);
    frame[99]^=0x42;check(deliver(fast,fast_rx,codec,a,frame)==Encoding::Xor,"sparse delta missing");
    frame[7021]^=0xf1;deliver(fast,fast_rx,codec,a,frame);deliver(slow,slow_rx,codec,b,frame);check(*a==*b,"skipped capture corrupted viewer base");
    Bytes flat(frame_bytes,0x21);check(deliver(fast,fast_rx,codec,a,flat)==Encoding::Full,"scene change keyframe missing");
    flat[7]^=3;auto delta=fast.prepare(flat,a,codec);check(delta.encoding==Encoding::Xor,"missing delta");const auto payload=*delta.payload;
    Decoder guard;check(!guard.decode(Encoding::Xor,payload,codec),"delta accepted with no base");
    check(bool(guard.decode(Encoding::Raw,*a,codec)),"raw base failed");
    check(!guard.decode(Encoding::Full,Bytes{1},codec),"truncated compressed data accepted");
    check(!guard.decode(Encoding::Full,Bytes{1,0},codec),"wrong decompressed length accepted");
    check(!guard.decode(Encoding::Raw,Bytes{1,2},codec),"short raw frame accepted");
    check(!guard.decode(static_cast<Encoding>(99),Bytes{1,2},codec),"unknown encoding accepted");
    const auto restored=guard.decode(Encoding::Xor,payload,codec);check(restored && *restored==flat,"bad packet damaged valid base");
    guard.reset();check(!guard.decode(Encoding::Xor,payload,codec),"reconnect reused an obsolete base");
    check(!valid_payload(Encoding::Full,frame_bytes+1) && !valid_payload(Encoding::Full,0),"unbounded allocation accepted");
    Unavailable off;Encoder raw;Decoder raw_rx;Frame base;check(deliver(raw,raw_rx,off,base,frame)==Encoding::Raw,"raw codec fallback failed");
    std::cout<<"PASS: lossless 640x480, skipped captures, private bases, scene changes, reconnect, malformed packets, raw fallback\n";
}
struct Pair {
    netplay_tcp::Socket listener=netplay_tcp::invalid,client=netplay_tcp::invalid,server=netplay_tcp::invalid;
    Pair(){
        listener=::socket(AF_INET,SOCK_STREAM,IPPROTO_TCP);check(listener!=netplay_tcp::invalid,"test listener failed");
        sockaddr_in address{};address.sin_family=AF_INET;address.sin_addr.s_addr=htonl(INADDR_LOOPBACK);
        check(!bind(listener,reinterpret_cast<sockaddr*>(&address),sizeof(address)) && !listen(listener,2),"test loopback bind failed");
#ifdef _WIN32
        int size=sizeof(address);
#else
        socklen_t size=sizeof(address);
#endif
        check(!getsockname(listener,reinterpret_cast<sockaddr*>(&address),&size),"test port lookup failed");
        client=::socket(AF_INET,SOCK_STREAM,IPPROTO_TCP);int error=0;
        check(netplay_tcp::connect_numeric(client,"127.0.0.1",ntohs(address.sin_port),netplay_tcp::Clock::now()+std::chrono::seconds(2),[]{return true;},error),"nonblocking connect failed");
        server=accept(listener,nullptr,nullptr);check(server!=netplay_tcp::invalid && netplay_tcp::nonblocking(server),"test accept failed");
    }
    ~Pair(){for(auto s:{client,server,listener})if(s!=netplay_tcp::invalid)netplay_tcp::close(s);}
};
static void socket_tests(){
    using namespace netplay_tcp;
    Pair pair;const auto data=noise();Bytes received(data.size());std::atomic<bool> sender_ok{false};
    std::thread sender([&]{int error=0;const auto end=Clock::now()+std::chrono::seconds(5);std::size_t at=0;bool ok=true;
        while(at<data.size() && ok){const auto n=std::min<std::size_t>(7331,data.size()-at);ok=send_all(pair.server,reinterpret_cast<const char*>(data.data()+at),n,end,[]{return true;},error);at+=n;}sender_ok=ok;
    });
    int error=0;const bool read=recv_all(pair.client,reinterpret_cast<char*>(received.data()),received.size(),Clock::now()+std::chrono::seconds(5),[]{return true;},error);
    sender.join();check(read && sender_ok && data==received,"fragmented TCP payload corrupted");
    std::atomic<bool> alive{true};std::thread cancel([&]{std::this_thread::sleep_for(std::chrono::milliseconds(80));alive=false;});
    char byte=0;const auto began=Clock::now();const bool cancelled_read=recv_all(pair.client,&byte,1,began+std::chrono::seconds(10),[&]{return alive.load();},error);
    cancel.join();check(!cancelled_read && Clock::now()-began<std::chrono::seconds(2),"receive cancellation waited for a socket timeout");
    Pair stalled;int buffer=4096;setsockopt(stalled.server,SOL_SOCKET,SO_SNDBUF,reinterpret_cast<const char*>(&buffer),sizeof(buffer));
    Bytes large(16*1024*1024,0x51);const auto send_at=Clock::now();
    check(!send_all(stalled.server,reinterpret_cast<const char*>(large.data()),large.size(),send_at+std::chrono::milliseconds(200),[]{return true;},error),"blocked send exceeded whole-frame deadline");
    check(Clock::now()-send_at<std::chrono::seconds(2),"partial sends restarted the full deadline");
    check(!connect_numeric(stalled.server,"not-an-ip",1,Clock::now()+std::chrono::seconds(2),[]{return true;},error),"non-numeric host accepted");
    std::cout<<"PASS: real fragmented TCP, cancellation, whole-frame send deadline, numeric connect\n";
}
struct CountingBuffer:std::stringbuf{int flushes=0;int sync()override{++flushes;return std::stringbuf::sync();}};
static void logging_tests(){
    CountingBuffer file,console_a,console_b;std::mutex lock;TeeBuf a(&console_a,&file,lock),b(&console_b,&file,lock);
    a.sputn("partial",7);check(file.flushes==0,"partial insertion flushed");a.sputn("\n",1);check(file.flushes==1,"newline not visible immediately");
    file.str("");std::vector<std::thread> workers;
    for(int i=0;i<8;++i)workers.emplace_back([&,i]{for(int j=0;j<200;++j){const auto line=std::to_string(i)+":"+std::to_string(j)+"\n";(i%2?a:b).sputn(line.data(),static_cast<std::streamsize>(line.size()));}});
    for(auto& worker:workers)worker.join();
    std::set<std::string> unique;std::string line;std::istringstream input(file.str());
    while(std::getline(input,line))check(unique.insert(line).second,"concurrent log chunk corruption");
    check(unique.size()==1600,"lost log chunks");
    std::cout<<"PASS: live log flush, concurrent shared stdout/stderr file\n";
}
#ifdef _WIN32
static void windows_tests(){
    XpressCodec codec;check(codec.init_compressor() && codec.init_decompressor(),"Windows XPRESS-HUFF unavailable");
    Encoder tx;Decoder rx;Frame base;Bytes retro(frame_bytes,0);
    for(int y=0;y<height;++y)for(int x=0;x<width;++x){const auto at=(std::size_t(y)*width+x)*4;retro[at]=static_cast<unsigned char>((x/32)%4*64);retro[at+1]=static_cast<unsigned char>((y/16)%4*64);}
    check(deliver(tx,rx,codec,base,retro)==Encoding::Full,"Windows keyframe compression failed");
    for(int i=0;i<25;++i){retro[(i*211)%frame_bytes]^=0xa1;deliver(tx,rx,codec,base,retro);}
    deliver(tx,rx,codec,base,noise());
    Pair pair;sockaddr_in address{};int length=sizeof(address);check(!getsockname(pair.listener,reinterpret_cast<sockaddr*>(&address),&length),"Windows listener lookup failed");
    std::string error;{NetplayVideoPort busy;check(!busy.acquire(ntohs(address.sin_port),error),"existing listener not rejected");}
    const auto port=ntohs(address.sin_port);netplay_tcp::close(pair.listener);pair.listener=netplay_tcp::invalid;
    {NetplayVideoPort first,second;check(first.acquire(port,error),"available listener rejected");check(!second.acquire(port,error),"duplicate helper guard accepted");}
    {NetplayVideoPort restart;check(restart.acquire(port,error),"helper guard did not release");}
    HDC reference=GetDC(nullptr);check(reference!=nullptr,"Windows GDI DC failed");NetplayViewerSurface surface;
    const auto cached=surface.get(reference,64,48);check(cached && surface.get(reference,64,48)==cached,"GDI surface not reused");check(surface.get(reference,128,96)!=nullptr,"GDI resize failed");surface.reset();surface.reset();ReleaseDC(nullptr,reference);
    std::cout<<"PASS: real Windows XPRESS-HUFF, listener ownership/restart, GDI reuse/resize\n";
}
#endif
int main(){
    try{
#ifdef _WIN32
        WSADATA wsa{};check(WSAStartup(MAKEWORD(2,2),&wsa)==0,"WSA startup failed");
#endif
        codec_tests();socket_tests();logging_tests();
#ifdef _WIN32
        windows_tests();WSACleanup();
#else
        std::cout<<"Windows codec/GDI checks require Windows and run before GNH asset staging.\n";
#endif
        return 0;
    }catch(const std::exception& error){std::cerr<<"FAIL: "<<error.what()<<"\n";return 1;}
}
