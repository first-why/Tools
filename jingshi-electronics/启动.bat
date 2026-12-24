@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul || goto :node
where npm >nul 2>nul || goto :node
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||a===22&&b>=18?0:1)" || goto :node
if not exist "node_modules\.bin\next.cmd" (
  echo Installing dependencies and Prisma engines. The first run may take several minutes.
  set "PRISMA_SKIP_POSTINSTALL_GENERATE=1"
  call npm ci --no-fund --prefer-offline || goto :error
  set "PRISMA_SKIP_POSTINSTALL_GENERATE="
)
call npm run local
if errorlevel 1 goto :error
exit /b 0
:node
echo Please install Node.js 22.18 or later, including npm.
:error
pause
exit /b 1
