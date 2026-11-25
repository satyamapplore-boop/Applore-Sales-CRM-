// Admin-only: create a Supabase auth account for a newly added member and link it.
const { admin, requireAdmin } = require('../_lib/util');
const TEMP_PASSWORD = process.env.NEW_USER_TEMP_PASSWORD || 'Applore@2020';

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  const sb = admin();
  const caller = await requireAdmin(req, sb);
  if (!caller) return res.status(403).json({ error: 'forbidden' });
  let body = {};
  try { body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {}); } catch (_) {}
  const email = (body.email || '').toLowerCase().trim();
  const memberId = body.memberId;
  if (!email || !memberId) return res.status(400).json({ error: 'email and memberId required' });

  let authId = null;
  const { data: created, error } = await sb.auth.admin.createUser({
    email, password: TEMP_PASSWORD, email_confirm: true
  });
  if (created && created.user) authId = created.user.id;
  else if (error) {
    // already exists — find it
    const { data: list } = await sb.auth.admin.listUsers({ page: 1, perPage: 200 });
    const found = list && list.users && list.users.find(u => (u.email || '').toLowerCase() === email);
    if (found) authId = found.id;
    else return res.status(500).json({ error: error.message });
  }
  if (authId) await sb.from('members').update({ auth_id: authId }).eq('id', memberId);
  return res.status(200).json({ ok: true, linked: !!authId });
};
