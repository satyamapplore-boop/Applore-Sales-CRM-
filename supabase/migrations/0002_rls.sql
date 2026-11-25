-- Applore Sales CRM — Row Level Security
-- Reads are the real security boundary: a rep's browser only ever receives its
-- own leads/activities/reports. Writes mirror exactly what each role can do in
-- the existing UI so no feature breaks.

alter table public.members            enable row level security;
alter table public.sources            enable row level security;
alter table public.leads              enable row level security;
alter table public.acts               enable row level security;
alter table public.fus                enable row level security;
alter table public.meetings           enable row level security;
alter table public.reports            enable row level security;
alter table public.notifs             enable row level security;
alter table public.push_subscriptions enable row level security;

-- ---------------- members: everyone signed-in can read the roster (names shown
-- across the app); only admins may change it.
drop policy if exists members_sel on public.members;
create policy members_sel on public.members for select to authenticated using (true);
drop policy if exists members_ins on public.members;
create policy members_ins on public.members for insert to authenticated with check (public.app_is_admin());
drop policy if exists members_upd on public.members;
create policy members_upd on public.members for update to authenticated using (public.app_is_admin()) with check (public.app_is_admin());
drop policy if exists members_del on public.members;
create policy members_del on public.members for delete to authenticated using (public.app_is_admin());

-- ---------------- sources: read by all; write by admins.
drop policy if exists sources_sel on public.sources;
create policy sources_sel on public.sources for select to authenticated using (true);
drop policy if exists sources_ins on public.sources;
create policy sources_ins on public.sources for insert to authenticated with check (public.app_is_admin());
drop policy if exists sources_del on public.sources;
create policy sources_del on public.sources for delete to authenticated using (public.app_is_admin());

-- ---------------- leads: admin all; rep own (owner or creator).
drop policy if exists leads_sel on public.leads;
create policy leads_sel on public.leads for select to authenticated
  using (public.app_is_admin() or owner = public.app_member_id() or created_by = public.app_member_id());
drop policy if exists leads_ins on public.leads;
create policy leads_ins on public.leads for insert to authenticated
  with check (public.app_is_admin() or owner = public.app_member_id() or created_by = public.app_member_id());
drop policy if exists leads_upd on public.leads;
create policy leads_upd on public.leads for update to authenticated
  using (public.app_is_admin() or owner = public.app_member_id() or created_by = public.app_member_id())
  with check (public.app_is_admin() or owner = public.app_member_id() or created_by = public.app_member_id());
drop policy if exists leads_del on public.leads;
create policy leads_del on public.leads for delete to authenticated using (public.app_is_admin());

-- ---------------- acts / fus / meetings: tied to a visible lead (rep) or admin.
drop policy if exists acts_all on public.acts;
create policy acts_all on public.acts for all to authenticated
  using (public.app_lead_visible(lead_id))
  with check (public.app_lead_visible(lead_id));

drop policy if exists fus_all on public.fus;
create policy fus_all on public.fus for all to authenticated
  using (public.app_is_admin() or owner = public.app_member_id() or public.app_lead_visible(lead_id))
  with check (public.app_is_admin() or owner = public.app_member_id() or public.app_lead_visible(lead_id));

drop policy if exists meetings_all on public.meetings;
create policy meetings_all on public.meetings for all to authenticated
  using (public.app_is_admin() or owner = public.app_member_id() or public.app_lead_visible(lead_id))
  with check (public.app_is_admin() or owner = public.app_member_id() or public.app_lead_visible(lead_id));

-- ---------------- reports: admin all; rep own.
drop policy if exists reports_sel on public.reports;
create policy reports_sel on public.reports for select to authenticated
  using (public.app_is_admin() or uid = public.app_member_id());
drop policy if exists reports_ins on public.reports;
create policy reports_ins on public.reports for insert to authenticated
  with check (public.app_is_admin() or uid = public.app_member_id());
drop policy if exists reports_upd on public.reports;
create policy reports_upd on public.reports for update to authenticated
  using (public.app_is_admin() or uid = public.app_member_id())
  with check (public.app_is_admin() or uid = public.app_member_id());

-- ---------------- notifs: recipients read/update their own; any signed-in user
-- may create a notif for another (the app notifies admins on submit, owners on
-- assignment, etc.).
drop policy if exists notifs_sel on public.notifs;
create policy notifs_sel on public.notifs for select to authenticated
  using (public.app_is_admin() or to_uid = public.app_member_id());
drop policy if exists notifs_ins on public.notifs;
create policy notifs_ins on public.notifs for insert to authenticated with check (true);
drop policy if exists notifs_upd on public.notifs;
create policy notifs_upd on public.notifs for update to authenticated
  using (public.app_is_admin() or to_uid = public.app_member_id())
  with check (public.app_is_admin() or to_uid = public.app_member_id());

-- ---------------- push_subscriptions: users manage only their own. The cron
-- sender reads them with the service role, which bypasses RLS.
drop policy if exists push_sel on public.push_subscriptions;
create policy push_sel on public.push_subscriptions for select to authenticated
  using (uid = public.app_member_id());
drop policy if exists push_ins on public.push_subscriptions;
create policy push_ins on public.push_subscriptions for insert to authenticated
  with check (uid = public.app_member_id());
drop policy if exists push_upd on public.push_subscriptions;
create policy push_upd on public.push_subscriptions for update to authenticated
  using (uid = public.app_member_id()) with check (uid = public.app_member_id());
drop policy if exists push_del on public.push_subscriptions;
create policy push_del on public.push_subscriptions for delete to authenticated
  using (uid = public.app_member_id());
