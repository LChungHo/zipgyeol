@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 22 or newer is required. https://nodejs.org
  pause
  exit /b 1
)
if not exist "%~dp0node_modules\next\package.json" (
  call npm.cmd install
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
node scripts\start-app.mjs
if errorlevel 1 pause
