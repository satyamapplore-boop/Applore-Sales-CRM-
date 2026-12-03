// DATO — admin AI assistant for the Applore Sales CRM.
// Pulls CRM data server-side from Supabase, builds a compact factual context,
// and asks Google Gemini to answer the admin's natural-language question.
// The Gemini API key lives ONLY in the GEMINI_API_KEY env var (never in the repo).
const { admin, requireAdmin } = require('../_lib/util');

const FOCUS = ['2026-04','2026-05','2026-06','2026-07','2026-08','2026-09','2026-10','2026-11','2026-12','2027-01','2027-02','2027-03'];
const TARGET_MONTHS = ['2026-11','2026-12','2027-01','2027-02','2027-03'];
const TARGET_TOTAL = 12600000; // ₹1.26 Cr Nov 2026 – Mar 2027
const MONL = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const STAGES = ['Lead','Meeting','Proposal Discussion','Won','Lost','On Hold'];

function money(n) {
  n = Math.round(n || 0);
  if (n >= 1e7) return '₹' + (n / 1e7).toFixed(2).replace(/\.?0+$/, '') + ' Cr';
  if (n >= 1e5) return '₹' + (n / 1e5).toFixed(2).replace(/\.?0+$/, '') + ' L';
  if (n >= 1e3) return '₹' + Math.round(n / 1e3) + 'k';
  return '₹' + n;
}
function mLabel(k) { const p = k.split('-'); return MONL[(+p[1]) - 1] + ' ' + p[0]; }

function buildContext(leads, members) {
  const memName = {};
  members.forEach(m => { memName[m.id] = m.name; });
  const deals = leads.filter(l => l && l.adminOnly && l.fromDeals);
  const lg = leads.filter(l => l && !l.adminOnly);
  const won = d => d.dealType === 'closed' || d.s === 3;
  const lost = d => d.s === 4;
  const sum = a => a.reduce((x, l) => x + (Number(l.value) || 0), 0);

  // Per-month deal breakdown across the focus window
  const byMonth = FOCUS.map(k => {
    const md = deals.filter(d => d.dealMonthKey === k);
    const w = md.filter(won), op = md.filter(d => !won(d) && !lost(d));
    const target = TARGET_MONTHS.indexOf(k) > -1 ? TARGET_TOTAL / TARGET_MONTHS.length : 0;
    return { month: mLabel(k), target: target, wonValue: sum(w), wonCount: w.length, openValue: sum(op), openCount: op.length };
  });
  const wonAll = deals.filter(won), openAll = deals.filter(d => !won(d) && !lost(d));
  const winFocus = deals.filter(d => TARGET_MONTHS.indexOf(d.dealMonthKey) > -1);
  const targetWon = sum(winFocus.filter(won));

  // Lead-gen pipeline
  const bySource = {}, byOwner = {};
  lg.forEach(l => { const s = l.source || 'Unknown'; bySource[s] = (bySource[s] || 0) + 1; const o = memName[l.owner] || 'Unassigned'; byOwner[o] = (byOwner[o] || 0) + 1; });

  const lines = [];
  lines.push('APPLORE SALES CRM — DATA SNAPSHOT (focus window Apr 2026 – Mar 2027)');
  lines.push('');
  lines.push('SALES DEALS (business module):');
  lines.push('- Total deals tracked: ' + deals.length + ' (' + wonAll.length + ' won, ' + openAll.length + ' open/pursuing, ' + deals.filter(lost).length + ' lost)');
  lines.push('- Total won value (all time in data): ' + money(sum(wonAll)));
  lines.push('- Open pipeline value (all open deals): ' + money(sum(openAll)));
  lines.push('- Target Nov 2026–Mar 2027: ' + money(TARGET_TOTAL) + ' | won so far in that window: ' + money(targetWon) + ' (' + Math.round(targetWon / TARGET_TOTAL * 100) + '%)');
  lines.push('');
  lines.push('PER-MONTH (month | target | won value (count) | open pipeline value (count)):');
  byMonth.forEach(m => {
    lines.push('- ' + m.month + ' | target ' + (m.target ? money(m.target) : '—') + ' | won ' + money(m.wonValue) + ' (' + m.wonCount + ') | open ' + money(m.openValue) + ' (' + m.openCount + ')');
  });
  lines.push('');
  lines.push('TOP OPEN DEALS (company, value, stage, owner, status):');
  openAll.sort((a, b) => (b.value || 0) - (a.value || 0)).slice(0, 20).forEach(d => {
    lines.push('- ' + (d.company || '—') + ' | ' + money(d.value) + ' | ' + (STAGES[d.s] || '?') + ' | ' + (memName[d.owner] || '—') + ' | ' + (d.currentStatus || '').slice(0, 60));
  });
  lines.push('');
  lines.push('LEAD-GEN PIPELINE:');
  lines.push('- Total leads: ' + lg.length);
  lines.push('- By source: ' + Object.keys(bySource).map(k => k + ' ' + bySource[k]).join(', '));
  lines.push('- By owner: ' + Object.keys(byOwner).map(k => k + ' ' + byOwner[k]).join(', '));
  return lines.join('\n');
}

