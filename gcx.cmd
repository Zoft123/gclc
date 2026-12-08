@echo off
setlocal
where node >nul 2>nul
if errorlevel 1 (
  echo error: Node.js 18 or later is required. Install it from https://nodejs.org/ 1>&2
  exit /b 1
)
node "%~dp0bin\gcx.js" %*
exit /b %ERRORLEVEL%
