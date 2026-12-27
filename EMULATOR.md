# Local OTP practice without sending SMS

This optional setup uses the Firebase Authentication emulator and local SQLite. It cannot send real SMS. The APK expects a public HTTPS API on port 443. Use the deployed setup for the phone demo.

Install Node.js 24 and Python 3.12. Start each terminal from this extracted project root. The project name beginning with demo- and the emulator variables are for localhost only. Never add them to hosting. Start with no production .env files in this test copy.

## Terminal 1

~~~powershell
npx.cmd --yes firebase-tools@16.0.1 emulators:start --only auth --project demo-focusiq
~~~

## Terminal 2

~~~powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r api\requirements.txt
$env:FIREBASE_PROJECT_ID="demo-focusiq"
$env:FIREBASE_AUTH_EMULATOR_HOST="127.0.0.1:9099"
$env:WEB_ORIGIN="http://localhost:3000"
$env:STORAGE="sqlite"
Set-Location api
..\.venv\Scripts\python.exe -m uvicorn main:app --port 8000
~~~

## Terminal 3

~~~powershell
Set-Location web
npm.cmd ci
$env:NEXT_PUBLIC_FIREBASE_PROJECT_ID="demo-focusiq"
$env:NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN="demo-focusiq.firebaseapp.com"
$env:NEXT_PUBLIC_FIREBASE_API_KEY="demo-key"
$env:NEXT_PUBLIC_FIREBASE_APP_ID="demo-app"
$env:NEXT_PUBLIC_USE_AUTH_EMULATOR="true"
$env:NEXT_PUBLIC_API_URL="http://localhost:8000"
npm.cmd run dev
~~~

Open http://localhost:3000 and try the fictional number +16505550123. Read the verification code printed by the emulator in Terminal 1. After sign-in, accept consent, open Synthetic demo and generate a week. The demo config contains dummy values only. Close all three terminals to clear their temporary environment variables. Build the production frontend from a clean checkout with real Firebase web settings.
