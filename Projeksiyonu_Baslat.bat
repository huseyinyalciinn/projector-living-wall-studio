@echo off
chcp 65001 >nul
title Projector Living Wall Studio
cd /d "%~dp0"

echo ========================================================
echo   PROJECTOR LIVING WALL STUDIO / YASAYAN DUVAR STUDYOSU
echo ========================================================
echo.

rem Optional local settings (not committed): set PROJECTOR_IP=192.168.x.x
if exist "%~dp0projector.local.cmd" call "%~dp0projector.local.cmd"

for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /c:"IPv4" ^| findstr /c:"192.168."') do (
    set RAW_IP=%%a
    goto :got_ip
)
:got_ip
set LAN_IP=%RAW_IP: =%
if "%LAN_IP%"=="" set LAN_IP=localhost

if not "%PROJECTOR_IP%"=="" if exist "%~dp0tools\adb.exe" (
    echo [1/2] Opening the wall on the projector via wireless ADB ^(%PROJECTOR_IP%^)...
    "%~dp0tools\adb.exe" connect %PROJECTOR_IP%:5555 >nul 2>&1
    "%~dp0tools\adb.exe" -s %PROJECTOR_IP%:5555 shell am start -a android.intent.action.VIEW -d "http://%LAN_IP%:3080/" >nul 2>&1
) else (
    echo [1/2] ADB skipped. Open http://%LAN_IP%:3080/ in the projector browser.
)

echo [2/2] Starting the studio server...
echo.
echo   Wall / Duvar      : http://%LAN_IP%:3080/
echo   Phone / Telefon   : http://%LAN_IP%:3080/phone
echo.
echo   (Ctrl+C to stop / Kapatmak icin Ctrl+C)
echo ========================================================
node server.mjs
pause
