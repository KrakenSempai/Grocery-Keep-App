# FreshKeep — Grocery Photo & Expiry Tracker (Laptop + Phone Sync)

Mobile-first Progressive Web App (PWA) for snapping grocery photos, tracking optional Mfg/Start dates (defaults to added date) and Expiry dates, and automating repeating **1/4 shelf-life reminders at 10:00 AM IST**.

---

## Live Sync & Deployment Guide (Free Tier)

### Step 1: Create Free Supabase Project (Database + Photos + Realtime Sync)
1. Go to [supabase.com](https://supabase.com) and create a free project.
2. Open **SQL Editor** → paste the contents of [supabase/schema.sql](supabase/schema.sql) → click **Run**.
   - This creates the `groceries` table, enables **Realtime** sync across laptop & phone, and creates the `grocery-photos` storage bucket.
3. Go to **Project Settings → API** and copy:
   - **Project URL** (e.g. `https://xxxx.supabase.co`)
   - **`anon` public key**

### Step 2: Host on HTTPS (Required for Phone Camera & PWA Install)
1. Push the contents of `/home/antigravity/freshkeep/` to a new **GitHub repository**.
2. Deploy on **Netlify**, **Vercel**, or **Cloudflare Pages** (all free, zero build step):
   - Import your GitHub repo.
   - Build command: *(leave blank)*
   - Output / Publish directory: `.`
3. Open your live `https://...` URL on both devices:
   - **Laptop:** Open **Settings** → paste your Supabase URL & Anon Key → click **Test Connection & Sync Now**. (Or pre-fill `config.js` so every device connects automatically.)
   - **Android (Chrome):** Menu → **Install app / Add to Home screen**.
   - **iPhone (Safari):** Share → **Add to Home Screen**.
   - Adding/editing/deleting an item on your phone now updates your laptop **in real time**.

### Step 3: Automate Daily 10:00 AM IST Push Alerts (GitHub Actions + ntfy)
1. Install the free **ntfy** app on your phone (Android/iOS) and subscribe to a private topic name (e.g., `freshkeep-yourname-9821`).
2. In your GitHub repo, go to **Settings → Secrets and variables → Actions** and add 3 secrets:
   - `SUPABASE_URL` → your Supabase Project URL
   - `SUPABASE_KEY` → your Supabase `anon` key (or `service_role` key if you enable stricter Auth/RLS later)
   - `NTFY_TOPIC` → your private ntfy topic name
3. Done! [`.github/workflows/expiry-reminders.yml`](.github/workflows/expiry-reminders.yml) runs automatically every day at **`04:30 UTC` (`10:00 AM IST`)** and sends push notifications only for items due under the **1/4 shelf-life rule**.
   - You can also trigger it manually anytime from the **Actions** tab → **Run workflow**.

---

## How the 1/4 Expiry Rule Works
- **4-day shelf life** (`4 ÷ 4 = 1`) → notifies **every day** at **10:00 AM IST**
- **16-day shelf life** (`16 ÷ 4 = 4`) → notifies **every 4th day** at **10:00 AM IST**
- Formula: `intervalDays = Math.max(1, Math.round(totalShelfLifeDays / 4))`

## Zero-Account Backup Options
- **Calendar `.ics` Export:** Open the **Schedule** tab → **Export All to Calendar (.ics)** to add repeating `10:00 AM Asia/Kolkata` alarms straight to your phone calendar.
- **Local JSON Export:** Use **Export groceries.json** and run `node automation/check-expiry.js ./groceries.json`.
