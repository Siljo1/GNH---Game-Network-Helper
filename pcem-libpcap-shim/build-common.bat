@echo off
setlocal EnableExtensions
set "ARCH=%~1"
set "DEF_FILE=%~2"
set "VSWHERE=%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe"
if not exist "%VSWHERE%" (
  echo ERROR: Visual Studio Build Tools not found.
  if not defined SILJO_NO_PAUSE pause
  exit /b 1
)
set "VSROOT="
for /f "usebackq tokens=*" %%I in (`"%VSWHERE%" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath`) do set "VSROOT=%%I"
if not defined VSROOT (
  echo ERROR: Visual Studio C++ Build Tools not found.
  if not defined SILJO_NO_PAUSE pause
  exit /b 1
)
call "%VSROOT%\VC\Auxiliary\Build\vcvarsall.bat" %ARCH%
if errorlevel 1 exit /b 1
set "OUTDIR=%~dp0build\%ARCH%"
if not exist "%OUTDIR%" mkdir "%OUTDIR%"
pushd "%~dp0"
rc /nologo /fo "%OUTDIR%\shim-version.res" shim-version.rc
if errorlevel 1 (popd & exit /b 1)
cl /nologo /LD /O2 /W4 /Fo"%OUTDIR%\siljo_pcap_shim.obj" siljo_pcap_shim.c "%OUTDIR%\shim-version.res" ws2_32.lib /link /DEF:%DEF_FILE% /OUT:"%OUTDIR%\wpcap.dll" /IMPLIB:"%OUTDIR%\wpcap.lib"
set "RESULT=%errorlevel%"
popd
if not "%RESULT%"=="0" (
  echo BUILD FAILED.
  if not defined SILJO_NO_PAUSE pause
  exit /b %RESULT%
)
echo Built: %OUTDIR%\wpcap.dll
dumpbin /exports "%OUTDIR%\wpcap.dll" | findstr /i "pcap_findalldevs pcap_open_live pcap_next pcap_sendpacket pcap_close"
if not defined SILJO_NO_PAUSE pause
