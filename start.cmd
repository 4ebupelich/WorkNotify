@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js 24 LTS & pause & exit /b 1)
start "" /b node -e "setTimeout(()=>require('child_process').exec('start http://127.0.0.1:4255'),1500)"
node server.js
pause
