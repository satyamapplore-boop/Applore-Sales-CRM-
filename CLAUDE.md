# Working memory — Applore

## CRM: HubSpot (system of record)
- **Applore uses HubSpot as its CRM.** Treat HubSpot as the single source of truth
  for leads/contacts. Do not call anything else "the CRM."
- This repo is the **old custom CRM web app** (Vercel + Supabase). It is being
  **retired** and is **not** the CRM. Supabase here is legacy — never describe
  Supabase as Applore's CRM, and don't route CRM work to it.
- The repo is still useful only as **hosting/infrastructure** (Vercel project,
  Excel-download helpers, cron runner) for jobs that talk to HubSpot.

## Lead-gen team
- **Current team (include): Nitesh, Sunny, Saloni.**
- Old team (exclude): Vivek, Ravi, Sachin.
- HubSpot owner IDs: Nitesh = 33818619, Sunny = 30154523, Saloni = 34209455.

## Sheets → HubSpot sync
- Leads originate in the SharePoint **"Lead Tracker"** Excel workbook
  (URL lives in the `EXCEL_SHARE_URL` env var). The "Deal Tracker" workbook has
  no contact people and is not synced.
- Sync pushes leads into **HubSpot Contacts**, additive only:
  - Dedupe by normalised **Name + Company**.
  - **Only create** missing contacts; never update/delete existing contacts.
  - **Never touch HubSpot Deals.**
  - Set the lead-gen rep as **Contact Owner**.
  - Only sync current-team leads; exclude the old team.
- Automated hourly via `api/cron/hubspot-sync.js` (needs `HUBSPOT_TOKEN`).
