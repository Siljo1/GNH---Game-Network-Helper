@echo off
setlocal
set /p "PCEM_DIR=PCem folder (example D:\DosBox\PCem): "
if exist "%PCEM_DIR%\wpcap.before-siljo.dll" (
  copy /Y "%PCEM_DIR%\wpcap.before-siljo.dll" "%PCEM_DIR%\wpcap.dll"
) else (
  if exist "%PCEM_DIR%\wpcap.dll" del /Q "%PCEM_DIR%\wpcap.dll"
)
pause
