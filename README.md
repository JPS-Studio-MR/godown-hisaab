# Godown Hisaab — Bring Your Own Google Drive (BYOD) Inventory App

Ek simple aur fast inventory app jisme **har customer ka saara data uske khud ke Google Drive** (`appDataFolder` / `godown_hisaab_data.json`) mein save hota hai — aapka server ya database storage bilkul use nahi hota.

## Features
- **Continue with Google (`drive.appdata`):** Zero server database, zero OTP cost. App sirf apni hidden `godown_hisaab_data.json` file access karta hai; user ka baaki Google Drive bilkul safe rehta hai.
- **Instant Local Updates + Auto-Sync:** Har item add/edit/delete ya **+ Maal Aaya / − Maal Bika** entry turant UI mein dikhti hai aur background mein automatically Google Drive par sync hoti hai.
- **Android, iOS & Desktop PWA:** `manifest.json`, `192x192` & `512x512` icons, Service Worker, aur **📲 Install App** button. Ek hi Google account se Android aur iPhone dono par login karne par data auto-sync rehta hai.
- **Low Stock Alerts, Ledger & Reports:** Live stock alerts, `Before → After` stock balance ledger (Undo ke saath), period reports, Excel (CSV) export, aur JSON backup/restore.

## Render / Cloud Setup (`GOOGLE_CLIENT_ID`)
1. [Google Cloud Console](https://console.cloud.google.com/) mein ek project banayein.
2. **APIs & Services → Library** mein **Google Drive API** enable karein.
3. **OAuth consent screen** configure karein (scope: `https://www.googleapis.com/auth/drive.appdata`).
4. **Credentials → Create Credentials → OAuth client ID (Web application)** banayein aur:
   - **Authorized JavaScript origins** mein apna Render URL (`https://your-app.onrender.com`) aur local testing ke liye `http://localhost:3456` add karein.
5. Render Dashboard → **Environment** → variable add karein:
   - **Key:** `GOOGLE_CLIENT_ID`
   - **Value:** Aapka Google OAuth Client ID (`...apps.googleusercontent.com`)

## Local Kaise Chalayein
```bash
set GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
npm start
```
Browser mein kholein: `http://localhost:3456`
