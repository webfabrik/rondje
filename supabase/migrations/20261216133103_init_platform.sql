-- Platform basis: eigen activiteitenformaat + connector-opzet
create extension if not exists postgis with schema extensions;

-- Bronnen (connectors). Nieuwe bron = nieuwe rij hier + connectorcode.
create table public.providers (
  id text primary key,                -- 'garmin', later 'wahoo', 'polar', ...
  name text not null,
  auth_type text not null check (auth_type in ('personal_token', 'oauth2', 'upload'))
);
insert into public.providers (id, name, auth_type) values
  ('garmin', 'Garmin Connect', 'personal_token'),
  ('upload', 'Handmatige upload', 'upload');

-- Koppeling van een gebruiker met een bron. Geheimen staan in Supabase Vault,
-- hier alleen de verwijzing; gebruikers kunnen die kolom niet lezen.
create table public.connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  provider_id text not null references public.providers (id),
  status text not null default 'active' check (status in ('active', 'error', 'disabled')),
  secret_id uuid,                     -- vault.secrets.id (persoonlijke sleutel / refresh token)
  secret_expires_at timestamptz,      -- Garmin personal key verloopt na 30-365 dagen
  last_synced_at timestamptz,
  sync_cursor jsonb not null default '{}'::jsonb,  -- bron-specifieke voortgang
  last_error text,
  created_at timestamptz not null default now(),
  unique (user_id, provider_id)
);

-- Eigen activiteitenformaat (bron-onafhankelijk)
create table public.activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  connection_id uuid references public.connections (id) on delete set null,
  provider_id text not null references public.providers (id),
  source_id text not null,            -- id van de activiteit bij de bron
  sport text not null,                -- genormaliseerd: run, ride, walk, hike, swim, other
  sub_sport text,                     -- bv. trail, road, gravel, indoor
  name text,
  start_time timestamptz not null,
  timezone text,
  elapsed_time_s integer,
  moving_time_s integer,
  distance_m double precision,
  elevation_gain_m double precision,
  elevation_loss_m double precision,
  avg_speed_mps double precision,
  max_speed_mps double precision,
  avg_heart_rate smallint,
  max_heart_rate smallint,
  avg_cadence smallint,
  avg_power_w smallint,
  normalized_power_w smallint,
  calories integer,
  route extensions.geography(LineString, 4326),   -- vereenvoudigde route voor kaart/zoeken
  start_point extensions.geography(Point, 4326),
  raw_file_path text,                 -- pad in storage-bucket 'activity-files' (origineel .FIT/.GPX)
  raw_format text check (raw_format in ('fit', 'gpx', 'tcx', 'json')),
  extra jsonb not null default '{}'::jsonb,   -- bron-specifieke velden die (nog) niet in het formaat passen
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, provider_id, source_id)
);
create index activities_user_start_idx on public.activities (user_id, start_time desc);
create index activities_route_idx on public.activities using gist (route);
create index activities_connection_idx on public.activities (connection_id);

-- Tijdreeksen per activiteit (voor grafieken). Arrays van gelijke lengte.
create table public.activity_streams (
  activity_id uuid primary key references public.activities (id) on delete cascade,
  time_s integer[],          -- seconden sinds start
  lat double precision[],
  lng double precision[],
  altitude_m real[],
  distance_m real[],
  speed_mps real[],
  heart_rate smallint[],
  cadence smallint[],
  power_w smallint[],
  temperature_c real[]
);

-- Logboek van synchronisaties
create table public.sync_runs (
  id bigint generated always as identity primary key,
  connection_id uuid not null references public.connections (id) on delete cascade,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running' check (status in ('running', 'ok', 'error')),
  activities_added integer not null default 0,
  error text
);
create index sync_runs_connection_idx on public.sync_runs (connection_id, started_at desc);

-- updated_at bijhouden
create or replace function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end; $$;
create trigger activities_updated_at before update on public.activities
  for each row execute function public.set_updated_at();

-- Row Level Security: gebruikers zien alleen hun eigen data.
-- Schrijven van activiteiten gebeurt door de connector (service role).
alter table public.providers enable row level security;
alter table public.connections enable row level security;
alter table public.activities enable row level security;
alter table public.activity_streams enable row level security;
alter table public.sync_runs enable row level security;

create policy "providers leesbaar" on public.providers for select to authenticated using (true);

create policy "eigen koppelingen lezen" on public.connections for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "eigen koppelingen verwijderen" on public.connections for delete to authenticated
  using ((select auth.uid()) = user_id);
-- secret_id en sync_cursor niet zichtbaar voor gebruikers (kolomrechten)
revoke select on public.connections from authenticated, anon;
grant select (id, user_id, provider_id, status, secret_expires_at, last_synced_at, last_error, created_at)
  on public.connections to authenticated;

create policy "eigen activiteiten lezen" on public.activities for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "eigen activiteiten bijwerken" on public.activities for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "eigen activiteiten verwijderen" on public.activities for delete to authenticated
  using ((select auth.uid()) = user_id);

create policy "eigen streams lezen" on public.activity_streams for select to authenticated
  using (exists (select 1 from public.activities a where a.id = activity_id and a.user_id = (select auth.uid())));

create policy "eigen syncs lezen" on public.sync_runs for select to authenticated
  using (exists (select 1 from public.connections c where c.id = connection_id and c.user_id = (select auth.uid())));

-- Opslag voor originele bestanden: activity-files/<user_id>/<activity>.fit
insert into storage.buckets (id, name, public) values ('activity-files', 'activity-files', false);
create policy "eigen bestanden lezen" on storage.objects for select to authenticated
  using (bucket_id = 'activity-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
