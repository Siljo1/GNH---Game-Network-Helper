@echo off
setlocal EnableExtensions EnableDelayedExpansion

if "%~1"=="" goto :usage
if "%~2"=="" goto :usage

set "GAME_KEY=%~1"
set "MODE=%~2"

rem ==== PATHS ====
rem Resolve DOSBox root from this BAT location: <DOSBox>\start\network_run.bat
rem This keeps the helper-installed launcher valid when DOSBox is not on D:\DosBox.
for %%I in ("%~dp0..") do set "BASE_DIR=%%~fI"
set "GAMES_DIR=%BASE_DIR%\GAMES"
set "CFG_DIR=%BASE_DIR%\start\cfg"

set "PORT_FILE=%GAMES_DIR%\%GAME_KEY%_port.txt"
set "SERVER_FILE=%GAMES_DIR%\%GAME_KEY%_server.txt"
set "INI=%CFG_DIR%\%GAME_KEY%.ini"

echo.
echo ==== DEBUG ====
echo GAME_KEY=%GAME_KEY%
echo MODE=%MODE%
echo PORT_FILE=%PORT_FILE%
echo SERVER_FILE=%SERVER_FILE%
echo INI=%INI%
echo.

rem ==== CHECK MODE ====
if /I not "%MODE%"=="host" if /I not "%MODE%"=="join" goto :usage

rem ==== CHECK FILES ====
if not exist "%INI%" (
  echo [ERROR] Missing config: %INI%
  pause
  exit /b 2
)

if not exist "%PORT_FILE%" (
  echo [ERROR] Missing port file: %PORT_FILE%
  pause
  exit /b 3
)

echo ==== PORT FILE CONTENT ====
type "%PORT_FILE%"
echo ===========================
echo.

rem ==== READ PORT (first non-empty line) ====
set "PORT_LINE="
for /f "usebackq delims=" %%A in ("%PORT_FILE%") do (
  if not defined PORT_LINE set "PORT_LINE=%%A"
)

if not defined PORT_LINE (
  echo [ERROR] Port file empty: %PORT_FILE%
  pause
  exit /b 30
)

echo RAW PORT VALUE: "%PORT_LINE%"
echo.

rem ==== EXTRACT PORT ====
set "PORT=%PORT_LINE%"
set "PORT=%PORT: =%"
set "PORT=%PORT:PORT=%"
set "PORT=%PORT:port=%"
set "PORT=%PORT::=%"
set "PORT=%PORT:;=%"
set "PORT=%PORT:,=%"

rem if value is KEY=VALUE, keep VALUE
for /f "tokens=2 delims==" %%P in ("%PORT%") do set "PORT=%%P"

echo SANITIZED PORT: "%PORT%"
echo.

if "%PORT%"=="" (
  echo [ERROR] Invalid port in %PORT_FILE%
  pause
  exit /b 31
)

set /a PORT_NUM=%PORT% 2>nul
if "%PORT_NUM%"=="0" (
  echo [ERROR] Invalid numeric port: %PORT%
  pause
  exit /b 32
)

if %PORT_NUM% LSS 1 (
  echo [ERROR] Port too small: %PORT_NUM%
  pause
  exit /b 33
)

if %PORT_NUM% GTR 65535 (
  echo [ERROR] Port too large: %PORT_NUM%
  pause
  exit /b 34
)

rem ==== LOAD INI ====
call :LoadIni "%INI%"

rem ==== SERVER (join + hidden relay host) ====
rem Important: this must be AFTER LoadIni, because INI may contain SERVER=...
rem The server file must override any SERVER value from INI.
set "SERVER="
if exist "%SERVER_FILE%" (
  for /f "usebackq delims=" %%A in ("%SERVER_FILE%") do (
    if not defined SERVER set "SERVER=%%A"
  )
  for /f "tokens=* delims= " %%Z in ("!SERVER!") do set "SERVER=%%Z"
)

