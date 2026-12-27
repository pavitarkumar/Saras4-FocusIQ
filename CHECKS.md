# Verification record

- Next.js production compilation with emulator settings passed.
- Seven automated API tests cover login barriers, deletion, QR expiration, two-account isolation, validation, phone replacement and concurrent single-use redemption.
- Browser test used a fictional number and Firebase Authentication emulator. It verified the OTP, consent and pairing flow. A test client exchanged the ticket, attempted replay, posted a simulated Android snapshot and checked that the web dashboard showed the update. Prediction, plan, disconnect, rejected post-disconnect upload and sign-out succeeded. Repeated with SQLite and the Firestore emulator.
- The QR rendered by the browser decoded successfully using the ZXing QR reader. The test used a screenshot, not a physical camera.
- Android package com.focusiq version 2.0 was compiled for minimum API level 29, target 35. Signature and ZIP alignment checked with Android SDK tools.
- Not exercised here: physical phone installation, OEM permission screens, live camera and background delivery, actual SMS, production reCAPTCHA, real Firebase credentials or cloud hosting. Before sharing, test with two different numbers on the deployed site and confirm only the intended account receives the data. Disconnect and test again.
