# FocusIQ Connect 2.0

Sign in with a phone OTP on the web. Scan the website QR from the Android app. Each student gets a personal dashboard. One active phone per account. The same APK works for every student and reads the HTTPS API address from the website QR. You do not need to build an APK or configure Firebase on each phone.

The website is in web, the FastAPI server is in api, and Android source is in android-source. The separate FocusIQ-Connect.apk is the installable file. Use the 2.0 APK with this version of the site. The private-code prototype and its database are independent of these accounts.

## 1. Set up one Firebase project

1. Create a dedicated Firebase project on your Blaze plan. Under Project settings, add a **Web app**. Copy apiKey, authDomain, projectId and appId. No Android Firebase registration is needed because the browser handles authentication.
2. In Authentication, enable the Phone sign-in provider. Under Authentication settings, configure the SMS region policy to allow your users' countries, including India if needed. Add a fictional test number and code in the Phone provider for the first test. Do not share this test login with students. Add your Vercel production hostname under Authorized domains after deployment. Enter only the hostname there.
3. Create **Cloud Firestore** in Native mode using the default database named (default). Select production mode. In Rules, publish the contents of firestore.rules in this new project. It blocks direct browser and phone access to documents. The server uses the Admin SDK. Do not apply the project-wide rules to a database used by unrelated apps.
4. Under Project settings → Service accounts, generate a private key for the Firebase Admin SDK. Keep the JSON outside the repository. The API needs permission to verify user status and read/write Firestore. Prefer a dedicated least-privilege service account. Never put the private key in the web app, APK, QR code, Git or chat.
5. In PowerShell, produce the Render secret using your downloaded key. Save the downloaded file as focusiq-admin.json in Downloads for this command. Paste the result into the Render secret field, then clear the clipboard. Base64 is reversible and must be protected like the original key.

~~~powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$HOME\Downloads\focusiq-admin.json")) | Set-Clipboard
~~~

6. Set billing alerts, restrict SMS regions, review authentication quotas and monitor usage. OTP SMS, Firestore operations, hosting and optional AWS calls may cost money. Alerts do not impose a spending cap. Use test numbers for development.

## 2. Deploy the web app and backend

Keep the extracted folder with render.yaml as the root of a private Git repository. Check that .env files and service accounts are excluded before committing. Both hosts use this same repo.

**Vercel first.** Import the repository. Set the root directory to web and framework to Next.js. Enter these environment variables in Vercel project settings. The first deployment gives you a stable production hostname. You can leave the API variable unset until the backend is deployed. The site cannot load a workspace until it has the correct API URL.

| Vercel variable | Source |
| --- | --- |
| NEXT_PUBLIC_FIREBASE_API_KEY | Firebase web config apiKey |
| NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN | Web config authDomain, normally ending in firebaseapp.com |
| NEXT_PUBLIC_FIREBASE_PROJECT_ID | Web config projectId |
| NEXT_PUBLIC_FIREBASE_APP_ID | Web config appId |
| NEXT_PUBLIC_API_URL | Render public HTTPS origin, no path or trailing slash |

The NEXT_PUBLIC values are public browser config. Do not add any Admin credentials to Vercel. Add the exact production hostname to Firebase Authorized domains. If the web key has referrer restrictions, allow that origin.

**Render second.** Create a Blueprint from render.yaml, or a Python Web Service with api as Root Directory. Use these settings.

| Render variable | Value |
| --- | --- |
| FIREBASE_PROJECT_ID | Same projectId as the website |
| FIREBASE_SERVICE_ACCOUNT_B64 | Single-line clipboard value from step 1 |
| WEB_ORIGIN | Full Vercel production URL including https, no trailing slash |
| STORAGE | firestore |
| PYTHON_VERSION | 3.12.10 |
| OPENBLAS_NUM_THREADS | 1 |

~~~text
Build command
pip install -r requirements.txt && python train.py && python pipeline.py

Start command
python -m uvicorn main:app --host 0.0.0.0 --port $PORT
~~~

Wait for /health to return ready=true. It checks startup, not database permissions. On small instances, watch memory usage while loading the ML libraries. Choose sufficient memory if the host terminates the service.

