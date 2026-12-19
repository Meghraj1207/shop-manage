# Repair Shop Management System (HTML / CSS / JS + Google Sheets)

A free, zero-server repair shop web app built with plain HTML, CSS, and JavaScript. Host it for free on **GitHub Pages** and store all your customer & repair records in your own **Google Spreadsheet**.

## Features

- **Main Shop Dashboard (`index.html`)** — Total jobs, active repairs, customers, balance due, recent jobs, and status breakdown.
- **Repair Intake Form** — Auto-generated Job/Ticket numbers (`REP-0001`, `REP-0002`, …), returning customer lookup by phone number, device info, serial/IMEI, accessories checkboxes, problem description, diagnosis, billing auto-calculation, and warranty.
- **Repair Records Table** — Instant search, filter by status/device, sort, inline status dropdown, view/edit/delete, WhatsApp update link, and CSV export/import.
- **Customer Database** — Automatically groups repeat customers by phone number, showing total visits, active jobs, total spent, balance due, full history, and one-click "+ Job".
- **Printable Receipts & Job Cards** — 3 print-ready layouts via browser Print:
  - **A4 Dual Copy** (Customer Copy + Shop Copy with cut line — passcode & internal notes only appear on Shop Copy)
  - **A4 Single Full Service Receipt**
  - **80mm Thermal POS Slip**
- **Single-User Login Authentication** — Real ID + Password sign-in verified privately by Google Apps Script (`Code.gs`) with expiring session tokens, Logout button, and password-change UI inside Settings. Never stores your password in GitHub.
- **Customer Status Tracker (`track.html`)** — Standalone customer-facing lookup page with no link back to the Shop Manager. Customers can check their live repair status with their Job # (and optional phone verification) without seeing other customers' data or private notes. Also works via `index.html?track=REP-0001`.
- **Google Sheet Sync + Local Demo Mode** — Works immediately in the browser before connecting Google Sheets, and syncs live once configured.

---

## Step 1: Connect Your Google Spreadsheet (Free, 1 Minute)

1. Go to [Google Sheets](https://sheets.google.com) and create a new blank spreadsheet (e.g., `Shop Repairs`).
2. Click **Extensions → Apps Script**.
3. Delete any starter code in `Code.gs`, then copy & paste the entire contents of [`google-apps-script/Code.gs`](google-apps-script/Code.gs).
4. **Set your Login ID & Password** near the top of `Code.gs`:
   - `const ADMIN_USERNAME = 'admin';`
   - `const ADMIN_PASSWORD = 'change-me-123';` *(change this to a strong password!)*
   - After signing in, you can also update your ID & password anytime inside **Sheet & Settings → Login Account & Password** (stored hashed in Google's private `ScriptProperties`).
   - Note: The customer tracker (`track.html`) stays public without requiring login and only returns safe status fields for a single Job #.
5. Click **Save** (`Ctrl+S`).
6. Click **Deploy → New deployment**.
7. Click the gear icon next to *Select type* → choose **Web app**.
8. Set:
   - **Execute as:** `Me`
   - **Who has access:** `Anyone`
9. Click **Deploy** → authorize your Google account (if Google shows an "unverified app" warning, click **Advanced → Go to ... (unsafe) → Allow** — this is your own script).
10. Copy the **Web app URL** (it ends with `/exec`).
11. Open `index.html` → click **Configure Sheet URL** on the login screen (or log into **Local Demo Mode** with `admin` / `admin123` first, then go to **Sheet & Settings**) → paste the Web app URL → sign in with your Google Sheet credentials!

---

## Step 2: Deploy Free on GitHub Pages

1. After signing in, open **Sheet & Settings** in the app and click **Copy config.js** (or **Download config.js**).
2. Replace `js/config.js` with that copied content so **every phone, PC, or customer** who opens your GitHub link automatically connects to your Google Sheet and shows your shop details. Your login ID & password are **never** placed in `config.js`.
3. Create a new GitHub repository and upload all files from this folder.
4. Go to your repository **Settings → Pages**.
5. Under **Build and deployment**, select **Source: Deploy from a branch**, pick `main` / `/ (root)`, and click **Save**.
6. Wait ~1 minute — GitHub will give you a free live URL like:
   - Shop Dashboard: `https://yourusername.github.io/your-repo/index.html`
   - Customer Tracker: `https://yourusername.github.io/your-repo/track.html`
   - Direct Job Link: `https://yourusername.github.io/your-repo/index.html?track=REP-0001`

---

## Project Structure

```text
├── index.html                  # Main shop management dashboard
├── track.html                  # Customer-facing repair status tracker
├── css/styles.css              # UI styles, responsive layout & @media print rules
├── js/
│   ├── config.js               # Default shop branding & Google Sheet URL
│   ├── storage.js              # Google Sheets API sync, localStorage cache & CSV utils
│   ├── print.js                # A4 Dual, A4 Single & 80mm Thermal receipt renderer
│   ├── app.js                  # Dashboard, form, table, customer DB & settings logic
│   └── track.js                # Customer status tracking page logic
├── google-apps-script/Code.gs  # Free Google Sheets backend script
└── README.md                   # This guide
```

---

## Security & Privacy Note

- All admin reads/writes (`list`, `create`, `update`, `updateStatus`, `delete`, `bulkImport`, `changeCredentials`) require a valid server-issued session token from `Code.gs`.
- Login credentials are verified **on Google's servers** (never in HTML/JS on GitHub Pages), and changed passwords are stored **salted & SHA-256 hashed** in Apps Script `ScriptProperties`.
- Logging in supports basic brute-force rate limiting (10 failed attempts / 5 minutes).
- `track.html` has **no link back** to `index.html` and only exposes non-sensitive status fields for a single Job # (no device passcode, no internal notes, no customer list).
- Clicking **Logout** invalidates the session token on the server and clears cached records from browser storage in cloud mode.
"# shop-manage" 
