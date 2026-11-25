// Vercel Cron: Fri 12:30 UTC == 18:00 IST — weekly report ready notice to everyone active.
const { admin, initPush, istToday, checkCron, sendPush } = require('../_lib/util');

module.exports = async (req, res) => {
  if (!checkCron(req)) return res.status(401).json({ error: 'unauthorized' });
  const sb = admin();
  const webpush = initPush();
  const today = istToday();

  const { data: memRows, error } = await sb.from('members').select('id,role,active,data');
  if (error) return res.status(500).json({ error: error.message });
  const people = (memRows || []).filter(m => m.active);

  let pushed = 0;
  for (const m of people) {
    const isAdmin = m.role === 'admin';
    await sb.from('notifs').upsert({
      id: 'wk-' + m.id + '-' + today, to_uid: m.id, read: false,
      data: {
        id: 'wk-' + m.id + '-' + today, to: m.id, type: 'weekly',
        title: isAdmin ? 'Weekly team report is ready' : 'Your weekly report is ready',
        body: 'The weekly summary is calculated from this week’s daily reports.',
        ts: Date.now(), read: false, link: { view: 'reports', tab: 'weekly' }
      }
    }, { onConflict: 'id' });
    const { data: subs } = await sb.from('push_subscriptions').select('endpoint,keys').eq('uid', m.id);
    for (const s of (subs || [])) {
      const ok = await sendPush(sb, webpush, s, {
        title: isAdmin ? 'Weekly team report ready' : 'Your weekly report is ready',
        body: 'This week’s summary is ready in Applore CRM.', url: '/?view=report', tag: 'weekly-' + today
      });
      if (ok) pushed++;
    }
  }
  return res.status(200).json({ ok: true, date: today, people: people.length, pushed });
};
