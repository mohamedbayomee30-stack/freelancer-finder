@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 18 or newer is required.
  echo Install it from https://nodejs.org and then run this file again.
  pause
  exit /b 1
)
if not exist "node_modules\express\package.json" (
  echo Installing required packages. This needs an internet connection on first run...
  call npm install
  if errorlevel 1 (
    echo Package installation failed. Check your internet connection and try again.
    pause
    exit /b 1
  )
)
if not exist "node_modules\vite\package.json" (
  echo Installing required packages. This needs an internet connection on first run...
  call npm install
  if errorlevel 1 (
    echo Package installation failed. Check your internet connection and try again.
    pause
    exit /b 1
  )
)
echo Starting Freelancer Finder server...
start "Freelancer Finder Server" /min "%ComSpec%" /k "cd /d ""%~dp0"" && node server.js"
for /L %%i in (1,1,15) do (
  powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $r=Invoke-WebRequest -UseBasicParsing http://localhost:4173/api/health -TimeoutSec 1; if($r.StatusCode -eq 200){exit 0}else{exit 1} } catch { exit 1 }" >nul 2>nul
  if not errorlevel 1 goto :open
  timeout /t 1 /nobreak >nul
)
echo.
echo The server did not respond on port 4173.
echo Check the server window for errors. Another app may already be using this port.
pause
exit /b 1
:open
start "" http://localhost:4173
echo Freelancer Finder is running at http://localhost:4173
endlocal