**Finish on Vercel.** Set NEXT_PUBLIC_API_URL to the Render public HTTPS origin. Use an ordinary hostname on standard HTTPS port 443 without paths, credentials or query strings. Redeploy Vercel. The frontend settings are compiled at build time. Check that the Vercel production origin exactly matches WEB_ORIGIN. If the API hostname later changes, update the frontend, redeploy and scan a new QR. Students do not need a new APK.

Never set emulator variables on either deployment. For Firebase and Firestore alone leave all AWS, Databricks and PostgreSQL values blank.

## 3. First connection

1. Open the deployed site on a laptop. Enter a mobile number with its international country code. Accept the SMS notice and verify the code. Firebase creates an account on the first successful sign-in. Existing users return to the same workspace. Accept the separate usage consent.
2. On Dashboard → Android click **Connect phone**. A QR appears for 120 seconds. Keep it private. Refreshing replaces the previous ticket. A successful scan replaces any previously linked phone.
3. On the phone, install FocusIQ-Connect.apk from a trusted copy. Android 10 or above and a rear camera are needed. Open Usage settings, enable FocusIQ and return. Tap Scan QR, allow the camera and scan your own laptop screen. Verify the account ending and the exact API hostname against the site. Do not scan a QR sent by someone else.
4. Approve Link & share and allow notifications for live mode. Switch to another app for 30 seconds. Return to the website and check the last sync, categories and app list. Live sessions send a cumulative snapshot roughly every ten seconds for up to one hour. The visible dashboard checks every five seconds. Network delays, cold starts and Android restrictions can increase latency.
5. End live session stops rapid updates. The separate background checkbox requests approximately 15-minute updates from JobScheduler. This is best effort. Battery saver, force stop, network loss or reboot may delay or stop jobs. Reopen the app and toggle the option after a reboot. Sync now works manually. Use Disconnect to stop sharing and revoke the device. Website sign-out alone keeps the device linked.
6. Use Predictor → Use android social & gaming hours today to import selected categories. Today can be incomplete. Check averages before saving. Open AI Coach, set a date and marks target, and generate a feasible plan. Saved work and daily history appear on Dashboard.

## 4. Windows development

Install 64-bit Python 3.12 with py launcher and Node.js 24 LTS. For a local browser with the real Firebase project, check authorized domain settings. For actual phone testing use a deployed HTTPS API. The mobile app deliberately rejects localhost QR codes. For local OTP development without SMS see EMULATOR.md.

From the extracted root in PowerShell, prepare the API and web settings.

~~~powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r api\requirements.txt
.\.venv\Scripts\python.exe api\encode_key.py "$HOME\Downloads\focusiq-admin.json"
Copy-Item web\.env.example web\.env.local
notepad web\.env.local
~~~

Fill the four Firebase web values. Keep NEXT_PUBLIC_API_URL=http://localhost:8000 and WEB_ORIGIN=http://localhost:3000 for local work. Run start.cmd or use both commands below in separate PowerShell windows opened at the root.

~~~powershell
Set-Location api
..\.venv\Scripts\python.exe train.py
..\.venv\Scripts\python.exe pipeline.py
..\.venv\Scripts\python.exe -m uvicorn main:app --port 8000
~~~

~~~powershell
Set-Location web
npm.cmd ci
npm.cmd run dev
~~~

Open http://localhost:3000. Sign in, accept consent and choose Synthetic demo → Generate synthetic week. For release checks stop the dev server and run the following from the root.

~~~powershell
Set-Location api
..\.venv\Scripts\python.exe -m unittest -v
Set-Location ..\web
npm.cmd run build
npm.cmd start
~~~

## 5. Data and privacy

