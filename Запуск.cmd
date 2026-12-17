@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
 echo Установите Node.js 24 LTS с сайта https://nodejs.org/
 pause
 exit /b 1
)
set PORT=2026
start "" "http://localhost:2026/"
node lan.mjs
pause
