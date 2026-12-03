// Pull leads/deals from Excel files on OneDrive/SharePoint into Supabase.
// Runs on a schedule (see vercel.json) and can also be triggered manually by an admin.
//
// EXCEL_SHARE_URL may list ONE OR MORE "Anyone with the link" URLs (comma/space separated).
// Each workbook is auto-detected as one of two layouts:
//   - LEAD TRACKER: a single "Lead Tracker" sheet (Company/Contact/Owner/Stage/... per row).
//   - DEAL TRACKER: monthly tabs ("Closed in <month>" / "Pipeline in <month>") with
//                   Client Name / Project Type / Pricing / SDR Involved / Source / Current Status.
//
// Safe by default: INSERTS new rows only (never overwrites a lead edited inside the CRM),
// unless EXCEL_OVERWRITE=1, in which case value/notes/contact are refreshed too.
// Optional Microsoft Graph fallback (MS_TENANT_ID/MS_CLIENT_ID/MS_CLIENT_SECRET) for private files.

const { admin, checkCron } = require('../_lib/util');
const { downloadShare, parseAllSheets } = require('../_lib/excel');

const low = s => String(s == null ? '' : s).trim().toLowerCase();
const key = h => low(h).replace(/[^a-z0-9]+/g, '');
const hasLetter = s => /[A-Za-z]/.test(String(s || ''));

