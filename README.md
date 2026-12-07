# GymPulse — Enterprise Gym Membership & Renewal Automation

A modern, mobile-first **Web + PWA** application built for gym owners to manage memberships, track payments, search member profiles, and automate **2-day expiry reminders** and **daily morning owner reports**—with zero spreadsheets required.

## Key Features
- **Owner Portal Authentication:** Secure multi-gym owner **Sign In** and **Register** flow (`PBKDF2-SHA256` passwords + signed `HttpOnly` session cookies).
- **One-Time Member Registration:** Register a member once with optional initial plan (`1M`, `3M`, `6M`, `12M`).
- **Smart Payment & Expiry Extension:** Select duration pills (`1M`, `3M`, `6M`, `12M`) to automatically extend validity (`max(current_expiry, today) + months_paid`).
- **Member Details Directory:** Instant search by **Name** or **Mobile Number**, status filter chips (*All / Active / Expiring / Expired*), full payment history, edit member, and 2-tap **Undo** payment.
- **2-Day Advance Reminders & 7:00 AM Owner Report:** Automated daily scheduler + manual **"Run Now"** trigger with pluggable **Telegram**, **Email (SMTP)**, and **Meta WhatsApp Cloud API** support.
- **Responsive Enterprise UI:** Collapsible sidebar & Master–Detail split on desktop; thumb-friendly bottom navigation, `48px+` touch targets, and 1-tap Call/WhatsApp on mobile.

## Quick Start (Local)
```bash
pip install -r requirements.txt
uvicorn app:app --host 0.0.0.0 --port 8000
```
Open `http://127.0.0.1:8000` in your browser.
- **Demo Owner Credentials:** `admin` / `gym1234` *(or click **Register** to create a new gym owner account)*.

## Environment Variables (Optional)
Copy `.env.example` to `.env` to configure:
- `OWNER_USERNAME`, `OWNER_PASSWORD`, `SESSION_SECRET`
- `DAILY_REPORT_TIME` (default `07:00`)
- `TELEGRAM_BOT_TOKEN` & `TELEGRAM_OWNER_CHAT_ID`
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `OWNER_EMAIL`
- `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_TEMPLATE_NAME`

## Deploying for a Live Public Demo
> **Note:** Because GymPulse includes a Python FastAPI backend and database, **GitHub Pages** alone cannot run the backend. To get a live public demo URL from your GitHub repo, connect the repo to **Render**, **Railway**, or **Koyeb** with:
> - **Build Command:** `pip install -r requirements.txt`
> - **Start Command:** `uvicorn app:app --host 0.0.0.0 --port $PORT`

