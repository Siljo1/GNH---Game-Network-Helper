@echo off
setlocal EnableExtensions
title Install Siljo PCem MVP10.1 wpcap shim

echo.
echo Siljo PCem MVP10.1 wpcap installer
echo ===================================
echo.
set /p "PCEM_DIR=PCem folder (example D:\DosBox\PCem): "

if not exist "%PCEM_DIR%\PCem.exe" (
  echo ERROR: PCem.exe not found.
  pause
  exit /b 1
)

set "ARCH="

where dumpbin >nul 2>&1
if "%errorlevel%"=="0" (
  dumpbin /headers "%PCEM_DIR%\PCem.exe" | findstr /i /c:"14C machine" >nul
  if "%errorlevel%"=="0" set "ARCH=x86"

  dumpbin /headers "%PCEM_DIR%\PCem.exe" | findstr /i /c:"8664 machine" >nul
  if "%errorlevel%"=="0" set "ARCH=x64"
)

if not defined ARCH (
  echo Could not detect PCem architecture automatically.
  set /p "ARCH=Enter x86 or x64: "
)

if /i not "%ARCH%"=="x86" if /i not "%ARCH%"=="x64" (
  echo ERROR: Architecture must be x86 or x64.
  pause
  exit /b 1
)

echo Detected/selected PCem architecture: %ARCH%

set "DLL=%~dp0build\%ARCH%\wpcap.dll"

if not exist "%DLL%" (
  echo.
  echo ERROR: Matching DLL was not built:
  echo %DLL%
  echo.
  echo Run build-%ARCH%.bat first.
  pause
  exit /b 1
)

if exist "%PCEM_DIR%\wpcap.dll" (
  copy /Y "%PCEM_DIR%\wpcap.dll" "%PCEM_DIR%\wpcap.before-siljo.dll" >nul
  echo Existing local wpcap.dll backed up.
)

copy /Y "%DLL%" "%PCEM_DIR%\wpcap.dll"
if errorlevel 1 (
  echo ERROR: Copy failed.
  pause
  exit /b 1
)

echo.
echo SUCCESS:
echo %PCEM_DIR%\wpcap.dll
echo Architecture: %ARCH%
echo.
echo Start PCem from Helper MVP10 and select:
echo Siljo Planet Relay (localhost)
pause