/* ------------------------- shared helpers ------------------------- */
function money(v) { const n = Number(String(v == null ? '' : v).replace(/[^0-9.]/g, '')); return isFinite(n) ? Math.round(n) : 0; }
function dateOnly(v) {
  if (v instanceof Date && !isNaN(v)) return new Date(v.getTime() - v.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const s = String(v == null ? '' : v).trim(); if (!s) return '';
  const m = /(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(s);
  if (m) return m[1] + '-' + String(m[2]).padStart(2, '0') + '-' + String(m[3]).padStart(2, '0');
  const d = new Date(s); if (!isNaN(d)) return d.toISOString().slice(0, 10);
  return '';
}
function hash(s) { let h = 0; for (let i = 0; i < s.length; i++) { h = (h * 31 + s.charCodeAt(i)) | 0; } return Math.abs(h).toString(36); }
function yes(v) { return /^(y|yes|true|1|approved|booked|done)/i.test(String(v == null ? '' : v).trim()); }
function priority(tier) { const s = low(tier); if (/hot|high|urgent|p1/.test(s)) return 'High'; if (/cold|low|p3/.test(s)) return 'Low'; return 'Medium'; }

/* ------------------------- LEAD TRACKER format ------------------------- */
const HEADER_MAP = {
  id: 'id', leadid: 'id', srno: 'id', sno: 'id', serialno: 'id', sr: 'id',
  company: 'company', companyname: 'company', account: 'company', accountname: 'company', organisation: 'company', organization: 'company', business: 'company',
  contact: 'contact', contactname: 'contact', contactperson: 'contact', name: 'contact', poc: 'contact', person: 'contact', clientname: 'contact',
  designation: 'designation', title: 'designation', contacttitle: 'designation', jobtitle: 'designation', role: 'designation',
  email: 'email', emailaddress: 'email', mailid: 'email',
  phone: 'phone', mobile: 'phone', phonenumber: 'phone', contactnumber: 'phone', number: 'phone',
  source: 'source', leadsource: 'source', channel: 'source',
  vertical: 'service', serviceinterest: 'service', verticalserviceinterest: 'service', service: 'service', product: 'service',
  leadgenrep: 'leadgen', leadgen: 'leadgen', generatedby: 'leadgen', sourcedby: 'leadgen', sdr: 'leadgen', bdr: 'leadgen',
  assignedsalesrep: 'owner', assignedrep: 'owner', salesrep: 'owner', assignedto: 'owner', assigned: 'owner', owner: 'owner', accountowner: 'owner', bdm: 'owner', handledby: 'owner', closer: 'owner',
  qualificationscore: 'score', score: 'score', leadscore: 'score',
  qualificationtier: 'tier', tier: 'tier', priority: 'tier', leadtier: 'tier',
  leadqualityrating: 'rating', qualityrating: 'rating', rating: 'rating',
  meetingapproved: 'meetingapproved', meetingbooked: 'meetingapproved',
  meetingdate: 'meetingdate', meetingon: 'meetingdate',
  salesstage: 'status', stage: 'status', status: 'status', leadstatus: 'status', dealstage: 'status', currentstatus: 'status',
  dealvalueestimate: 'value', dealvalue: 'value', value: 'value', amount: 'value', estimatedvalue: 'value', dealsize: 'value', budgetvalue: 'value',
  probability: 'prob', probabilitypercent: 'prob', prob: 'prob',
  datereceived: 'date', date: 'date', createddate: 'date', leaddate: 'date', received: 'date',
  nextfollowup: 'nextfollowup', nextfollowupdate: 'nextfollowup', followup: 'nextfollowup', followupdate: 'nextfollowup',
  comment: 'comment', comments: 'comment',
  notes: 'notes', note: 'notes', remarks: 'notes', latestupdate: 'notes', update: 'notes',
  website: 'website', url: 'website', industry: 'industry', country: 'country', city: 'city', location: 'city',
};
function headerField(h) {
  const k = key(h);
  if (HEADER_MAP[k]) return HEADER_MAP[k];
  if (/weighted/.test(k)) return null;
  if (/dealvalue|dealsize|estimatedvalue/.test(k)) return 'value';
  if (/qualityrating/.test(k)) return 'rating';
  if (/nextfollow/.test(k)) return 'nextfollowup';
  return null;
}
function stageIndex(v, meetingApproved) {
  const s = low(v);
  if (!s) return meetingApproved ? 1 : 0;
  if (/(won|closed\s*won|converted|client|deal\s*closed|signed|completed\b)/.test(s)) return 3;
  if (/(lost|dead|drop|not\s*interest|reject|closed\s*lost|unresponsive|disqualified)/.test(s)) return 4;
  if (/(nurture|hold|paused|parked|later|on\s*hold)/.test(s)) return 5;
  if (/(proposal|negoti|quote|discuss|pricing|contract)/.test(s)) return 2;
  if (/(discovery|meeting|demo|qualif|scheduled|call\s*book|connected|reached|responded|follow|intro)/.test(s)) return 1;
  return meetingApproved ? 1 : 0;
}
function findHeaderRow(values) {
  for (let r = 0; r < Math.min(values.length, 10); r++) {
    const fields = (values[r] || []).map(headerField).filter(Boolean);
    if ((new Set(fields)).has('company') && fields.length >= 4) return r;
  }
  return 0;
}
// Build lead objects from a single lead-tracker sheet.
function leadsFromLeadSheet(sheet, ctx) {
  const values = sheet.values || [];
  const hr = findHeaderRow(values);
  const headers = (values[hr] || []).map(headerField);
  const colOf = {}; headers.forEach((f, i) => { if (f && colOf[f] == null) colOf[f] = i; });
  const get = (row, f) => (colOf[f] != null ? String(row[colOf[f]] == null ? '' : row[colOf[f]]).trim() : '');
  const out = [];
  for (let r = hr + 1; r < values.length; r++) {
    const row = values[r]; if (!row || !row.length) continue;
    const company = get(row, 'company') || get(row, 'contact');
    if (!company || /^(total|grand total|subtotal|lead tracker)$/i.test(company)) continue;
    const explicitId = get(row, 'id');
    const id = explicitId ? 'XL-' + explicitId.replace(/[^A-Za-z0-9]/g, '')
      : 'XL-' + hash(low(company) + '|' + low(get(row, 'contact')) + '|' + low(get(row, 'email')));
    const ownerId = ctx.matchId(get(row, 'owner'));
    const leadGenId = ctx.matchId(get(row, 'leadgen'));
    const owner = ownerId || leadGenId || ctx.defOwner;
    const meetingApproved = yes(get(row, 'meetingapproved'));
    const s = stageIndex(get(row, 'status'), meetingApproved);
    const meetingDate = dateOnly(get(row, 'meetingdate'));
    out.push({
      id, company, contact: get(row, 'contact'), designation: get(row, 'designation'),
      email: get(row, 'email'), phone: get(row, 'phone'), website: get(row, 'website'),
      industry: get(row, 'industry') || 'Other', size: '11-50',
      country: get(row, 'country') || 'India', city: get(row, 'city'),
      source: normSource(get(row, 'source')), sourceDetails: 'Synced from ' + ctx.file + ' / ' + sheet.name,
      owner, value: money(get(row, 'value')), service: get(row, 'service') || 'General',
      s, priority: priority(get(row, 'tier')),
      nextFollowUp: dateOnly(get(row, 'nextfollowup')) || null, notes: [get(row, 'comment'), get(row, 'notes')].filter(Boolean).join(' — '),
      created: dateOnly(get(row, 'date')) || ctx.today, lastContacted: null, createdBy: leadGenId || owner,
      wonDate: s === 3 ? (meetingDate || ctx.today) : null, reached: s === 4 ? 1 : (s <= 3 ? s : 1),
      meetingDate: meetingDate || null, meetingType: meetingApproved ? 'Discovery' : null,
      seed: false, docs: [], fromExcel: true, xlKey: id, score: Number(String(get(row, 'score')).replace(/[^0-9.]/g, '')) || 0,
      tier: get(row, 'tier'), rating: get(row, 'rating'),
    });
  }
  return out;
}

/* ------------------------- DEAL TRACKER format ------------------------- */
// Consolidated lead-source taxonomy: lead-gen team runs LinkedIn outreach (one source),
// then referrals, then RFP/tender, everything else Other. Empty = lead-gen (the default channel).
function normSource(v) {
  const t = low(v);
  if (!t) return 'Lead Gen (LinkedIn)';
  if (/refer/.test(t)) return 'Referral';
  if (/rfp|tender|\bbid\b/.test(t)) return 'RFP / Tender';
  if (/linkedin|lead\s*gen|outreach|\btsm\b|\bsdr\b|cold/.test(t)) return 'Lead Gen (LinkedIn)';
  return 'Other';
}
const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const MONTH_RE = /(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s*(\d{4})?/i;
const DEAL_JUNK = /^(client name|total|grand total|q[1-4]\s*total|subtotal|closed in|pipeline in|lost|building)\b/i;
function dealHeaderField(h) {
  const k = key(h);
  const m = {
    clientname: 'company', client: 'company', projecttype: 'service', pricing: 'value', amount: 'value',
    sdrinvolved: 'owner', sdr: 'owner', source: 'source', currentstatus: 'status', status: 'status',
    note: 'notes', notes: 'notes', date: 'date',
  };
  return m[k] || null;
}
function monthToDate(sheetName) {
  const m = MONTH_RE.exec(sheetName || '');
  if (!m) return '';
  const mo = MONTHS[m[1].toLowerCase().slice(0, 3)];
  const yr = m[2] ? Number(m[2]) : 2025; // undated early tabs are 2025
  return yr + '-' + String(mo).padStart(2, '0') + '-01';
}
function dealStage(statusText, isLost, isClosed) {
  if (isLost) return 4;
  const s = low(statusText);
  if (/payment\s*rece|received|closed|signed|won|first\s*tranche|invoice\s*rais|\bpaid\b|live\b/.test(s)) return 3;
  if (/follow\s*up|contract|amount\s*agreed|invoice|payment\s*pending|negoti|proposal|quote|to\s*be|trying|set\s*up|\bsent\b|discussion|review/.test(s)) return 2;
  return isClosed ? 3 : 1;
}
function isDealWorkbook(sheets) {
  const monthTabs = sheets.filter(s => MONTH_RE.test(s.name)).length;
  if (monthTabs < 3) return false;
  // confirm a "Client Name" header somewhere
  return sheets.some(s => (s.values || []).slice(0, 8).some(r => (r || []).some(c => /client\s*name/i.test(String(c || '')))));
}
// Build lead objects from all deal-tracker month tabs.
function leadsFromDealSheets(sheets, ctx) {
  const out = [];
  for (const sheet of sheets) {
    const name = sheet.name;
    const isMonth = MONTH_RE.test(name), isLost = /lost|inactive/i.test(name);
    if (!isMonth && !isLost) continue; // skip yearly summary tabs (Sheet1) to avoid duplicating month rows
    const values = sheet.values || [];
    let hr = -1;
    for (let i = 0; i < Math.min(values.length, 8); i++) {
      if ((values[i] || []).some(c => /^client\s*name$|^client$/i.test(String(c || '').trim()))) { hr = i; break; }
    }
    if (hr < 0) continue;
    const colOf = {};
    (values[hr] || []).forEach((c, j) => { const f = dealHeaderField(c); if (f && colOf[f] == null) colOf[f] = j; });
    if (colOf.company == null) continue;
    const get = (row, f) => (colOf[f] != null && colOf[f] < row.length ? String(row[colOf[f]] == null ? '' : row[colOf[f]]).trim() : '');
    const titleRow = hr > 0 ? (values[hr - 1] || []).map(c => String(c || '')).join(' ') : '';
    const isClosed = /closed/i.test(name) || (/closed/i.test(titleRow) && !/pipeline/i.test(titleRow));
    const isPipeline = !isClosed && !isLost && /pipeline/i.test(titleRow + ' ' + name);
    const dealType = isLost ? 'lost' : (isClosed ? 'closed' : 'pipeline');
    const created = monthToDate(name) || ctx.today;
    for (let r = hr + 1; r < values.length; r++) {
      const row = values[r]; if (!row || !row.length) continue;
      const company = get(row, 'company');
      if (!company || !hasLetter(company) || DEAL_JUNK.test(company) || /total$/i.test(company)) continue;
      const ownerRaw = get(row, 'owner').split(/[\/,]/)[0].trim();
      if (/^q[1-4]\s*total/i.test(ownerRaw)) continue;
      const owner = ctx.matchId(ownerRaw) || ctx.defOwner;
      const status = get(row, 'status');
      const s = dealStage(status, isLost, isClosed);
      const notes = [status, get(row, 'notes')].filter(Boolean).join(' — ');
      const id = 'XL-D-' + hash(low(company) + '|' + low(name));
      out.push({
        id, company, contact: '', designation: '', email: '', phone: '', website: '',
        industry: 'Other', size: '11-50', country: 'India', city: '',
        source: normSource(get(row, 'source')), sourceDetails: 'Synced from ' + ctx.file + ' / ' + name,
        owner, value: money(get(row, 'value')), service: get(row, 'service') || 'General',
        s, priority: dealType === 'pipeline' ? 'High' : 'Medium', nextFollowUp: null, notes,
        created: dateOnly(get(row, 'date')) || created, lastContacted: null, createdBy: owner,
        wonDate: s === 3 ? (dateOnly(get(row, 'date')) || created) : null, reached: s === 4 ? 1 : (s <= 3 ? s : 1),
        meetingDate: null, meetingType: null, seed: false, docs: [],
        fromExcel: true, fromDeals: true, adminOnly: true, xlKey: id,
        currentStatus: status, dealMonth: name, dealMonthKey: (monthToDate(name) || created).slice(0, 7), dealType, hot: dealType === 'pipeline',
      });
    }
  }
  return out;
}

/* ------------------------- handler ------------------------- */
module.exports = async (req, res) => {
  if (!checkCron(req)) return res.status(401).json({ ok: false, error: 'unauthorized' });
  try {
    const raw = process.env.EXCEL_SHARE_URL;
    if (!raw) return res.status(200).json({ ok: false, error: 'EXCEL_SHARE_URL not set' });
    const urls = raw.split(/[\s,]+/).filter(Boolean);
    const wantSheet = process.env.EXCEL_SHEET || '';

    const sb = admin();
    const overwrite = process.env.EXCEL_OVERWRITE === '1';
    const today = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);

    const { data: mrows } = await sb.from('members').select('data');
    const members = (mrows || []).map(x => x.data).filter(Boolean);
    const activeM = members.filter(m => m.active !== false);
    const defOwner = process.env.EXCEL_DEFAULT_OWNER ||
      (activeM.find(m => m.team === 'Lead Generation') || activeM[0] || {}).id || null;
    function matchId(nameStr) {
      const n = low(nameStr); if (!n || !hasLetter(n)) return null;
      const first = n.split(/[\s(]/)[0];
      const m = members.find(x => low(x.name) === n) ||
        members.find(x => low(x.email) === n) ||
        members.find(x => low(x.email).split('@')[0] === n) ||
        members.find(x => low(x.name).split(' ')[0] === first && first.length > 1);
      return m ? m.id : null;
    }
    const ctx = { matchId, defOwner, today, file: '' };

    const { data: lrows } = await sb.from('leads').select('id');
    const have = new Set((lrows || []).map(r => r.id));

    const toInsert = [], toUpdate = [], files = [];
    let skipped = 0;

    for (const url of urls) {
      let sheets, fmt, file = 'shared workbook';
      try {
        sheets = parseAllSheets(await downloadShare(url));
      } catch (shareErr) {
        files.push({ error: String(shareErr && shareErr.message || shareErr) });
        continue;
      }
      ctx.file = file;
      fmt = isDealWorkbook(sheets) ? 'deal' : 'lead';
      let leads;
      if (fmt === 'deal') {
        leads = leadsFromDealSheets(sheets, ctx);
      } else {
        // lead tracker: prefer the configured sheet, else a "Lead Tracker" sheet, else first non-empty
        let pick = wantSheet && sheets.find(s => s.name === wantSheet);
        if (!pick) pick = sheets.find(s => /lead\s*tracker/i.test(s.name)) || sheets.find(s => (s.values || []).length > 1) || sheets[0];
        leads = leadsFromLeadSheet(pick, ctx);
      }
      let ins = 0;
      for (const lead of leads) {
        if (!have.has(lead.id)) { toInsert.push(lead); have.add(lead.id); ins++; }
        else if (overwrite) toUpdate.push(lead);
        else skipped++;
      }
      files.push({ format: fmt, file, sheets: sheets.length, parsed: leads.length, new: ins });
    }

    let inserted = 0, updated = 0;
    const rowFor = l => ({ id: l.id, owner: l.owner, created_by: l.createdBy, seed: false, data: l });
    for (let i = 0; i < toInsert.length; i += 200) {
      const chunk = toInsert.slice(i, i + 200);
      const { error } = await sb.from('leads').upsert(chunk.map(rowFor), { onConflict: 'id' });
      if (error) throw error; inserted += chunk.length;
    }
    if (overwrite) {
      for (const l of toUpdate) {
        const { data: cur } = await sb.from('leads').select('data').eq('id', l.id).limit(1);
        const d = cur && cur[0] && cur[0].data; if (!d) continue;
        const merged = Object.assign({}, d, {
          value: l.value, notes: l.notes, source: l.source, currentStatus: l.currentStatus,
          company: l.company, contact: l.contact || d.contact, email: l.email || d.email, phone: l.phone || d.phone,
        });
        const { error } = await sb.from('leads').update({ data: merged }).eq('id', l.id);
        if (!error) updated++;
      }
    }

    return res.status(200).json({ ok: true, inserted, updated, skipped, files });
  } catch (e) {
    return res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
};

module.exports.__test = {
  headerField, findHeaderRow, stageIndex, priority, money, dateOnly, yes, isDealWorkbook,
  leadsFromLeadSheet, leadsFromDealSheets, dealStage, monthToDate, HEADER_MAP,
};
