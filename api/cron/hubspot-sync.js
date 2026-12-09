// Push NEW leads from the Lead Tracker Excel file into HubSpot Contacts.
//
// Runs on a schedule (see vercel.json) and can also be hit manually by an admin.
// This is the HUBSPOT sync and is deliberately separate from excel-sync.js
// (which feeds the Supabase CRM). It is additive and idempotent:
//   - Only CREATES contacts that are not already in HubSpot (dedupe by Name + Company).
//   - Never updates or deletes existing contacts, and never touches HubSpot Deals.
//   - Only syncs leads whose lead-gen rep is in ALLOWED_LEADGEN (default: the current
//     lead-gen team). Old team members are therefore excluded automatically.
//
// Required env:
//   HUBSPOT_TOKEN      HubSpot private-app token (scopes: crm.objects.contacts
//                      read+write, crm.objects.owners read).
//   EXCEL_SHARE_URL    Same "Anyone with the link" OneDrive/SharePoint URL(s) used
//                      by excel-sync.js. The Lead Tracker workbook is auto-detected.
// Optional env:
//   ALLOWED_LEADGEN    Comma/space list of lead-gen first names to sync.
//                      Default: "nitesh,sunny,saloni".
//   EXCEL_SHEET        Exact sheet name to prefer inside the workbook.
//   HUBSPOT_SYNC_DRYRUN=1  Parse + dedupe + resolve owners but do NOT create.

const { checkCron } = require('../_lib/util');
const { downloadShare, parseAllSheets } = require('../_lib/excel');

const HS = 'https://api.hubapi.com';

const low = s => String(s == null ? '' : s).trim().toLowerCase();
const clean = s => String(s == null ? '' : s).trim();

// Normalised Name+Company key for dedupe. Mirrors the one used for the initial
// manual load: strip accents, drop common legal/suffix tokens, keep [a-z0-9].
const SUFFIX_RE = /\b(pvt|private|ltd|limited|llp|inc|incorporated|co|corp|corporation|company|technologies|technology|tech|solutions|systems|labs|global|india|services)\b/g;
function strip(s) {
  return low(s).normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(SUFFIX_RE, '').replace(/[^a-z0-9]/g, '');
}
const dkey = (contact, company) => strip(contact) + '|' + strip(company);

function splitName(full) {
  const parts = clean(full).split(/\s+/).filter(Boolean);
  if (!parts.length) return { firstname: '', lastname: '' };
  if (parts.length === 1) return { firstname: parts[0], lastname: '' };
  return { firstname: parts[0], lastname: parts.slice(1).join(' ') };
}

