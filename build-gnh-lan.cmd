@echo off
setlocal EnableExtensions DisableDelayedExpansion
pushd "%~dp0" || exit /b 1
set "GNH_CHECK="
if /I "%~1"=="--check" set "GNH_CHECK=--check"
if not "%~1"=="" if not defined GNH_CHECK goto usage
if /I "%VSCMD_ARG_TGT_ARCH%"=="x64" if defined VCToolsVersion goto vs_ready
set "GNH_VSWHERE=%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe"
set "GNH_VSROOT="
if not exist "%GNH_VSWHERE%" goto missing_vs
for /f "usebackq tokens=*" %%I in (`"%GNH_VSWHERE%" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath`) do set "GNH_VSROOT=%%I"
if not defined GNH_VSROOT goto missing_vs
if not exist "%GNH_VSROOT%\Common7\Tools\VsDevCmd.bat" goto missing_vs
call "%GNH_VSROOT%\Common7\Tools\VsDevCmd.bat" -arch=x64
if errorlevel 1 goto vs_failed

:vs_ready
if /I not "%VSCMD_ARG_TGT_ARCH%"=="x64" goto vs_failed
echo [GNH LAN] Visual Studio %VSCMD_VER% / MSVC %VCToolsVersion% / Windows SDK %WindowsSDKVersion%
where.exe /Q node.exe
if errorlevel 1 goto missing_node
node.exe "%~dp0tools\gnh-lan\build.cjs" %GNH_CHECK%
if errorlevel 1 goto failed
if defined GNH_CHECK goto done
if not exist "%~dp0src-tauri\target\gnh-lan-164\GNH-LAN64.exe" goto no_output
echo [GNH LAN] Maintainer build ready. Verify hashes before publishing the engine.
:done
popd
exit /b 0

:usage
echo Usage: build-gnh-lan.cmd [--check]
goto failed
:missing_vs
echo [ERROR] Visual Studio with x64 C++ Build Tools was not found. Check the Desktop development with C++ workload.
goto failed
:vs_failed
echo [ERROR] VsDevCmd.bat could not initialize x64. Open a fresh cmd.exe and retry.
goto failed
:missing_node
echo [ERROR] node.exe not found. Use the same Node.js installation as your GNH build.
goto failed
:no_output
echo [ERROR] GNH-LAN64.exe is missing from src-tauri\target\gnh-lan-164.
:failed
popd
exit /b 1
