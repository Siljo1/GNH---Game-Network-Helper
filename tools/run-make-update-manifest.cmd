@echo off
pushd "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -STA -File "%~dp0make-update-manifest.ps1"
if errorlevel 1 pause
popd
