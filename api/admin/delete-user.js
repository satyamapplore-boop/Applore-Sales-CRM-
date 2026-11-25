// Admin-only: remove the auth account when a member is removed.
const { admin, requireAdmin } = require('../_lib/util');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  const sb = admin();
  const caller = await requireAdmin(req, sb);
  if (!caller) return res.status(403).json({ error: 'forbidden' });
  let body = {};
  try { body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {}); } catch (_) {}
  const email = (body.email || '').toLowerCase().trim();
  if (!email) return res.status(400).json({ error: 'email required' });
  const { data: list } = await sb.auth.admin.listUsers({ page: 1, perPage: 200 });
  const found = list && list.users && list.users.find(u => (u.email || '').toLowerCase() === email);
  if (found) await sb.auth.admin.deleteUser(found.id);
  return res.status(200).json({ ok: true, removed: !!found });
};
