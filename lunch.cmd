@echo off
setlocal
chcp 65001 >nul
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0lunch.ps1"
set "lunch_exit_code=%errorlevel%"
pause
exit /b %lunch_exit_code%
