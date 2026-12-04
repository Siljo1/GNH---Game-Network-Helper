cmake_minimum_required(VERSION 3.20)
project(InternationalTennisNetplay VERSION 0.6.2 LANGUAGES CXX)
set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
add_executable(international-tennis-netplay
  src/main.cpp
  src/launcher.cpp
  src/launcher.h
  src/win_input.cpp
  src/win_input.h
  src/remote_input.cpp
  src/remote_input.h
  src/video_stream.cpp
  src/video_stream.h
  src/video_support.h
  src/log_tee.h)
if(WIN32)
  target_compile_definitions(international-tennis-netplay PRIVATE WIN32_LEAN_AND_MEAN NOMINMAX UNICODE _UNICODE)
  target_link_libraries(international-tennis-netplay PRIVATE ws2_32 user32 gdi32 shell32 d3d11 dxgi cabinet iphlpapi)
endif()

include("${CMAKE_CURRENT_SOURCE_DIR}/../GnhVersion.cmake")
gnh_version_resource(international-tennis-netplay)
