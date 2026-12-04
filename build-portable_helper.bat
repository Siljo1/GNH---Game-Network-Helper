@echo off
setlocal EnableExtensions
pushd "%~dp0"
call tools\windows-build-env.cmd
if errorlevel 1 goto failed
set "CARGO_TARGET_DIR=%CD%\src-tauri\target"
node tools\build-security.cjs start
call npm ci
if errorlevel 1 goto failed
call npm --prefix relay-host ci
if errorlevel 1 goto failed
call npm --prefix relay-host\payload\pcem-relay ci
if errorlevel 1 goto failed
call npm run check:publication
if errorlevel 1 goto failed
call npm run generate:notices
if errorlevel 1 goto failed
call npm run build:screenmirror
if errorlevel 1 goto failed
call npm run tauri -- build --target x86_64-pc-windows-msvc --no-bundle -- --locked
if errorlevel 1 goto failed

if exist dist-release\GNH-portable rmdir /s /q dist-release\GNH-portable
mkdir dist-release\GNH-portable
copy /y src-tauri\target\x86_64-pc-windows-msvc\release\GNH-Pcem-Helper.exe dist-release\GNH-portable\GNH-Pcem-Helper.exe >nul
if errorlevel 1 goto failed
xcopy /e /i /y src-tauri\windows\relay-host-bundle dist-release\GNH-portable\relay-host >nul
xcopy /e /i /y third_party\generated-notices dist-release\GNH-portable\docs\dependency-notices >nul
xcopy /e /i /y third_party\sources dist-release\GNH-portable\sources >nul
copy /y LICENSE dist-release\GNH-portable\LICENSE.txt >nul
copy /y PRIVACY.md dist-release\GNH-portable\PRIVACY.md >nul
copy /y THIRD_PARTY.md dist-release\GNH-portable\THIRD_PARTY.md >nul

echo BUILD OK. See docs\BUILDING.md for output paths and publishing instructions.
popd
if not defined GNH_CI pause
exit /b 0
:failed
node tools\build-security.cjs failure
echo BUILD FAILED. Keep the error log and resolve the reported cause.
popd
if not defined GNH_CI pause
exit /b 1
