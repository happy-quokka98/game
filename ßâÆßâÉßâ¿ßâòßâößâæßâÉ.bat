@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js ar aris dayenebuli. Gadmowere: https://nodejs.org  ^(LTS versia^), daayene da tavidan gaushvi es faili.
  pause
  exit /b
)
if not exist node_modules (
  echo Pirveli gashveba: vayeneb sachiro paketebs...
  call npm install
  if errorlevel 1 ( pause & exit /b )
)
call npm run build
if errorlevel 1 ( pause & exit /b )
node server.js
pause
