#pragma once
#include <chrono>
#include <thread>
#ifdef _WIN32
#include <windows.h>
#include <iphlpapi.h>
#include <vector>
#include <string>
#include <cstddef>
#include <cstdint>
// Named ownership spans HOST lifetime, including website/BAT launches. Check
// existing listeners before a reusable bind; keep fast restart after TIME_WAIT.
class NetplayVideoPort {
public:
    NetplayVideoPort()=default;
    NetplayVideoPort(const NetplayVideoPort&)=delete;
    NetplayVideoPort& operator=(const NetplayVideoPort&)=delete;
    ~NetplayVideoPort(){if(owner_)CloseHandle(owner_);}
    bool acquire(unsigned short port,std::string& error){
        const auto name=L"Local\\GNH.Native.ScreenMirror.Video."+std::to_wstring(port);
        owner_=CreateEventW(nullptr,TRUE,FALSE,name.c_str());const auto created=GetLastError();
        if(!owner_ || created==ERROR_ALREADY_EXISTS){error="another native HOST owns TCP "+std::to_string(port)+"; error="+std::to_string(created);return false;}
        DWORD size=0;auto result=GetExtendedTcpTable(nullptr,&size,FALSE,AF_INET,TCP_TABLE_OWNER_PID_LISTENER,0);
        if(result!=NO_ERROR && result!=ERROR_INSUFFICIENT_BUFFER){error="cannot query TCP listeners: "+std::to_string(result);return false;}
        for(int attempt=0;attempt<4;++attempt){
            if(size<sizeof(DWORD) || size>16*1024*1024){error="invalid TCP listener table size";return false;}
            std::vector<std::uint64_t> storage((size+7)/8);const auto capacity=storage.size()*8;
            result=GetExtendedTcpTable(storage.data(),&size,FALSE,AF_INET,TCP_TABLE_OWNER_PID_LISTENER,0);
            if(result==ERROR_INSUFFICIENT_BUFFER)continue;
            if(result!=NO_ERROR){error="cannot inspect TCP listeners: "+std::to_string(result);return false;}
            const auto offset=offsetof(MIB_TCPTABLE_OWNER_PID,table);
            if(size<offset || size>capacity){error="invalid TCP listener table length";return false;}
            const auto* table=reinterpret_cast<const MIB_TCPTABLE_OWNER_PID*>(storage.data());
            if(table->dwNumEntries>(size-offset)/sizeof(MIB_TCPROW_OWNER_PID)){error="truncated TCP listener table";return false;}
            for(DWORD i=0;i<table->dwNumEntries;++i){const auto& row=table->table[i];
                if(row.dwState==MIB_TCP_STATE_LISTEN && ntohs(static_cast<unsigned short>(row.dwLocalPort))==port){error="TCP "+std::to_string(port)+" already listens in PID "+std::to_string(row.dwOwningPid);return false;}
            }
            return true;
        }
        error="TCP listener table changed repeatedly; retry HOST";return false;
    }
private:HANDLE owner_=nullptr;
};
class NetplayFrameTimer {
public:
    NetplayFrameTimer(){timer_=CreateWaitableTimerExW(nullptr,nullptr,0x00000002,TIMER_MODIFY_STATE|SYNCHRONIZE);if(!timer_)timer_=CreateWaitableTimerW(nullptr,FALSE,nullptr);}
    ~NetplayFrameTimer(){if(timer_)CloseHandle(timer_);}
    NetplayFrameTimer(const NetplayFrameTimer&)=delete;
    NetplayFrameTimer& operator=(const NetplayFrameTimer&)=delete;
    void wait_until(std::chrono::steady_clock::time_point deadline){
        const auto remaining=deadline-std::chrono::steady_clock::now();if(remaining<=std::chrono::steady_clock::duration::zero())return;
        if(timer_){const auto ns=std::chrono::duration_cast<std::chrono::nanoseconds>(remaining).count();LARGE_INTEGER due{};due.QuadPart=-(ns/100+(ns%100!=0));
            if(SetWaitableTimer(timer_,&due,0,nullptr,nullptr,FALSE) && WaitForSingleObject(timer_,INFINITE)==WAIT_OBJECT_0)return;
        }
        std::this_thread::sleep_until(deadline);
    }
private:HANDLE timer_=nullptr;
};
class NetplayViewerSurface {
public:
    NetplayViewerSurface()=default;
    NetplayViewerSurface(const NetplayViewerSurface&)=delete;
    NetplayViewerSurface& operator=(const NetplayViewerSurface&)=delete;
    ~NetplayViewerSurface(){reset();}
    HDC get(HDC reference,int width,int height){
        if(dc_ && width==width_ && height==height_)return dc_;
        HDC dc=CreateCompatibleDC(reference);if(!dc)return nullptr;
        HBITMAP bitmap=CreateCompatibleBitmap(reference,width,height);if(!bitmap){DeleteDC(dc);return nullptr;}
        HGDIOBJ old=SelectObject(dc,bitmap);if(!old || old==HGDI_ERROR){DeleteObject(bitmap);DeleteDC(dc);return nullptr;}
        reset();dc_=dc;bitmap_=bitmap;old_=old;width_=width;height_=height;return dc_;
    }
    void reset(){if(dc_ && old_)SelectObject(dc_,old_);if(bitmap_)DeleteObject(bitmap_);if(dc_)DeleteDC(dc_);dc_=nullptr;bitmap_=nullptr;old_=nullptr;width_=height_=0;}
private:HDC dc_=nullptr;HBITMAP bitmap_=nullptr;HGDIOBJ old_=nullptr;int width_=0,height_=0;
};
#endif
