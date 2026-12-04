# Godown Hisaab — Inventory App

Ek simple aur fast inventory app jisme aap hisaab rakh sakte hain ki **kitna maal aaya**, **kitna maal bik gaya**, aur **abhi godown mein kitna bacha hai** — bina bar-bar godown check kiye.

## Features
- **Live Godown Stock**: Har item ka live stock, godown/rack location, aur stock value ek jagah.
- **+ Maal Aaya / − Maal Bika**: 2-click quick stock in/out entry with live preview aur oversell protection.
- **Low Stock & Khatam Alerts**: Jab koi maal set ki gayi limit se kam ya 0 ho jaye to turant alert banner dikhta hai.
- **Aaya / Bika Hisaab (Ledger)**: Har entry ki date, party naam, bill note, aur `Before → After` stock balance (Undo option ke saath).
- **Period Reports & Export**: Aaj, 7 Din, Is Mahine, ya All-Time report dekhein; Excel (CSV) export, Print, aur JSON Backup/Restore karein.
- **Multi-User Login (Phone + Password)**: Bina OTP, 100% free Shop Name + Phone Number + Password registration/login with scrypt-hashed passwords aur 30-day persistent session cookie. Har dukandar ko sirf apna isolated stock aur hisaab dikhta hai.
- **PWA Installable App (Android, iOS & Desktop)**: `manifest.json`, `192x192` & `512x512` PNG icons, Service Worker, aur UI mein **📲 Install App** button.
- **Android, iOS & PC Live Auto-Sync**: Server-Sent Events (`/api/events`) se ek hi shop account par logged in sabhi devices par real-time sync.
- **Cloud Persistence (Firebase Firestore)**: `FIREBASE_SERVICE_ACCOUNT` environment variable set karne par saara data Firebase Firestore (`godown_items` & `godown_transactions`) mein save hota hai taaki Render restart par bhi data safe rahe. Local chalane par fallback `data/inventory.json` mein save hota hai.

## Render + Firebase Firestore Setup
1. Firebase Console → Project Settings → Service Accounts → **Generate new private key** (JSON file download hogi).
2. Render Dashboard → aapki Web Service → **Environment** → Add Environment Variable:
   - **Key:** `FIREBASE_SERVICE_ACCOUNT`
   - **Value:** Downloaded JSON file ka poora content (single JSON string).
3. Service deploy / restart karein — `/api/health` par `"storage": "firestore"` dikhega.

## Local Kaise Chalayein (How to Run Locally)
- Windows par **`start.bat`** par double-click karein, ya terminal mein chalayein:
  ```bash
  npm install
  npm start
  ```
- Browser mein kholein: `http://localhost:3456`
