# Applore Sales CRM — Deployment & Handoff

The app is a static front-end (your original CRM, UI untouched) wired to **Supabase**
(database, auth, RLS) plus **Vercel serverless + Cron** for the 6 PM push reminders.

The Supabase side is **already fully set up and live**. Only the Vercel deploy +
environment variables remain — that is what this file walks through.

---

## 1. What is already done (live, no action needed)

**Supabase project:** `Applore Sales CRM`
- Project ref: `iqtwgqifqgipgzofpxmc`
- URL: `https://iqtwgqifqgipgzofpxmc.supabase.co`
- Region: Mumbai (ap-south-1)

Done on it:
- Tables for members, leads, activities, follow-ups, meetings, daily reports,
  notifications, lead sources, and web-push subscriptions.
- **All demo data migrated** (11 members, 50 leads, 177 activities, 15 follow-ups,
  8 meetings, 39 daily reports, 42 notifications, 8 sources).
- **Row Level Security** enforcing the exact role rules: admins see everything;
  reps see only their own leads / reports; everyone sees the member roster.
- **11 auth accounts** created (one per member), all with the password
  `Applore@2020`. Verified working (admin + rep sign-in tested end-to-end).

### Login accounts (all password `Applore@2020`)
| Email | Role |
|---|---|
| akshat.jain@applore.in | Admin |
| abhinav@applore.in | Admin |
| vaibhav@applore.in | Admin |
| satyam@applore.in | Admin |
| anusha@applore.in | Admin |
| arjun.mehta@applore.in | Rep (Sales) |
| vikram.singh@applore.in | Rep (Sales) |
| karan.malhotra@applore.in | Rep (Sales) |
| saloni@applore.in | Rep (Lead Gen) |
| nitesh@applore.in | Rep (Lead Gen) |
| sunny@applore.in | Rep (Lead Gen) |

> Change these passwords from the Supabase dashboard (Authentication → Users) or
> via the SQL you prefer. New members added from the in-app **Team** page are
> auto-created with the temp password in `NEW_USER_TEMP_PASSWORD` (below).

---

## 2. Deploy to Vercel

This repo is a zero-config static site + `/api` functions. Two options:

### Option A — Vercel CLI (fastest)
```bash
npm i -g vercel
cd applore-sales-crm
vercel --prod
```
Accept the defaults (framework: **Other**, no build command, output = project root).

### Option B — Dashboard
Push this folder to a Git repo, "Add New Project" in Vercel, import it.
Framework preset: **Other**. No build command. Root directory: `/`.

> A blank project named `applore-sales-crm` was already created under the
> "Vaibhav's projects" team — you can deploy into it, deploy into your own
> `satyamapplore` account, or delete it. Its Vercel Authentication is already
> turned off so the app is publicly reachable.

---

## 3. Environment variables (set in Vercel → Settings → Environment Variables)

Set these for **Production** (and Preview if you want). The front-end does NOT
need any of these — they are only for the cron/push/admin serverless functions.

| Key | Value | Notes |
|---|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | *(copy from Supabase)* | Supabase dashboard → Project Settings → **API Keys** → `service_role`. **Required** for the reminder cron + "Add member". Keep secret. |
| `VAPID_PRIVATE_KEY` | `*(set in Vercel env — not stored in repo)*` | Web-push signing key (generated for you). Keep secret. |
| `VAPID_PUBLIC_KEY` | `BA-dFmJC8IeZ_zU_-_4WmgGioFoys3HKtl2ur85UfCJ4xTNC4kmywZuJjR7kalr3yuqMr__Bx5L74FQwpUKkpkY` | Public push key. |
| `VAPID_SUBJECT` | `mailto:crm@applore.in` | Any mailto you like. |
| `CRON_SECRET` | `*(set in Vercel env — not stored in repo)*` | Vercel sends this to protect the cron endpoints. Keep secret. |
| `NEW_USER_TEMP_PASSWORD` | `Applore@2020` | Temp password for members added via the Team page. |
| `SUPABASE_URL` | `https://iqtwgqifqgipgzofpxmc.supabase.co` | Optional (has a fallback in code). |

After setting them, **redeploy** once so the functions pick them up.

> `SUPABASE_URL`, the anon key, and `VAPID_PUBLIC_KEY` are also baked into
> `config.js` for the browser — those three are safe to be public. The
> **service-role key and VAPID private key are never in front-end code.**

---

## 4. The 6 PM reminder (already wired)

`vercel.json` registers two crons (times are UTC; 12:30 UTC = 18:00 IST):
- `/api/cron/daily-reminder` — **Mon–Fri 18:00 IST**. Finds every active rep who
  has **not** submitted today's daily report and sends them a Web Push
  ("Submit your daily report") + an in-app bell notification. Push works with the
  tab closed (service worker `sw.js`). Clicking it opens the Daily Report page.
- `/api/cron/weekly-report` — **Fri 18:00 IST**. "Weekly report ready" notice.

Reps are prompted to allow notifications on first login; their subscription is
saved to Supabase. (Cron only sends once `SUPABASE_SERVICE_ROLE_KEY` is set.)

---

## 5. Repo layout
```
index.html, config.js, sw.js, icon.png   # static front-end (root)
assets/   dc-runtime.js, login.jpg, logo.png, mark.png, fonts via Google Fonts CDN
vendor/   supabase.js                     # Supabase JS client (vendored)
api/      cron/daily-reminder.js, cron/weekly-report.js,
          admin/create-user.js, admin/delete-user.js, _lib/util.js
supabase/migrations/                      # the SQL that was applied (reference)
vercel.json, package.json
```

## 6. Note
A handful of harmless `{{ ... }}` SVG-parse warnings may appear in the browser
console for the first ~100 ms on load (the static template before the runtime
hydrates). They have no functional effect and are invisible to users.
