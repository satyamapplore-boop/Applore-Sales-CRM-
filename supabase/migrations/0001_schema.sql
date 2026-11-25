-- Applore Sales CRM — schema
-- Design: each entity keeps a `data` jsonb column holding the EXACT object shape
-- the existing front-end uses, plus a few extracted columns used for RLS and for
-- the cron reminder queries. This preserves the prototype's data model verbatim
-- so no rendering/logic code has to change.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- members
create table if not exists public.members (
  id       text primary key,              -- app id, e.g. 'u1'
  email    text unique not null,
  name     text,
  team     text,
  role     text not null default 'rep',   -- 'admin' | 'rep'
  active   boolean not null default true,
  auth_id  uuid unique references auth.users(id) on delete set null,
  data     jsonb not null
);

-- ---------------------------------------------------------------- sources
create table if not exists public.sources (
  name text primary key,
  ord  double precision not null default extract(epoch from now())
);

-- ---------------------------------------------------------------- leads
create table if not exists public.leads (
  id         text primary key,            -- e.g. 'LD-1001'
  owner      text,
  created_by text,
  seed       boolean not null default false,
  data       jsonb not null
);
create index if not exists leads_owner_idx on public.leads(owner);
create index if not exists leads_created_by_idx on public.leads(created_by);

-- ---------------------------------------------------------------- activities
create table if not exists public.acts (
  id      text primary key,
  lead_id text,
  data    jsonb not null
);
create index if not exists acts_lead_idx on public.acts(lead_id);

-- ---------------------------------------------------------------- follow-ups
create table if not exists public.fus (
  id      text primary key,
  lead_id text,
  owner   text,
  data    jsonb not null
);
create index if not exists fus_lead_idx on public.fus(lead_id);
create index if not exists fus_owner_idx on public.fus(owner);

-- ---------------------------------------------------------------- meetings
create table if not exists public.meetings (
  id      text primary key,
  lead_id text,
  owner   text,
  data    jsonb not null
);
create index if not exists meetings_lead_idx on public.meetings(lead_id);
create index if not exists meetings_owner_idx on public.meetings(owner);

-- ---------------------------------------------------------------- daily reports
create table if not exists public.reports (
  id     text primary key,
  uid    text,
  date   date,
  data   jsonb not null,
  unique (uid, date)
);
create index if not exists reports_uid_idx on public.reports(uid);
create index if not exists reports_date_idx on public.reports(date);

-- ---------------------------------------------------------------- notifications (in-app bell)
create table if not exists public.notifs (
  id     text primary key,
  to_uid text,
  read   boolean not null default false,
  data   jsonb not null
);
create index if not exists notifs_to_idx on public.notifs(to_uid);

-- ---------------------------------------------------------------- web-push subscriptions
create table if not exists public.push_subscriptions (
  endpoint   text primary key,
  uid        text not null,
  keys       jsonb not null,              -- { p256dh, auth }
  user_agent text,
  created_at timestamptz not null default now()
);
create index if not exists push_uid_idx on public.push_subscriptions(uid);

-- ================================================================ helper functions
create or replace function public.app_member_id()
returns text language sql stable security definer set search_path = public, pg_temp as $$
  select id from public.members where auth_id = auth.uid()
$$;

create or replace function public.app_is_admin()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select role = 'admin' from public.members where auth_id = auth.uid()), false)
$$;

create or replace function public.app_lead_visible(lid text)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select public.app_is_admin()
      or exists (
        select 1 from public.leads l
        where l.id = lid
          and (l.owner = public.app_member_id() or l.created_by = public.app_member_id())
      )
$$;

-- ================================================================ grants
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant execute on function public.app_member_id(), public.app_is_admin(), public.app_lead_visible(text) to authenticated;
-- anon gets nothing (login uses auth endpoints only).