- FastAPI validates Firebase phone sign-in ID tokens and derives a workspace key from the UID. The QR has a random single-use ticket and the account reference, API origin and last four digits. It contains no OTP, admin key or reusable web login. The server stores token digests and redeems the ticket inside a transaction. A device can upload and disconnect. It cannot read dashboard data or create plans. The QR is a bearer secret until used or expired.
- Android resolves app names locally and sends names and daily seconds plus the IST date. Camera frames are decoded locally using ZXing. Messages, screenshots, contacts and browser history are not collected. A private app preference stores the device token. The Firestore document stores no full phone number. Firebase Authentication separately manages phone identity.
- One bounded document per account stores consent, current link, last sync, up to seven days per source and the last five predictions and plans. Older snapshots are pruned when a new snapshot arrives for that source. Inactive account data stays until removed. The UI shows the latest saved results. Withdraw consent & delete data removes the workspace and device link. It does not delete the Firebase Authentication identity. An administrator can remove that identity separately after deleting application data.
- Live sync can send about 360 updates per hour. A visible dashboard makes about 720 polling requests per hour. This design is for college-scale demonstration. There are basic per-process limits and a six-plan-per-minute guard per account. Before broad public rollout add centralized request limits, billing controls, monitoring, an account deletion process and a privacy review. Losing control of a recycled phone number can affect SMS-only account access.
- Only share the APK and the production website URL with students. The source archive and private credentials stay with the owner.

## 6. ML and optional services

The base model and samples/synthetic.csv use 1,000 synthetic rows, including random noise. The 80/20 split reports actual MAE and R² from the held-out rows. Synthetic estimates describe the assumptions in the generator. They do not prove that reducing screen time raises grades. Do not use the results to grade students. The model is separate from phone data. It does not automatically retrain on usage.

For retraining, prepare a cumulative de-identified CSV containing previous_marks, attendance, study_hours, social_hours, gaming_hours, sleep_hours and actual final_marks. Use percentages and non-overlapping hours. Stop the API first. Run from api and restart afterward.

~~~powershell
..\.venv\Scripts\python.exe train.py --actual "$HOME\Downloads\actual.csv"
~~~

This adds valid rows to the synthetic base. The test set is then mixed. A hosted rebuild uses the synthetic baseline unless you provide a separate private training process. Do not load untrusted joblib files.

- The default Firestore storage needs no Supabase account. For the optional PostgreSQL path run api/supabase.sql on a fresh Supabase database, set STORAGE=postgres and DATABASE_URL to the private session pooler URI with SSL. Version 2 uses one account record per Firebase identity. Changing stores does not migrate existing data. STORAGE=sqlite is for local development only.
- For S3 set AWS_REGION, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY and S3_BUCKET. Add AWS_SESSION_TOKEN for temporary credentials. pipeline.py exports only synthetic.csv to the focusiq prefix. Pandas also builds local features and bands.
- For Databricks import cloud/focusiq.py as a notebook and create a single-task job with permission to read the uploaded CSV and overwrite the dedicated features and bands prefixes. Set DATABRICKS_HOST, DATABRICKS_TOKEN and DATABRICKS_JOB_ID. Run pipeline.py. Inspect the job for completion. The footer reports submission status. Configured jobs can run on every Render build.
- For Bedrock, configure AWS credentials and BEDROCK_MODEL_ID for a Converse-capable model in your region. A Python agent tests 15-minute time swaps with the regression model and offers an achievable checkpoint. Bedrock can choose among the allowed finalists and write a tip. It receives routine comparisons, not app names. Without credentials the local planner works. Optional provider failures are indicated on screen.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| SMS unavailable | Phone provider, billing, SMS regions, authorized domain, reCAPTCHA and quota. Start with a fictional test number. |
| Sign-in works but dashboard fails | Project IDs must match. Check Render credentials, Firestore default database, WEB_ORIGIN and the Vercel rebuild. |
| Invalid QR | Scan the production site with the new app. The URL must be the public HTTPS origin on port 443. Generate a fresh code after two minutes. |
| Linked but no data | Check Usage access, network, notification permission and Sync now. Reopen the app after a cold start. |
| Cannot install over earlier APK | A different signing key may require uninstalling the previous app. Disconnect first. Reinstalling clears the local link. |
| Different totals from Digital Wellbeing | Session reconstruction uses available foreground events, one app at a time, from midnight IST. Multi-window, missing events and system labels affect totals. |

References: [Firebase web phone auth](https://firebase.google.com/docs/auth/web/phone-auth) · [Firebase ID verification](https://firebase.google.com/docs/auth/admin/verify-id-tokens) · [Firestore transactions](https://firebase.google.com/docs/firestore/manage-data/transactions) · [Android foreground session limits](https://developer.android.com/develop/background-work/services/fgs/timeout).
