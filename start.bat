@echo off
rem Double-click to run the dashboard with silent receipt printing (--kiosk-printing).
rem Options: start.bat -Build   -Port 4000   -Fullscreen   -Browser edge   -Paper 58
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start-kiosk.ps1" %*
if errorlevel 1 pause