if /I "%MODE%"=="join" (
  if "!SERVER!"=="" (
    echo [ERROR] Missing or empty server file: %SERVER_FILE%
    if exist "%SERVER_FILE%" type "%SERVER_FILE%"
    pause
    exit /b 41
  )
)

set "HOST_USES_RELAY=0"
if /I "%MODE%"=="host" (
  if not "!SERVER!"=="" (
    if /I not "!SERVER!"=="127.0.0.1" if /I not "!SERVER!"=="localhost" set "HOST_USES_RELAY=1"
  )
)

echo SERVER=!SERVER!
echo HOST_USES_RELAY=!HOST_USES_RELAY!
echo.

if "%DOSBOX_EXE%"=="" (
  echo [ERROR] DOSBOX_EXE missing in INI
  pause
  exit /b 5
)

rem DOSBOX_CONF optional
if "%NETWORK_MODE%"=="" set "NETWORK_MODE=nullmodem"
if "%FULLSCREEN%"=="" set "FULLSCREEN=1"
if "%NOCONSOLE%"=="" set "NOCONSOLE=1"
if "%EXIT_ON_END%"=="" set "EXIT_ON_END=1"

if "%CD_C%"=="" set "CD_C=."
if "%C1%"=="" set "C1=dir"

rem ==== GNH IPX RUNTIME OVERRIDE ====
rem Keep the user's global DOSBox config untouched. For NETWORK_MODE=ipx,
rem load a tiny final config that forces IPX on for this DOSBox instance only.
rem DOSBox supports multiple -conf parameters; the last config wins.
set "IPX_CONF="
set "IPX_ARGS="
if /I "%NETWORK_MODE%"=="ipx" (
  set "IPX_CONF=%CFG_DIR%\_gnh_ipx.conf"
  >"!IPX_CONF!" echo [ipx]
  >>"!IPX_CONF!" echo ipx=true
  if "!DOSBOX_CONF!"=="" (
    set IPX_ARGS=-userconf -conf "!IPX_CONF!"
  ) else (
    set IPX_ARGS=-conf "!IPX_CONF!"
  )
)

rem ==== EXTRA DOSBOX COMMANDS C2-C9 ====
set "C_EXTRA="
for %%N in (2 3 4 5 6 7 8 9) do (
  if defined C%%N (
    set "C_EXTRA=!C_EXTRA! -c "!C%%N!""
  )
)

rem BOOT_IMAGE_MODE games boot HDD images, so they do not need MOUNT_C/CD_C/C1.
if /I not "%BOOT_IMAGE_MODE%"=="1" (
  if "%MOUNT_C%"=="" (
    echo [ERROR] MOUNT_C missing in INI
    pause
    exit /b 7
  )
)

rem ==== BUILD NETCMD ====
set "NETCMD="

if /I "%NETWORK_MODE%"=="nullmodem" (
  if /I "%MODE%"=="host" (
    if "!HOST_USES_RELAY!"=="1" (
      set "NETCMD=serial1 nullmodem server:!SERVER! port:%PORT_NUM%"
    ) else (
      set "NETCMD=serial1 nullmodem port:%PORT_NUM%"
    )
  ) else (
    set "NETCMD=serial1 nullmodem server:!SERVER! port:%PORT_NUM%"
  )
) else if /I "%NETWORK_MODE%"=="ipx" (
  if /I "%MODE%"=="host" (
    if "!HOST_USES_RELAY!"=="1" (
      set "NETCMD=ipxnet connect !SERVER! %PORT_NUM%"
    ) else (
      set "NETCMD=ipxnet startserver %PORT_NUM%"
    )
  ) else (
    set "NETCMD=ipxnet connect !SERVER! %PORT_NUM%"
  )
) else if /I "%NETWORK_MODE%"=="none" (
  set "NETCMD="
) else (
  echo [ERROR] Unknown NETWORK_MODE=%NETWORK_MODE%
  pause
  exit /b 8
)

