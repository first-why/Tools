@echo off
setlocal
title AI-Compare
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
 echo Node.js 22.18+ required. Visit https://nodejs.org/ to install the LTS release.
 pause
 exit /b 1
)
if exist "runtime\start.mjs" (
 node "runtime\start.mjs" --open
) else (
 node "start.mjs" --open
)
if errorlevel 1 pause
