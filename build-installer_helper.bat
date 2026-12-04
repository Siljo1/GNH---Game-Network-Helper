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
call npm run tauri -- build --target x86_64-pc-windows-msvc --bundles nsis -- --locked
if errorlevel 1 goto failed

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
