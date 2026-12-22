-- RAILWAY LIVE BD — Supabase / PostgreSQL schema (spec Part 17)
-- Run in Supabase SQL Editor. Enable RLS on every table; public read for
-- railway reference data, owner-only for private data, admin-only writes.
create extension if not exists pgcrypto;

create table public.stations (
  id uuid primary key default gen_random_uuid(),
  name_en text not null unique, name_bn text not null, code text unique,
  latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.station_aliases (
  id uuid primary key default gen_random_uuid(),
  station_id uuid not null references public.stations(id) on delete cascade,
  alias text not null, language text not null default 'bn', unique (station_id, alias));
create table public.trains (
  id uuid primary key default gen_random_uuid(),
  number int not null unique, name_en text not null, name_bn text not null,
  category text not null default 'Intercity', is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.routes (
  id uuid primary key default gen_random_uuid(),
  name text not null, origin_station_id uuid references public.stations(id),
  destination_station_id uuid references public.stations(id),
  created_at timestamptz not null default now());
create table public.route_stops (
  id uuid primary key default gen_random_uuid(),
  route_id uuid not null references public.routes(id) on delete cascade,
  station_id uuid not null references public.stations(id),
  stop_order int not null, distance_km numeric,
  unique (route_id, stop_order), unique (route_id, station_id));
create table public.train_services (
  id uuid primary key default gen_random_uuid(),
  train_id uuid not null references public.trains(id) on delete cascade,
  route_id uuid references public.routes(id),
  direction text check (direction in ('up','down')),
  operating_days int[] not null default '{0,1,2,3,4,5,6}', -- 0=Sun..6=Sat
  unique (train_id, route_id));
create table public.schedules (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.train_services(id) on delete cascade,
  station_id uuid not null references public.stations(id),
  scheduled_arrival time, scheduled_departure time,
  stop_order int not null, is_published boolean not null default true,
  unique (service_id, station_id));
create table public.tracking_sources (
  id uuid primary key default gen_random_uuid(),
  name text not null, kind text not null check (kind in ('official','third_party','user_reported')),
  is_authorized boolean not null default false, created_at timestamptz not null default now());
create table public.live_positions (
  id uuid primary key default gen_random_uuid(),
  train_id uuid not null references public.trains(id) on delete cascade,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  accuracy_m numeric, source_id uuid references public.tracking_sources(id),
  verification_status text not null check (verification_status in ('LIVE','RECENT','USER_REPORTED','SCHEDULED','UNAVAILABLE')),
  recorded_at timestamptz not null, created_at timestamptz not null default now());
create index live_positions_train_time on public.live_positions (train_id, recorded_at desc);
create table public.tracking_reports (
  id uuid primary key default gen_random_uuid(),
  train_id uuid references public.trains(id),
  reporter_id uuid references auth.users(id) on delete set null, -- never exposed publicly
  latitude double precision not null, longitude double precision not null,
  accuracy_m numeric, status text not null default 'pending'
    check (status in ('pending','accepted','rejected')),
  recorded_at timestamptz not null, created_at timestamptz not null default now());
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text, language text not null default 'bn', theme text not null default 'dark',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.favourites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  train_id uuid references public.trains(id) on delete cascade,
  route_id uuid references public.routes(id) on delete cascade,
  created_at timestamptz not null default now(), unique (user_id, train_id), unique (user_id, route_id));
create table public.saved_journeys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  origin_station_id uuid references public.stations(id),
  destination_station_id uuid references public.stations(id),
  journey_date date, share_token text unique default encode(gen_random_bytes(12),'hex'),
  created_at timestamptz not null default now());
create table public.notification_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  departure boolean not null default true, delay boolean not null default true,
  destination boolean not null default true, notices boolean not null default false,
  push_subscription jsonb, updated_at timestamptz not null default now());
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null, title text not null, body text, dedupe_key text,
  sent_at timestamptz, created_at timestamptz not null default now(),
  unique (user_id, dedupe_key));
create table public.railway_notices (
  id uuid primary key default gen_random_uuid(),
  title_bn text not null, title_en text, body_bn text, body_en text,
  is_published boolean not null default false,
  published_at timestamptz, created_at timestamptz not null default now());
create table public.admin_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin','editor')), created_at timestamptz not null default now());
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  action text not null, entity text, entity_id text, details jsonb,
  created_at timestamptz not null default now());

-- Row Level Security
alter table public.stations enable row level security;
alter table public.station_aliases enable row level security;
alter table public.trains enable row level security;
alter table public.routes enable row level security;
alter table public.route_stops enable row level security;
alter table public.train_services enable row level security;
alter table public.schedules enable row level security;
alter table public.tracking_sources enable row level security;
alter table public.live_positions enable row level security;
alter table public.tracking_reports enable row level security;
alter table public.profiles enable row level security;
alter table public.favourites enable row level security;
alter table public.saved_journeys enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.notifications enable row level security;
alter table public.railway_notices enable row level security;
alter table public.admin_roles enable row level security;
alter table public.audit_logs enable row level security;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.admin_roles where user_id = auth.uid()) $$;

-- Public read: reference data + published notices + verified positions
do $$ declare tbl text; begin
  foreach tbl in array array['stations','station_aliases','trains','routes','route_stops',
    'train_services','schedules','tracking_sources','live_positions'] loop
    execute format('create policy "public read" on public.%I for select using (true)', tbl);
    execute format('create policy "admin write" on public.%I for all using (public.is_admin()) with check (public.is_admin())', tbl);
  end loop;
end $$;
create policy "published notices read" on public.railway_notices for select using (is_published or public.is_admin());
create policy "admin notices" on public.railway_notices for all using (public.is_admin()) with check (public.is_admin());
-- Owner-only private data
create policy "own profile" on public.profiles for all using (auth.uid() = id) with check (auth.uid() = id);
create policy "own favourites" on public.favourites for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own journeys" on public.saved_journeys for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own prefs" on public.notification_preferences for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own notifications" on public.notifications for select using (auth.uid() = user_id);
-- GPS reports: authenticated insert only, reporter identity never publicly readable
create policy "insert own report" on public.tracking_reports for insert
  with check (auth.uid() is not null and reporter_id = auth.uid()
    and recorded_at > now() - interval '10 minutes');
create policy "admin review reports" on public.tracking_reports for select using (public.is_admin());
create policy "admin update reports" on public.tracking_reports for update using (public.is_admin());
create policy "admin roles admin only" on public.admin_roles for all using (public.is_admin()) with check (public.is_admin());
create policy "audit admin read" on public.audit_logs for select using (public.is_admin());
