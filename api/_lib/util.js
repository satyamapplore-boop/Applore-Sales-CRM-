const { createClient } = require('@supabase/supabase-js');
const webpush = require('web-push');

// Non-secret config has safe fallbacks (these values are already public in the
// front-end config.js). SECRETS (service-role key, VAPID private key) must be
// provided as Vercel environment variables — there is no fallback for them.
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://iqtwgqifqgipgzofpxmc.supabase.co';
const VAPID_PUBLIC = process.env.VAPID_PUBLIC_KEY || 'BA-dFmJC8IeZ_zU_-_4WmgGioFoys3HKtl2ur85UfCJ4xTNC4kmywZuJjR7kalr3yuqMr__Bx5L74FQwpUKkpkY';

function admin() {
  return createClient(SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
}
function initPush() {
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || 'mailto:crm@applore.in',
    VAPID_PUBLIC,
    process.env.VAPID_PRIVATE_KEY
  );
  return webpush;
}
// Current calendar date in IST (UTC+5:30), as 'YYYY-MM-DD'.
function istToday(ms) {
  return new Date((ms || Date.now()) + 330 * 60000).toISOString().slice(0, 10);
}
function checkCron(req) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return true; // if unset, Vercel still protects cron; allow.
  return req.headers['authorization'] === 'Bearer ' + secret;
}
// Verify the bearer token belongs to an admin member. Returns member row or null.
async function requireAdmin(req, sb) {
  const h = req.headers['authorization'] || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!token) return null;
  const { data: u, error } = await sb.auth.getUser(token);
  if (error || !u || !u.user) return null;
  const { data: rows } = await sb.from('members').select('data').eq('email', (u.user.email || '').toLowerCase()).limit(1);
  const m = rows && rows[0] && rows[0].data;
  return m && m.role === 'admin' ? m : null;
}
async function sendPush(sb, webpush, sub, payload) {
  try {
    await webpush.sendNotification(
      { endpoint: sub.endpoint, keys: sub.keys },
      JSON.stringify(payload)
    );
    return true;
  } catch (e) {
    if (e && (e.statusCode === 404 || e.statusCode === 410)) {
      await sb.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
    }
    return false;
  }
}
module.exports = { admin, initPush, istToday, checkCron, requireAdmin, sendPush };
