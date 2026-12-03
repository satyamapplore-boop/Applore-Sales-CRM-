# Live Excel → CRM sync (OneDrive / SharePoint)

The CRM reads leads straight from your Excel file on OneDrive/SharePoint and pulls new rows
into the pipeline automatically. You never upload the file again — you keep editing the sheet,
and the CRM fetches it on a schedule.

There are **two ways** to connect the file. Pick one:

- **A. Anonymous share link (recommended — no Microsoft app, 1 minute).** Works with an
  "Anyone with the link can view" URL. This is what's set up and tested.
- **B. Microsoft Graph (private file).** Needs a one-time Entra app registration. Only use this
  if your tenant forbids anonymous links. See the bottom of this doc.

---

## A. Anonymous share link (recommended)

### 1. Get the link
In OneDrive/SharePoint open the workbook → **Share** → change access to
**"Anyone with the link"** (View is fine) → **Copy link**.

### 2. Set environment variables on the Vercel project

| Variable | Required | Value |
|---|---|---|
| `EXCEL_SHARE_URL` | yes | The "Anyone with the link" URL (paste as-is). For several files, separate them with commas. |
| `EXCEL_SHEET` | yes* | The tab that holds the leads — for the current file that's **`Lead Tracker`**. |
| `EXCEL_DEFAULT_OWNER` | optional | Member id for rows whose rep name matches nobody. Defaults to a Lead Generation member. |
| `EXCEL_OVERWRITE` | optional | `1` = also refresh value/notes/contact on leads already imported. Default is insert-only. |
| `CRON_SECRET` | already set | Protects the sync endpoint. |

\* `EXCEL_SHEET` matters here because the workbook's **first tab is not the leads** (it's
"Probability Matrix"). The leads are on the **Lead Tracker** tab, so set it explicitly.
(If you ever omit it, the sync auto-picks a tab whose name contains "Lead Tracker".)

Redeploy after setting them.

### 3. Done
That's the whole setup. No Azure, no client secret, no per-person OneDrive login. The sync
downloads the file over HTTPS using the anonymous link and parses it server-side.

---

## How often it runs

- A **daily** baseline run is already configured in `vercel.json`.
- For **every-few-minutes** sync, either upgrade to **Vercel Pro** (then add
  `{ "path": "/api/cron/excel-sync", "schedule": "*/5 * * * *" }` to `vercel.json`),
  **or** use an external pinger on any plan — e.g. **cron-job.org**: schedule a GET to
  `https://applore-crm.vercel.app/api/cron/excel-sync` every 5 minutes with header
  `Authorization: Bearer <your CRON_SECRET>`.

## Test it

```
curl -H "Authorization: Bearer <CRON_SECRET>" https://applore-crm.vercel.app/api/cron/excel-sync
```

A healthy response looks like:

```
{"ok":true,"scanned":89,"inserted":89,"updated":0,"skipped":0,"unowned":0,
 "files":[{"via":"share-link","sheet":"Lead Tracker","header_row":2,"scanned":89,"mapped":{...}}]}
```

`mapped` shows which spreadsheet columns were recognized — handy for checking headers.
`unowned` counts rows whose rep name didn't match any CRM member (they fall back to the
default owner) — if that number is high, align the names in the sheet with member names.

---

## Column mapping (auto-detected)

The sync finds the **header row automatically** (it skips a title row like "Lead Tracker" above
the headers). These names are recognized (case/spacing/punctuation-insensitive):

| Spreadsheet column | Becomes |
|---|---|
| S. No / Lead ID | stable row id (`XL-<n>`) |
| Date Received | created date |
| **Lead Gen Rep** | who sourced it → `createdBy` |
| Company Name | company |
| Contact Name / Title | contact / designation |
| Lead Source | source |
| Vertical / Service Interest | service |
| Qualification Score | score |
| Qualification Tier (Hot/Warm/Cold) | priority (High/Medium/Low) |
| Meeting Approved? / Meeting Date | meeting flag + date |
| **Assigned Sales Rep** | who owns the deal → `owner` |
| Sales Stage | pipeline stage (see below) |
| Deal Value Estimate | value (₹) |
| Comment + Notes | notes (joined) |
| Next Follow-up Date | next follow-up |

**Two different people**: *Lead Gen Rep* and *Assigned Sales Rep* are kept separate — the sales
rep owns the lead in the pipeline; the lead-gen rep is recorded as the creator. If a row has no
assigned sales rep yet, the lead-gen rep owns it until one is assigned.

**Sales Stage → pipeline**: Discovery/Meeting → Meeting · Proposal Sent/Negotiation → Proposal
Discussion · Won → Won · Lost/Unresponsive → Lost · Nurture/Hold → On Hold.

### Behaviour
- **Insert-only by default**: new sheet rows become new leads; leads already in the CRM are left
  untouched (so a rep moving a lead in the pipeline is never overwritten by the sheet).
- A row is matched by its **S. No / ID** if present, otherwise by Company + Contact + Email.
- Set `EXCEL_OVERWRITE=1` to also refresh value/notes/contact on existing leads (stage & owner
  still stay as set in the CRM).

### ⚠️ A durability note
The current link points at a file on **one person's personal OneDrive**
(`…-my.sharepoint.com/personal/ravgun_singh…`). If that person leaves, or the link is turned
off, the sync stops. For a team tool, move the workbook to a **SharePoint / Teams site** the
whole team owns, then update `EXCEL_SHARE_URL` to the new "Anyone with the link" URL. Nothing
else changes.

---

## B. Microsoft Graph (private file, optional)

Only needed if your tenant blocks "Anyone with the link" sharing. If `MS_TENANT_ID`,
`MS_CLIENT_ID` and `MS_CLIENT_SECRET` are set, the sync uses Graph automatically when the plain
download fails.

1. **portal.azure.com** → **Microsoft Entra ID** → **App registrations** → **New registration**
   (name `Applore CRM Sync`, "This organization only").
2. Copy **Application (client) ID** → `MS_CLIENT_ID`, **Directory (tenant) ID** → `MS_TENANT_ID`.
3. **Certificates & secrets** → **New client secret** → copy the **Value** → `MS_CLIENT_SECRET`.
4. **API permissions** → **Microsoft Graph** → **Application permissions** → add
   **`Files.Read.All`** (and **`Sites.Read.All`** for a SharePoint site) → **Grant admin
   consent**.
5. Keep `EXCEL_SHARE_URL` set to the file's share link and `EXCEL_SHEET` to the tab name.