echo ==== FINAL DEBUG ====
echo MODE=%MODE%
echo NETWORK_MODE=%NETWORK_MODE%
echo SERVER=!SERVER!
echo PORT_NUM=%PORT_NUM%
echo NETCMD=!NETCMD!
echo DOSBOX_EXE=%DOSBOX_EXE%
echo DOSBOX_CONF=%DOSBOX_CONF%
echo MOUNT_C=%MOUNT_C%
echo ISO=%ISO%
echo CD_C=%CD_C%
echo C1=%C1%
echo BOOT_IMAGE_MODE=%BOOT_IMAGE_MODE%
echo IPX_OVERRIDE_CONF=!IPX_CONF!
echo IPX_OVERRIDE_ARGS=!IPX_ARGS!
echo ======================
echo.

rem ==== FLAGS ====
set "FLAGS="
if "%FULLSCREEN%"=="1" set "FLAGS=%FLAGS% -fullscreen"
if "%NOCONSOLE%"=="1" set "FLAGS=%FLAGS% -noconsole"
if "%EXIT_ON_END%"=="1" set "FLAGS=%FLAGS% -exit"

rem ==== HOST WAIT MODE ====
rem For HOST, keep this BAT alive until the game DOSBox window closes.
rem LAUNCH_HOST_DOSBOX.ps1 watches this process and then closes the room/relay.
rem JOIN stays asynchronous and never closes the relay.
set "WAIT_ARG="
if /I "%MODE%"=="host" set "WAIT_ARG=/wait"

rem ==== LAUNCH BOOT IMAGE MODE ====
if /I "%BOOT_IMAGE_MODE%"=="1" goto :LaunchBootImage

rem ==== LAUNCH DOSBOX ====
if "%DOSBOX_CONF%"=="" (
  if "%ISO%"=="" (
    start "" %WAIT_ARG% "%DOSBOX_EXE%" ^
      !IPX_ARGS! ^
      -c "mount c %MOUNT_C%" ^
      -c "!NETCMD!" ^
      -c "c:" ^
      -c "cd %CD_C%" ^
      -c "%C1%" ^
      !C_EXTRA! ^
      %FLAGS%
  ) else (
    start "" %WAIT_ARG% "%DOSBOX_EXE%" ^
      !IPX_ARGS! ^
      -c "mount c %MOUNT_C%" ^
      -c "imgmount d \"%ISO%\" -t iso" ^
      -c "!NETCMD!" ^
      -c "c:" ^
      -c "cd %CD_C%" ^
      -c "%C1%" ^
      !C_EXTRA! ^
      %FLAGS%
  )
) else (
  if "%ISO%"=="" (
    start "" %WAIT_ARG% "%DOSBOX_EXE%" ^
      -conf "%DOSBOX_CONF%" ^
      !IPX_ARGS! ^
      -c "mount c %MOUNT_C%" ^
      -c "!NETCMD!" ^
      -c "c:" ^
      -c "cd %CD_C%" ^
      -c "%C1%" ^
      !C_EXTRA! ^
      %FLAGS%
  ) else (
    start "" %WAIT_ARG% "%DOSBOX_EXE%" ^
      -conf "%DOSBOX_CONF%" ^
      !IPX_ARGS! ^
      -c "mount c %MOUNT_C%" ^
      -c "imgmount d \"%ISO%\" -t iso" ^
      -c "!NETCMD!" ^
      -c "c:" ^
      -c "cd %CD_C%" ^
      -c "%C1%" ^
      !C_EXTRA! ^
      %FLAGS%
  )
)

exit /b 0


:LaunchBootImage
if "%HDD1%"=="" (
  echo [ERROR] HDD1 missing in INI
  pause
  exit /b 20
)
if "%HDD1_SIZE%"=="" (
  echo [ERROR] HDD1_SIZE missing in INI
  pause
  exit /b 21
)
if "%BOOT_CMD%"=="" set "BOOT_CMD=boot -l c"

echo ==== BOOT IMAGE MODE ====
echo HDD1=%HDD1%
echo HDD1_SIZE=%HDD1_SIZE%
echo HDD2=%HDD2%
echo HDD2_SIZE=%HDD2_SIZE%
echo BOOT_CMD=%BOOT_CMD%
echo NETCMD=!NETCMD!
echo =========================
echo.

