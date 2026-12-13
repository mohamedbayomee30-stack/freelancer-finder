@echo off
setlocal
cd /d "%~dp0"

REM Prepare the local Google Gemini configuration. The API key stays on this machine.
if not exist ".env" (
  copy /Y ".env.example" ".env" >nul
  echo Created .env from .env.example.
)
findstr /R /C:"^[ ]*GEMINI_API_KEY[ ]*=[ ]*[^ ]" ".env" >nul 2>nul
if errorlevel 1 (
  echo.
  echo Google Gemini API key is missing. The website can still run, but the AI chatbot stays disabled.
  echo Add your private key after GEMINI_API_KEY= in the Notepad window, save the file, then continue.
  start "" notepad "%~dp0.env"
  echo.
  echo Do not share your API key in screenshots or chat messages.
  pause
  findstr /R /C:"^[ ]*GEMINI_API_KEY[ ]*=[ ]*[^ ]" ".env" >nul 2>nul
  if errorlevel 1 echo No key was detected. The site will start, but the chatbot will remain disabled until you add one and restart the server.
)

REM Avoid silently opening an older server instance from a previous project folder.
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $r=Invoke-WebRequest -UseBasicParsing http://localhost:4173/api/health -TimeoutSec 1; if($r.StatusCode -eq 200){exit 0}else{exit 1} } catch { exit 1 }" >nul 2>nul
if not errorlevel 1 (
  echo A Freelancer Finder server is already running on port 4173.
  echo Close the previous minimized server window, then run start.bat again.
  pause
  exit /b 1
)

where py >nul 2>nul
if not errorlevel 1 (
  set "PYTHON=py -3"
) else (
  where python >nul 2>nul
  if errorlevel 1 (
    echo Python 3.10 or newer is required.
    echo Install Python from https://www.python.org/downloads/ and try again.
    pause
    exit /b 1
  )
  set "PYTHON=python"
)

if not exist ".venv\Scripts\python.exe" (
  echo Creating the Python virtual environment...
  %PYTHON% -m venv .venv
  if errorlevel 1 (
    echo Could not create the virtual environment.
    pause
    exit /b 1
  )
)

echo Installing or checking Python dependencies...
call ".venv\Scripts\python.exe" -m pip install -r requirements.txt
if errorlevel 1 (
  echo Dependency installation failed. Check your internet connection and try again.
  pause
  exit /b 1
)

echo Starting Freelancer Finder with FastAPI...
start "Freelancer Finder Server" /min ".venv\Scripts\python.exe" -m uvicorn app:app --host 0.0.0.0 --port 4173
for /L %%i in (1,1,20) do (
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
