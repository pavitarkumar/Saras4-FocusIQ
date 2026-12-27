# FocusIQ 2 • Pehle ye padho

**Aapko ek hi baar setup karna hai.** Students ko sirf website ka link aur FocusIQ-Connect.apk share karo. Har student apne number se login karega.

1. Firebase par dedicated project banao. Phone Authentication enable karo, SMS region mein India allow karo aur Firestore ka default database production mode mein banao. Is folder ki firestore.rules file publish karo.
2. Firebase mein Web app register karo. Web config ke chaar values Vercel mein jayenge. Firebase Admin service account ka secret sirf Render mein jayega. README.md mein exact variable names aur commands hain.
3. Private Git repository mein is folder ka content rakho. Vercel par web directory deploy karo. Firebase Authorized domains mein Vercel hostname add karo.
4. Render par render.yaml se API deploy karo. WEB_ORIGIN mein full Vercel URL do. Render ka HTTPS URL Vercel par NEXT_PUBLIC_API_URL mein daal kar redeploy karo.
5. Laptop par website kholo, phone OTP verify karo, consent do aur Connect phone dabao. Apne Android par naya APK install karo. Usage access allow karo, Scan QR dabao aur host aur number ke last four digits verify karo. Link & share dabao.
6. Ab Instagram ya koi doosri app use karo. Website par last sync time aur usage update check karo. Live mode ek baar mein ek ghanta chalta hai. Background option alag se enable hota hai. Device unlink karne ke liye Disconnect dabao.

Pehle Firebase ka fictional test number use karo. Actual SMS aur cloud requests ka charge lag sakta hai. Kisi ko OTP, QR, admin JSON ya .env mat bhejo. APK mein Firebase key bharne ki zarurat nahi hai.

README.md mein complete setup hai. DEMO.md mein viva aur EMULATOR.md mein bina real SMS ke local test ka process hai.
