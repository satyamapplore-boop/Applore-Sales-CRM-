// Posts a rep's daily update to a Slack channel the moment they submit it.
// The browser (the signed-in rep) calls this right after saving their report.
// The Slack Incoming Webhook URL lives ONLY in the SLACK_WEBHOOK_URL env var.
const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://iqtwgqifqgipgzofpxmc.supabase.co';
const SUPABASE_ANON = process.env.SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlxdHdncWlmcWdpcGd6b2ZweG1jIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU2MDc5NDQsImV4cCI6MjExMTE4Mzk0NH0.X1oDDbonCaOb4dXAyJEEZ0wnupzJME0Y1NrTkeWCang';

// Verify the caller is a real signed-in member (any role). The JWT is attached so
// the members SELECT runs as the authenticated role (the RLS policy requires it).
async function requireMember(req) {
  const h = req.headers['authorization'] || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!token) return null;
  try {
    const sb = createClient(SUPABASE_URL, SUPABASE_ANON, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: 'Bearer ' + token } }
    });
    const { data: u, error } = await sb.auth.getUser(token);
    if (error || !u || !u.user) return null;
    const { data: rows } = await sb.from('members').select('data').eq('email', (u.user.email || '').toLowerCase()).limit(1);
    return (rows && rows[0] && rows[0].data) || null;
  } catch (e) { return null; }
}

function s(v) { return String(v == null ? '' : v).trim(); }

function buildText(name, date, fields) {
  const lines = ['*:clipboard: ' + s(name) + ' — Daily update · ' + s(date) + '*'];
  const nums = (fields || []).filter(f => f && f.type === 'number' && s(f.value) !== '');
  if (nums.length) lines.push(nums.map(f => '*' + s(f.label) + ':* ' + s(f.value)).join('  ·  '));
  (fields || []).filter(f => f && f.type !== 'number' && s(f.value)).forEach(f => {
    lines.push('*' + s(f.label) + ':* ' + s(f.value).slice(0, 1500));
  });
  return lines.join('\n');
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') { res.status(405).json({ error: 'Method not allowed' }); return; }

  const me = await requireMember(req);
  if (!me) { res.status(403).json({ error: 'Sign in required.' }); return; }

  const hook = process.env.SLACK_WEBHOOK_URL;
  // If no webhook is configured yet, do not break the report submission.
  if (!hook) { res.status(200).json({ ok: false, skipped: 'SLACK_WEBHOOK_URL not set' }); return; }

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  body = body || {};
  const name = s(body.name) || s(me.name) || 'A team member';
  const date = s(body.date);
  const fields = Array.isArray(body.fields) ? body.fields.slice(0, 40) : [];

  const text = buildText(name, date, fields);
  try {
    const r = await fetch(hook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: text, mrkdwn: true })
    });
    if (!r.ok) { const t = await r.text(); res.status(502).json({ ok: false, error: 'Slack error ' + r.status + ': ' + t.slice(0, 200) }); return; }
    res.status(200).json({ ok: true });
  } catch (e) {
    res.status(502).json({ ok: false, error: 'Could not reach Slack.' });
  }
};
