// Vercel Cron: Mon–Fri 12:30 UTC == 18:00 IST.
// Reminds every active rep who has NOT submitted today's daily report.
const { admin, initPush, istToday, checkCron, sendPush } = require('../_lib/util');

module.exports = async (req, res) => {
  if (!checkCron(req)) return res.status(401).json({ error: 'unauthorized' });
  const sb = admin();
  const webpush = initPush();
  const today = istToday();

  const { data: memRows, error: mErr } = await sb.from('members').select('id,role,active,data');
  if (mErr) return res.status(500).json({ error: mErr.message });
  const targets = (memRows || []).filter(m => m.active && m.role === 'rep');

  const { data: repRows } = await sb.from('reports').select('uid').eq('date', today);
  const submitted = new Set((repRows || []).map(r => r.uid));
  const pending = targets.filter(m => !submitted.has(m.id));

  let pushed = 0, people = 0;
  for (const m of pending) {
    people++;
    // in-app bell notification (one per person per day)
    await sb.from('notifs').upsert({
      id: 'rem-' + m.id + '-' + today,
      to_uid: m.id,
      read: false,
      data: {
        id: 'rem-' + m.id + '-' + today, to: m.id, type: 'reminder',
        title: 'Daily activity report reminder',
        body: 'Please submit your daily sales activity report before the end of the day.',
        ts: Date.now(), read: false, link: { view: 'reports' }
      }
    }, { onConflict: 'id' });

    const { data: subs } = await sb.from('push_subscriptions').select('endpoint,keys').eq('uid', m.id);
    for (const s of (subs || [])) {
      const ok = await sendPush(sb, webpush, s, {
        title: 'Submit your daily report',
        body: 'Hi ' + ((m.data && m.data.name) ? m.data.name.split(' ')[0] : 'there') + ', your Applore daily report for today is still pending. Tap to submit.',
        url: '/?view=report', tag: 'daily-report-' + today, requireInteraction: true
      });
      if (ok) pushed++;
    }
  }
  return res.status(200).json({ ok: true, date: today, targets: targets.length, pending: pending.length, notified: people, pushed });
};
