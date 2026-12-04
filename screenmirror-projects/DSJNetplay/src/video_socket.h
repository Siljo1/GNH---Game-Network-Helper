#pragma once
// Shared deadline/cancellation behavior tested with real loopback sockets on
// Windows and POSIX. Production DSJ uses Winsock; no application wire changes.
#include <chrono>
#include <algorithm>
#include <climits>
#include <cstdint>
#include <string>
#ifdef _WIN32
#include <winsock2.h>
#include <ws2tcpip.h>
#else
#include <sys/socket.h>
#include <sys/select.h>
#include <arpa/inet.h>
#include <fcntl.h>
#include <unistd.h>
#include <cerrno>
#endif
namespace netplay_tcp {
using Clock=std::chrono::steady_clock;
using Deadline=Clock::time_point;
#ifdef _WIN32
using Socket=SOCKET;
constexpr Socket invalid=INVALID_SOCKET;
inline int last_error(){return WSAGetLastError();}
inline bool retry_error(int e){return e==WSAEWOULDBLOCK || e==WSAEINPROGRESS || e==WSAEINTR;}
constexpr int timed_out=WSAETIMEDOUT,cancelled=WSAEINTR,disconnected=WSAECONNRESET;
inline void close(Socket s){closesocket(s);}
inline bool nonblocking(Socket s){u_long one=1;return ioctlsocket(s,FIONBIO,&one)==0;}
#else
using Socket=int;
constexpr Socket invalid=-1;
inline int last_error(){return errno;}
inline bool retry_error(int e){return e==EWOULDBLOCK || e==EAGAIN || e==EINPROGRESS || e==EINTR;}
constexpr int timed_out=ETIMEDOUT,cancelled=EINTR,disconnected=ECONNRESET;
inline void close(Socket s){::close(s);}
inline bool nonblocking(Socket s){const int flags=fcntl(s,F_GETFL,0);return flags>=0 && fcntl(s,F_SETFL,flags|O_NONBLOCK)==0;}
#endif
template<class Alive> bool ready(Socket s,bool writing,Deadline deadline,const Alive& alive,int& error){
    for(;;){
        if(!alive()){error=cancelled;return false;}
        const auto remaining=deadline-Clock::now();if(remaining<=Clock::duration::zero()){error=timed_out;return false;}
#ifndef _WIN32
        if(s<0 || s>=FD_SETSIZE){error=EINVAL;return false;}
#endif
        fd_set requested,exceptions;FD_ZERO(&requested);FD_ZERO(&exceptions);FD_SET(s,&requested);FD_SET(s,&exceptions);
        const auto us=std::min<std::int64_t>(50000,std::chrono::duration_cast<std::chrono::microseconds>(remaining).count()+1);
        timeval timeout{};timeout.tv_usec=static_cast<long>(us);
        const int count=select(
#ifdef _WIN32
            0,
#else
            s+1,
#endif
            writing?nullptr:&requested,writing?&requested:nullptr,&exceptions,&timeout);
        if(count>0)return true;
        if(count<0){error=last_error();if(!retry_error(error))return false;}
    }
}
template<class Alive> bool transfer(Socket s,char* bytes,std::size_t size,bool writing,Deadline deadline,const Alive& alive,int& error){
    error=0;
    while(size){
        if(!ready(s,writing,deadline,alive,error))return false;
        const int count=static_cast<int>(std::min<std::size_t>(size,65536));
        const int result=writing?
#if defined(MSG_NOSIGNAL) && !defined(_WIN32)
            static_cast<int>(::send(s,bytes,count,MSG_NOSIGNAL)):
#else
            static_cast<int>(::send(s,bytes,count,0)):
#endif
            static_cast<int>(::recv(s,bytes,count,0));
        if(result>0){bytes+=result;size-=static_cast<std::size_t>(result);continue;}
        if(result==0){error=disconnected;return false;}
        error=last_error();if(!retry_error(error))return false;
    }
    return true;
}
template<class Alive> bool send_all(Socket s,const char* bytes,std::size_t size,Deadline deadline,const Alive& alive,int& error){return transfer(s,const_cast<char*>(bytes),size,true,deadline,alive,error);}
template<class Alive> bool recv_all(Socket s,char* bytes,std::size_t size,Deadline deadline,const Alive& alive,int& error){return transfer(s,bytes,size,false,deadline,alive,error);}
template<class Alive> bool connect_numeric(Socket s,const std::string& host,std::uint16_t port,Deadline deadline,const Alive& alive,int& error){
    sockaddr_in address{};address.sin_family=AF_INET;address.sin_port=htons(port);error=0;
    if(inet_pton(AF_INET,host.c_str(),&address.sin_addr)!=1){error=disconnected;return false;}
    if(!nonblocking(s)){error=last_error();return false;}
    if(::connect(s,reinterpret_cast<sockaddr*>(&address),sizeof(address))==0)return true;
    error=last_error();if(!retry_error(error) || !ready(s,true,deadline,alive,error))return false;
    int status=0;
#ifdef _WIN32
    int size=sizeof(status);
    const int result=getsockopt(s,SOL_SOCKET,SO_ERROR,reinterpret_cast<char*>(&status),&size);
#else
    socklen_t size=sizeof(status);
    const int result=getsockopt(s,SOL_SOCKET,SO_ERROR,&status,&size);
#endif
    if(result || status){error=result?last_error():status;return false;}
    error=0;return alive();
}
}
