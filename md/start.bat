@echo off
cd /d "%~dp0"
chcp 65001 >nul
where node >nul 2>nul
if errorlevel 1 (
    echo Node.js not found. Please install Node.js and try again.
    pause
    exit /b 1
)
node server.js --open
if errorlevel 1 pause