async function callGemini(apiKey, prompt) {
  const models = ['gemini-2.0-flash', 'gemini-1.5-flash', 'gemini-flash-latest'];
  let lastErr = '';
  for (const model of models) {
    const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent';
    let res;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.3, maxOutputTokens: 1024 }
        })
      });
    } catch (e) { lastErr = 'network: ' + (e && e.message); continue; }
    const text = await res.text();
    if (res.ok) {
      let j; try { j = JSON.parse(text); } catch (e) { return { error: 'Gemini returned malformed JSON.' }; }
      const out = j && j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts && j.candidates[0].content.parts.map(p => p.text || '').join('');
      if (out) return { answer: out.trim() };
      return { error: 'Gemini returned no answer (possibly blocked).' };
    }
    lastErr = 'HTTP ' + res.status + ': ' + text.slice(0, 300);
    if (res.status === 404) continue; // try next model name
    if (res.status === 400 || res.status === 403 || res.status === 401) break; // key/request problem — stop
  }
  return { error: 'Gemini request failed. ' + lastErr };
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') { res.status(405).json({ error: 'Method not allowed' }); return; }
  const key = process.env.GEMINI_API_KEY;
  if (!key) { res.status(500).json({ error: 'AI is not configured (missing GEMINI_API_KEY).' }); return; }
  let sb;
  try { sb = admin(); } catch (e) { res.status(500).json({ error: 'Database not configured.' }); return; }
  const me = await requireAdmin(req, sb);
  if (!me) { res.status(403).json({ error: 'Admins only.' }); return; }

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  const question = (body && body.question || '').toString().slice(0, 1000).trim();
  if (!question) { res.status(400).json({ error: 'Ask a question.' }); return; }

  let leads = [], members = [];
  try {
    const [lr, mr] = await Promise.all([
      sb.from('leads').select('data'),
      sb.from('members').select('data')
    ]);
    leads = (lr.data || []).map(r => r.data).filter(Boolean);
    members = (mr.data || []).map(r => r.data).filter(Boolean);
  } catch (e) { res.status(500).json({ error: 'Could not read CRM data.' }); return; }

  const context = buildContext(leads, members);
  const prompt = [
    'You are DATO, the in-house AI analyst for Applore Technologies\' Sales CRM.',
    'Answer the admin\'s question using ONLY the data snapshot below. Do not invent numbers.',
    'Be concise and direct. Format money in ₹ with Cr/L (e.g. ₹1.26 Cr, ₹25 L). Use short bullet points when listing.',
    'If the data does not contain the answer, say so plainly.',
    '',
    context,
    '',
    'ADMIN QUESTION: ' + question
  ].join('\n');

  const out = await callGemini(key, prompt);
  if (out.error) { res.status(502).json({ error: out.error }); return; }
  res.status(200).json({ answer: out.answer });
};
