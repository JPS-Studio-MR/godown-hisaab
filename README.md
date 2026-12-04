# Godown Hisaab — Inventory App

Ek simple aur fast inventory app jisme aap hisaab rakh sakte hain ki **kitna maal aaya**, **kitna maal bik gaya**, aur **abhi godown mein kitna bacha hai** — bina bar-bar godown check kiye.

## Features
- **Live Godown Stock**: Har item ka live stock, godown/rack location, aur stock value ek jagah.
- **+ Maal Aaya / − Maal Bika**: 2-click quick stock in/out entry with live preview aur oversell protection.
- **Low Stock & Khatam Alerts**: Jab koi maal set ki gayi limit se kam ya 0 ho jaye to turant alert banner dikhta hai.
- **Aaya / Bika Hisaab (Ledger)**: Har entry ki date, party naam, bill note, aur `Before → After` stock balance (Undo option ke saath).
- **Period Reports & Export**: Aaj, 7 Din, Is Mahine, ya All-Time report dekhein; Excel (CSV) export, Print, aur JSON Backup/Restore karein.
- **Offline Disk Storage**: Saara data aapke computer par `data/inventory.json` file mein save hota hai.

## Kaise Chalayein (How to Run)
- Windows par **`start.bat`** par double-click karein, ya terminal mein chalayein:
  ```bash
  npm start
  ```
- Browser mein kholein: `http://localhost:3456`
