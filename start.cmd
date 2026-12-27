@echo off
setlocal
cd /d "%~dp0"
if not exist api\.env copy api\.env.example api\.env
if not exist web\.env.local copy web\.env.example web\.env.local
findstr /r "^FIREBASE_SERVICE_ACCOUNT_B64=." api\.env >nul
if errorlevel 1 goto configure
findstr /r "^NEXT_PUBLIC_FIREBASE_API_KEY=." web\.env.local >nul
if errorlevel 1 goto configure
if not exist .venv\Scripts\python.exe py -3.12 -m venv .venv
if errorlevel 1 goto fail
.venv\Scripts\python.exe -m pip install -r api\requirements.txt
if errorlevel 1 goto fail
cd web
if not exist node_modules\.bin\next.cmd call npm ci
if errorlevel 1 goto fail
cd ..\api
if not exist data\model.joblib ..\.venv\Scripts\python.exe train.py
if errorlevel 1 goto fail
if not exist data\pipeline.json ..\.venv\Scripts\python.exe pipeline.py
if errorlevel 1 goto fail
start "FocusIQ API" cmd /k "..\.venv\Scripts\python.exe -m uvicorn main:app --port 8000"
cd ..\web
start "FocusIQ web" cmd /k "npm run dev"
echo Open http://localhost:3000 when both windows are ready.
pause
exit /b
:configure
echo Fill api\.env and web\.env.local as shown in README.md, then run again.
pause
exit /b
:fail
echo Setup failed. See README.md.
pause
exit /b 1