if "%DOSBOX_CONF%"=="" (
  if "!NETCMD!"=="" (
    if "%HDD2%"=="" (
      start "" %WAIT_ARG% "%DOSBOX_EXE%" ^
      !IPX_ARGS! ^
        -c "imgmount 2 %HDD1% -size %HDD1_SIZE% -t hdd -fs none" ^
        -c "%BOOT_CMD%" ^
        %FLAGS%
    ) else (
      start "" %WAIT_ARG% "%DOSBOX_EXE%" ^
      !IPX_ARGS! ^
        -c "imgmount 2 %HDD1% -size %HDD1_SIZE% -t hdd -fs none" ^
        -c "imgmount 3 %HDD2% -size %HDD2_SIZE% -t hdd -fs none" ^
        -c "%BOOT_CMD%" ^
        %FLAGS%
    )
  ) else (
    if "%HDD2%"=="" (
      start "" %WAIT_ARG% "%DOSBOX_EXE%" ^
      !IPX_ARGS! ^
        -c "!NETCMD!" ^
        -c "imgmount 2 %HDD1% -size %HDD1_SIZE% -t hdd -fs none" ^
        -c "%BOOT_CMD%" ^
        %FLAGS%
    ) else (
      start "" %WAIT_ARG% "%DOSBOX_EXE%" ^
      !IPX_ARGS! ^
        -c "!NETCMD!" ^
        -c "imgmount 2 %HDD1% -size %HDD1_SIZE% -t hdd -fs none" ^
        -c "imgmount 3 %HDD2% -size %HDD2_SIZE% -t hdd -fs none" ^
        -c "%BOOT_CMD%" ^
        %FLAGS%
    )
  )
) else (
  if "!NETCMD!"=="" (
    if "%HDD2%"=="" (
      start "" %WAIT_ARG% "%DOSBOX_EXE%" ^
        -conf "%DOSBOX_CONF%" ^
      !IPX_ARGS! ^
        -c "imgmount 2 %HDD1% -size %HDD1_SIZE% -t hdd -fs none" ^
        -c "%BOOT_CMD%" ^
        %FLAGS%
    ) else (
      start "" %WAIT_ARG% "%DOSBOX_EXE%" ^
        -conf "%DOSBOX_CONF%" ^
      !IPX_ARGS! ^
        -c "imgmount 2 %HDD1% -size %HDD1_SIZE% -t hdd -fs none" ^
        -c "imgmount 3 %HDD2% -size %HDD2_SIZE% -t hdd -fs none" ^
        -c "%BOOT_CMD%" ^
        %FLAGS%
    )
  ) else (
    if "%HDD2%"=="" (
      start "" %WAIT_ARG% "%DOSBOX_EXE%" ^
        -conf "%DOSBOX_CONF%" ^
      !IPX_ARGS! ^
        -c "!NETCMD!" ^
        -c "imgmount 2 %HDD1% -size %HDD1_SIZE% -t hdd -fs none" ^
        -c "%BOOT_CMD%" ^
        %FLAGS%
    ) else (
      start "" %WAIT_ARG% "%DOSBOX_EXE%" ^
        -conf "%DOSBOX_CONF%" ^
      !IPX_ARGS! ^
        -c "!NETCMD!" ^
        -c "imgmount 2 %HDD1% -size %HDD1_SIZE% -t hdd -fs none" ^
        -c "imgmount 3 %HDD2% -size %HDD2_SIZE% -t hdd -fs none" ^
        -c "%BOOT_CMD%" ^
        %FLAGS%
    )
  )
)

exit /b 0


:usage
echo Usage:
echo   %~nx0 ^<game_key^> host
echo   %~nx0 ^<game_key^> join
pause
exit /b 1


:LoadIni
for /f "usebackq tokens=1,* delims==" %%A in ("%~1") do (
  if not "%%A"=="" (
    if not "%%A:~0,1%%"=="#" (
      set "%%A=%%B"
    )
  )
)
exit /b 0
