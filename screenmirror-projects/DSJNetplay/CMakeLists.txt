cmake_minimum_required(VERSION 3.20)
project(DSJNetplay VERSION 1.6.1 LANGUAGES CXX)
set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
add_executable(dsj-netplay
  src/main.cpp
  src/launcher.cpp
  src/launcher.h
  src/win_mouse.cpp
  src/win_mouse.h
  src/remote_mouse.cpp
  src/remote_mouse.h
  src/video_stream.cpp
  src/video_stream.h
  src/video_codec.h
  src/video_socket.h
  src/video_support.h
  src/log_tee.h
  src/presenter.cpp
  src/presenter.h)
if(WIN32)
  target_compile_definitions(dsj-netplay PRIVATE WIN32_LEAN_AND_MEAN NOMINMAX UNICODE _UNICODE)
  target_link_libraries(dsj-netplay PRIVATE ws2_32 user32 gdi32 shell32 dwmapi cabinet iphlpapi)
endif()
include(CTest)
if(BUILD_TESTING)
  add_executable(dsj-video-tests tests/video_tests.cpp)
  target_include_directories(dsj-video-tests PRIVATE src)
  if(WIN32)
    target_compile_definitions(dsj-video-tests PRIVATE WIN32_LEAN_AND_MEAN NOMINMAX UNICODE _UNICODE)
    target_link_libraries(dsj-video-tests PRIVATE ws2_32 cabinet iphlpapi user32 gdi32)
  endif()
  add_test(NAME dsj-video-tests COMMAND dsj-video-tests)
  set_tests_properties(dsj-video-tests PROPERTIES TIMEOUT 45)
  add_executable(dsj-launcher-tests tests/launcher_tests.cpp src/launcher.cpp)
  target_include_directories(dsj-launcher-tests PRIVATE src)
  if(WIN32)
    target_compile_definitions(dsj-launcher-tests PRIVATE WIN32_LEAN_AND_MEAN NOMINMAX UNICODE _UNICODE)
    target_link_libraries(dsj-launcher-tests PRIVATE user32)
  endif()
  add_test(NAME dsj-launcher-tests COMMAND dsj-launcher-tests)
  set_tests_properties(dsj-launcher-tests PROPERTIES TIMEOUT 15)
endif()

include("${CMAKE_CURRENT_SOURCE_DIR}/../GnhVersion.cmake")
gnh_version_resource(dsj-netplay)
