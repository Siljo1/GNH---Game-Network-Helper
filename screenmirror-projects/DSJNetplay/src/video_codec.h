#pragma once
#include <cstdint>
#include <memory>
#include <utility>
#include <vector>
#ifdef _WIN32
#include <windows.h>
#include <compressapi.h>
#endif

namespace dsj_video {
constexpr int width=640, height=480;
constexpr std::size_t frame_bytes=std::size_t(width)*height*4;
using Bytes=std::vector<unsigned char>;
using Frame=std::shared_ptr<const Bytes>;
enum class Encoding:std::uint8_t { Raw=0, Full=1, Xor=2 };
inline bool valid_payload(Encoding e,std::size_t n) {
    return n>0 && n<=frame_bytes && (e==Encoding::Raw?n==frame_bytes:e==Encoding::Full || e==Encoding::Xor);
}
struct Encoded {Encoding encoding;const Bytes* payload;};
class Encoder {
public:
    // The caller advances its private previous frame ONLY after a complete
    // successful send. Capture IDs may be skipped independently by each viewer.
    template<class Codec> Encoded prepare(const Bytes& current,const Frame& previous,Codec& codec) {
        Encoded result{Encoding::Raw,&current};
        if(current.size()!=frame_bytes)return result;
        if(previous && previous->size()==frame_bytes){
            delta_.resize(frame_bytes);
            for(std::size_t i=0;i<frame_bytes;++i)delta_[i]=current[i]^(*previous)[i];
            if(codec.compress_frame(delta_,packed_delta_) && beneficial(packed_delta_)){
                result={Encoding::Xor,&packed_delta_};
                // Sparse changes need only one compression operation. Compare a
                // full keyframe on large deltas, such as a scene transition.
                if(packed_delta_.size()>frame_bytes/2 && codec.compress_frame(current,packed_full_)
                    && !packed_full_.empty() && packed_full_.size()<packed_delta_.size())result={Encoding::Full,&packed_full_};
                return result;
            }
        }
        if(codec.compress_frame(current,packed_full_) && beneficial(packed_full_))result={Encoding::Full,&packed_full_};
        return result;
    }
private:
    static bool beneficial(const Bytes& value){return !value.empty() && value.size()<frame_bytes;}
    Bytes delta_,packed_delta_,packed_full_;
};
class Decoder {
public:
    template<class Codec> Frame decode(Encoding encoding,Bytes payload,Codec& codec){
        if(!valid_payload(encoding,payload.size()))return {};
        Bytes decoded;
        if(encoding==Encoding::Raw)decoded=std::move(payload);
        else if(encoding==Encoding::Full){
            if(!codec.decompress_frame(payload,decoded) || decoded.size()!=frame_bytes)return {};
        }else{
            if(!previous_ || !codec.decompress_frame(payload,delta_) || delta_.size()!=frame_bytes)return {};
            decoded.resize(frame_bytes);
            for(std::size_t i=0;i<frame_bytes;++i)decoded[i]=delta_[i]^(*previous_)[i];
        }
        previous_=std::make_shared<const Bytes>(std::move(decoded));return previous_;
    }
    void reset(){previous_.reset();delta_.clear();}
private:
    Frame previous_;Bytes delta_;
};
#ifdef _WIN32
class XpressCodec {
public:
    XpressCodec()=default;
    XpressCodec(const XpressCodec&)=delete;
    XpressCodec& operator=(const XpressCodec&)=delete;
    ~XpressCodec(){if(compressor_)CloseCompressor(compressor_);if(decompressor_)CloseDecompressor(decompressor_);}
    bool init_compressor(){return compressor_ || CreateCompressor(COMPRESS_ALGORITHM_XPRESS_HUFF,nullptr,&compressor_);}
    bool init_decompressor(){return decompressor_ || CreateDecompressor(COMPRESS_ALGORITHM_XPRESS_HUFF,nullptr,&decompressor_);}
    bool compress_frame(const Bytes& raw,Bytes& packed){
        if(raw.size()!=frame_bytes || !init_compressor())return false;
        packed.resize(frame_bytes);SIZE_T written=0;
        if(!Compress(compressor_,const_cast<unsigned char*>(raw.data()),raw.size(),packed.data(),packed.size(),&written)){
            if(GetLastError()!=ERROR_INSUFFICIENT_BUFFER || !written || written>frame_bytes+65536)return false;
            packed.resize(written);
            if(!Compress(compressor_,const_cast<unsigned char*>(raw.data()),raw.size(),packed.data(),packed.size(),&written))return false;
        }
        if(!written || written>packed.size())return false;
        packed.resize(written);return true;
    }
    bool decompress_frame(const Bytes& packed,Bytes& raw){
        if(packed.empty() || packed.size()>frame_bytes || !init_decompressor())return false;
        raw.resize(frame_bytes);SIZE_T written=0;
        return Decompress(decompressor_,const_cast<unsigned char*>(packed.data()),packed.size(),raw.data(),raw.size(),&written) && written==frame_bytes;
    }
private:
    COMPRESSOR_HANDLE compressor_=nullptr;DECOMPRESSOR_HANDLE decompressor_=nullptr;
};
#endif
}