/* --------------------------- HubSpot REST helpers --------------------------- */
async function hsFetch(token, path, opts = {}) {
  const res = await fetch(HS + path, {
    ...opts,
    headers: {
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
      ...(opts.headers || {}),
    },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error('HubSpot ' + res.status + ' ' + path + ' ' + body.slice(0, 300));
  }
  return res.status === 204 ? null : res.json();
}

// firstName(lower) -> owner id. Owners are the HubSpot users leads get assigned to.
async function loadOwners(token) {
  const byFirst = {};
  let after = '';
  do {
    const q = '/crm/v3/owners?limit=100' + (after ? '&after=' + encodeURIComponent(after) : '');
    const data = await hsFetch(token, q);
    for (const o of data.results || []) {
      const f = low(o.firstName);
      if (f && byFirst[f] == null) byFirst[f] = o.id; // first match wins
    }
    after = data.paging && data.paging.next && data.paging.next.after;
  } while (after);
  return byFirst;
}

// Set of normalised Name+Company keys already present in HubSpot.
async function loadExistingKeys(token) {
  const keys = new Set();
  let after = '';
  do {
    const q = '/crm/v3/objects/contacts?limit=100&properties=firstname,lastname,company'
      + (after ? '&after=' + encodeURIComponent(after) : '');
    const data = await hsFetch(token, q);
    for (const c of data.results || []) {
      const p = c.properties || {};
      const full = [p.firstname, p.lastname].filter(Boolean).join(' ');
      keys.add(dkey(full, p.company));
    }
    after = data.paging && data.paging.next && data.paging.next.after;
  } while (after);
  return keys;
}

/* ----------------------------- Lead Tracker parse ---------------------------- */
function pickLeadSheet(sheets, wantSheet) {
  if (wantSheet) {
    const s = sheets.find(x => x.name === wantSheet);
    if (s) return s;
  }
  return sheets.find(s => /lead\s*tracker/i.test(s.name)) || null;
}

function parseLeads(sheet) {
  const vals = sheet.values || [];
  let hr = vals.findIndex(r => (r || []).some(c => /company\s*name/i.test(String(c || ''))));
  if (hr < 0) hr = 0;
  const H = (vals[hr] || []).map(clean);
  const idx = re => H.findIndex(h => new RegExp(re, 'i').test(h));
  const col = {
    leadgen: idx('lead gen rep'), company: idx('company name'),
    contact: idx('contact name'), title: idx('contact title'),
  };
  const g = (row, c) => (c >= 0 && c < row.length) ? clean(row[c]) : '';
  const out = [];
  for (let r = hr + 1; r < vals.length; r++) {
    const row = vals[r]; if (!row || !row.length) continue;
    const company = g(row, col.company);
    const contact = g(row, col.contact);
    if (!company && !contact) continue;
    if (/^(total|grand total|subtotal|lead tracker)$/i.test(company)) continue;
    out.push({ leadGen: g(row, col.leadgen), company, contact, title: g(row, col.title) });
  }
  return out;
}

/* --------------------------------- handler ---------------------------------- */
module.exports = async (req, res) => {
  if (!checkCron(req)) return res.status(401).json({ ok: false, error: 'unauthorized' });
  try {
    const token = process.env.HUBSPOT_TOKEN;
    if (!token) return res.status(200).json({ ok: false, error: 'HUBSPOT_TOKEN not set' });
    const raw = process.env.EXCEL_SHARE_URL;
    if (!raw) return res.status(200).json({ ok: false, error: 'EXCEL_SHARE_URL not set' });

    const allowed = new Set(
      (process.env.ALLOWED_LEADGEN || 'nitesh,sunny,saloni')
        .split(/[\s,]+/).map(low).filter(Boolean)
    );
    const dryRun = process.env.HUBSPOT_SYNC_DRYRUN === '1';
    const wantSheet = process.env.EXCEL_SHEET || '';
    const urls = raw.split(/[\s,]+/).filter(Boolean);

    // 1) Find the Lead Tracker and parse its rows.
    let leads = null, sheetName = '';
    const files = [];
    for (const url of urls) {
      let sheets;
      try { sheets = parseAllSheets(await downloadShare(url)); }
      catch (e) { files.push({ error: String(e && e.message || e) }); continue; }
      const sh = pickLeadSheet(sheets, wantSheet);
      files.push({ sheets: sheets.length, leadTracker: !!sh });
      if (sh) { leads = parseLeads(sh); sheetName = sh.name; break; }
    }
    if (!leads) return res.status(200).json({ ok: false, error: 'no Lead Tracker sheet found', files });

    // 2) Keep only current-team leads that have a usable name/company.
    const team = leads.filter(l => allowed.has(low((l.leadGen || '').split(/[\s(]/)[0])));

    // 3) Resolve owners + existing contacts from HubSpot.
    const [owners, existing] = await Promise.all([loadOwners(token), loadExistingKeys(token)]);

    // 4) Build the create list: team leads not already in HubSpot.
    const toCreate = [];
    let dupes = 0;
    for (const l of team) {
      const k = dkey(l.contact, l.company);
      if (existing.has(k)) { dupes++; continue; }
      existing.add(k); // guard against in-batch duplicates
      const { firstname, lastname } = splitName(l.contact);
      const props = { company: l.company };
      if (firstname) props.firstname = firstname;
      if (lastname) props.lastname = lastname;
      if (l.title) props.jobtitle = l.title;
      const ownerId = owners[low((l.leadGen || '').split(/[\s(]/)[0])];
      if (ownerId) props.hubspot_owner_id = String(ownerId);
      toCreate.push({ properties: props });
    }

    const summary = {
      sheet: sheetName, parsed: leads.length, team: team.length,
      alreadyInHubSpot: dupes, toCreate: toCreate.length,
    };
    if (dryRun) return res.status(200).json({ ok: true, dryRun: true, ...summary });

    // 5) Create in batches of 100 (HubSpot batch-create limit).
    let created = 0;
    for (let i = 0; i < toCreate.length; i += 100) {
      const inputs = toCreate.slice(i, i + 100);
      const r = await hsFetch(token, '/crm/v3/objects/contacts/batch/create', {
        method: 'POST', body: JSON.stringify({ inputs }),
      });
      created += (r && r.results ? r.results.length : inputs.length);
    }

    return res.status(200).json({ ok: true, created, ...summary });
  } catch (e) {
    return res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
};

module.exports.__test = { strip, dkey, splitName, parseLeads, pickLeadSheet };
