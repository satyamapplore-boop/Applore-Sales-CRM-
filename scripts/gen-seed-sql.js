const d = require('./seed.json');
const fs = require('fs');
const q = s => "'" + String(s).replace(/'/g, "''") + "'";
const j = o => "'" + JSON.stringify(o).replace(/'/g, "''") + "'::jsonb";
const nul = v => (v === null || v === undefined) ? 'null' : v;
const bool = v => v ? 'true' : 'false';
let out = [];
out.push('-- Auto-generated demo data seed (migrated verbatim from the prototype seed()).');
out.push('begin;');

// members
out.push('insert into public.members (id,email,name,team,role,active,data) values');
out.push(d.members.map(m =>
  `(${q(m.id)},${q(m.email)},${q(m.name)},${q(m.team)},${q(m.role)},${bool(m.active)},${j(m)})`
).join(',\n') + '\non conflict (id) do update set email=excluded.email,name=excluded.name,team=excluded.team,role=excluded.role,active=excluded.active,data=excluded.data;');

// sources
out.push('insert into public.sources (name,ord) values');
out.push(d.sources.map((s,i) => `(${q(s)},${i})`).join(',\n') + '\non conflict (name) do nothing;');

// leads
out.push('insert into public.leads (id,owner,created_by,seed,data) values');
out.push(d.leads.map(l =>
  `(${q(l.id)},${q(l.owner)},${q(l.createdBy)},${bool(l.seed)},${j(l)})`
).join(',\n') + '\non conflict (id) do update set owner=excluded.owner,created_by=excluded.created_by,seed=excluded.seed,data=excluded.data;');

// acts
out.push('insert into public.acts (id,lead_id,data) values');
out.push(d.acts.map(a => `(${q(a.id)},${q(a.leadId)},${j(a)})`).join(',\n') + '\non conflict (id) do nothing;');

// fus
out.push('insert into public.fus (id,lead_id,owner,data) values');
out.push(d.fus.map(f => `(${q(f.id)},${q(f.leadId)},${q(f.owner)},${j(f)})`).join(',\n') + '\non conflict (id) do update set data=excluded.data,owner=excluded.owner,lead_id=excluded.lead_id;');

// meetings
out.push('insert into public.meetings (id,lead_id,owner,data) values');
out.push(d.meetings.map(m => `(${q(m.id)},${q(m.leadId)},${q(m.owner)},${j(m)})`).join(',\n') + '\non conflict (id) do update set data=excluded.data;');

// reports
out.push('insert into public.reports (id,uid,date,data) values');
out.push(d.reports.map(r => `(${q(r.id)},${q(r.uid)},${q(r.date)},${j(r)})`).join(',\n') + '\non conflict (id) do update set data=excluded.data;');

// notifs
out.push('insert into public.notifs (id,to_uid,read,data) values');
out.push(d.notifs.map(n => `(${q(n.id)},${q(n.to)},${bool(n.read)},${j(n)})`).join(',\n') + '\non conflict (id) do nothing;');

out.push('commit;');
fs.writeFileSync('supabase/migrations/0003_seed_data.sql', out.join('\n') + '\n');
console.log('wrote 0003_seed_data.sql', (out.join('\n').length/1024).toFixed(1)+'KB');
