@echo off
cd /d "%~dp0"
start "HomeCloud" /min node.exe src\server.js
timeout /t 3 /nobreak >nul
start "" http://localhost:3000