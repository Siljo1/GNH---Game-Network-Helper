#include "launcher.h"
#include <chrono>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <iterator>
#include <sstream>
#include <stdexcept>
#include <string>
#include <vector>

namespace fs=std::filesystem;
static void check(bool ok,const char* message){if(!ok)throw std::runtime_error(message);}
static std::string read(const fs::path& file){
    std::ifstream in(file,std::ios::binary);
    check(bool(in),"could not read test file");
    return {std::istreambuf_iterator<char>(in),std::istreambuf_iterator<char>()};
}
static void write(const fs::path& file,const std::string& value){
    std::ofstream out(file,std::ios::binary);out<<value;out.close();
    check(bool(out),"could not write test file");
}
static std::string lf(std::string value){
    std::string result;for(char c:value)if(c!='\r')result+=c;return result;
}
struct Workspace {
    fs::path path=fs::current_path()/("dsj-launcher-test-"+
        std::to_string(std::chrono::steady_clock::now().time_since_epoch().count()));
    Workspace(){check(fs::create_directory(path),"could not create temporary test directory");}
    ~Workspace(){std::error_code ignored;fs::remove_all(path,ignored);}
};
struct Capture {
    std::ostringstream log;
    std::streambuf* original=std::cout.rdbuf(log.rdbuf());
    ~Capture(){std::cout.rdbuf(original);}
};
static std::string generate(const fs::path& dir,const std::string& source,std::string* log=nullptr){
    const auto conf=dir/"dsj.conf";write(conf,source);
    LaunchOptions options;options.game_dir=dir.string();options.conf=conf.string();
    std::string generated,error;
    {
        Capture capture;
        check(prepare_native_config(options,generated,error),error.c_str());
        if(log)*log=capture.log.str();
    }
    check(read(conf)==source,"generator modified the original dsj.conf");
    check(fs::path(generated)==dir/"dsj-netplay-native.conf","wrong generated config path");
    return lf(read(generated));
}
static int cycles_cases(const fs::path& dir){
    const std::vector<std::pair<std::string,std::string>> cases={
        {"max","max 80%"},
        {"max 100%","max 80%"},
        {"MAX 100% limit 60000","max 80% limit 60000"},
        {"max limit 60000","max 80% limit 60000"},
        {"max 80%","max 80%"},
        {"max 60% limit 40000","max 60% limit 40000"},
        {"max 95%","max 95%"},
        {"60000","60000"},
        {"fixed 50000","fixed 50000"},
        {"auto","auto"},
        {"auto 5000 70% limit 30000","auto 5000 70% limit 30000"},
        {"other-custom-value","other-custom-value"},
    };
    for(const auto& item:cases){
        const std::string source="[sdl]\nsensitivity=100\npriority=higher,normal\n"
            "[cpu]\ncore=auto\ncputype=pentium_slow\ncycles="+item.first+"\n"
            "cycleup=10\ncycledown=20\n[autoexec]\nmount c .\nc:\n";
        std::string log;const auto actual=generate(dir,source,&log);
        check(actual.find("\ncycles="+item.second+"\n")!=std::string::npos,"wrong generated CPU setting");
        check(actual.find("priority=higher,normal\n")!=std::string::npos,"CPU priority changed");
        check(actual.find("core=auto\ncputype=pentium_slow\n")!=std::string::npos,"CPU model or core changed");
        check(actual.find("cycleup=10\ncycledown=20\n[autoexec]\nmount c .\nc:\n")!=std::string::npos,"CPU controls or autoexec changed");
        check(actual.find("autolock=true\n")!=std::string::npos && actual.find("sensitivity=15\n")!=std::string::npos,"native mouse settings changed");
        check(log.find("[DOSBOX CONFIG] DSJ 1.6.1")!=std::string::npos,"missing config version diagnostic");
        check(log.find("cycles="+item.second+";")!=std::string::npos,"diagnostic does not report actual CPU setting");
        check(log.find((dir/"dsj.conf").string())!=std::string::npos &&
              log.find((dir/"dsj-netplay-native.conf").string())!=std::string::npos,"config paths missing from diagnostic");
        const auto repeated=generate(dir,source);
        check(repeated==actual,"fresh generation is not repeatable");
    }
    return static_cast<int>(cases.size());
}
static void preservation_cases(const fs::path& dir){
    const auto text=generate(dir,"# cycles=max\r\n[CPU]\r\n CyClEs = MAX \r\n"
        "[autoexec]\r\ncycles=max\r\necho keep-me\r\n");
    check(text.find("[CPU]\ncycles=max 80%\n[autoexec]\ncycles=max\necho keep-me\n")!=std::string::npos,
          "mixed-case setting or autoexec section handled incorrectly");
    check(text.find("# cycles=max\n")!=std::string::npos,"comment changed");
    const auto absent=generate(dir,"[cpu]\ncore=auto\n[autoexec]\necho unchanged\n");
    check(absent.find("\ncycles=")==std::string::npos,"missing cycles setting was invented");
    const auto duplicate=generate(dir,"[cpu]\ncycles=max\n[CPU]\ncycles=max 100% limit 50000\n");
    check(duplicate.find("cycles=max\n")==std::string::npos && duplicate.find("cycles=max 100%") == std::string::npos,
          "later CPU section can restore the old unrestricted default");
    LaunchOptions bad;bad.game_dir=dir.string();bad.conf=(dir/"not-found.conf").string();
    std::string generated,error;
    check(!prepare_native_config(bad,generated,error) && generated.empty() && !error.empty(),"missing source was accepted");
    bad.conf=(dir/"dsj.conf").string();bad.game_dir=(dir/"not-found-directory").string();error.clear();
    check(!prepare_native_config(bad,generated,error) && generated.empty() && !error.empty(),"unwritable destination was accepted");
}
int main(int argc,char** argv){
    try{
        Workspace workspace;
        const int count=cycles_cases(workspace.path);preservation_cases(workspace.path);
        if(argc>1){
            const std::string actual=generate(workspace.path,read(argv[1]));
            check(actual.find("cycles=max 80%\n")!=std::string::npos,"uploaded DSJ config did not receive the 80% setting");
            check(actual.find("priority=higher,normal\n")!=std::string::npos,"uploaded config priority changed");
            std::cout<<"PASS: uploaded dsj.conf generates the 80% HOST setting\n";
        }
        std::cout<<"PASS: "<<count<<" CPU settings, regeneration, source preservation, config diagnostics, sections and failures\n";
        return 0;
    }catch(const std::exception& error){std::cerr<<"FAIL: "<<error.what()<<"\n";return 1;}
}
