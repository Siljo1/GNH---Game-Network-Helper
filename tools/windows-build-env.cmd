@echo off
rem Called from the project root. Keep detected paths in the caller's environment.
if defined VSCMD_VER goto sdk
set "GNH_VSWHERE=%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe"
if not exist "%GNH_VSWHERE%" goto missing_vs
set "GNH_VSROOT="
for /f "usebackq tokens=*" %%I in (`"%GNH_VSWHERE%" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath`) do set "GNH_VSROOT=%%I"
if not defined GNH_VSROOT goto missing_vs
call "%GNH_VSROOT%\Common7\Tools\VsDevCmd.bat" -arch=x64
if errorlevel 1 exit /b 1
:sdk
if not defined NPCAP_SDK_DIR set "NPCAP_SDK_DIR=%CD%\vendor\npcap-sdk"
if not exist "%NPCAP_SDK_DIR%\Lib\x64\wpcap.lib" (
  echo Run powershell -NoProfile -File tools\prepare-windows-deps.ps1 first, or set NPCAP_SDK_DIR.
  exit /b 1
)
set "LIBPCAP_LIBDIR=%NPCAP_SDK_DIR%\Lib\x64"
set "LIB=%LIBPCAP_LIBDIR%;%LIB%"
set "INCLUDE=%NPCAP_SDK_DIR%\Include;%INCLUDE%"
exit /b 0
:missing_vs
echo Install Visual Studio C++ Build Tools, MSVC x86/x64 tools and a Windows SDK.
exit /b 1
