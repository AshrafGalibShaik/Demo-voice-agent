@echo off
title GoSahaja voice demo
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is missing. Install it from nodejs.org, then open this again. & pause & exit /b)
node server.mjs --open
pause
