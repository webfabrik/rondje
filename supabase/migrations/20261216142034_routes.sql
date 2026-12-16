-- Routes: opgeslagen uit een activiteit, getekend/gegenereerd in de planner, of geïmporteerd uit GPX.
create table public.routes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  description text,
  sport text not null default 'ride' check (sport in ('run', 'ride', 'walk', 'hike', 'other')),
  source text not null check (source in ('activity', 'planner', 'generated', 'gpx')),
  activity_id uuid references public.activities (id) on delete set null,
  distance_m double precision,
  elevation_gain_m double precision,
  elevation_loss_m double precision,
  route extensions.geography(LineString, 4326) not null,
  elevation_m real[],              -- hoogte per routepunt (zelfde volgorde als de lijn), voor het profiel
  waypoints jsonb,                 -- klikpunten/instellingen van de planner, om later te bewerken
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index routes_user_idx on public.routes (user_id, created_at desc);
create index routes_route_idx on public.routes using gist (route);
create index routes_activity_idx on public.routes (activity_id);
create trigger routes_updated_at before update on public.routes
  for each row execute function public.set_updated_at();

alter table public.routes enable row level security;
create policy "eigen routes lezen" on public.routes for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "eigen routes maken" on public.routes for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "eigen routes wijzigen" on public.routes for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "eigen routes verwijderen" on public.routes for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Leesvriendelijke view: lijn als GeoJSON. Rechten volgen de tabel (security_invoker).
create view public.routes_geojson with (security_invoker = true) as
select r.id, r.user_id, r.name, r.description, r.sport, r.source, r.activity_id,
       r.distance_m, r.elevation_gain_m, r.elevation_loss_m, r.elevation_m, r.waypoints,
       r.created_at, r.updated_at,
       extensions.st_asgeojson(r.route::extensions.geometry, 6)::jsonb as geojson
from public.routes r;
grant select on public.routes_geojson to authenticated;

-- Route opslaan vanuit een eigen activiteit: volledige GPS-lijn (max ~3000 punten) met hoogtes.
create or replace function public.create_route_from_activity(p_activity uuid, p_name text default null)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_act public.activities%rowtype;
  v_id uuid;
  v_n int;
  v_step int;
begin
  select * into v_act from public.activities where id = p_activity;  -- RLS: alleen eigen activiteit
  if not found then raise exception 'activiteit niet gevonden'; end if;

  select count(*) into v_n
  from public.activity_streams s, unnest(s.lat, s.lng) as p(lat, lng)
  where s.activity_id = p_activity and p.lat is not null and p.lng is not null;
  if v_n < 2 then raise exception 'deze activiteit heeft geen GPS-route'; end if;
  v_step := greatest(1, ceil(v_n / 3000.0)::int);

  with pts as (
    select p.lat, p.lng, p.alt, row_number() over (order by p.ord) - 1 as i, count(*) over () as n
    from public.activity_streams s,
         unnest(s.lat, s.lng, coalesce(s.altitude_m, array[]::real[])) with ordinality as p(lat, lng, alt, ord)
    where s.activity_id = p_activity and p.lat is not null and p.lng is not null
  ),
  kept as (
    select * from pts where i % v_step = 0 or i = n - 1 order by i
  )
  insert into public.routes (user_id, name, sport, source, activity_id, distance_m,
                             elevation_gain_m, elevation_loss_m, route, elevation_m)
  select v_act.user_id,
         coalesce(nullif(trim(p_name), ''), v_act.name, 'Route'),
         case when v_act.sport in ('run', 'ride', 'walk', 'hike') then v_act.sport else 'other' end,
         'activity', v_act.id, v_act.distance_m, v_act.elevation_gain_m, v_act.elevation_loss_m,
         extensions.st_makeline(array_agg(extensions.st_makepoint(k.lng, k.lat) order by k.i))::extensions.geography,
         case when bool_and(k.alt is null) then null else array_agg(k.alt order by k.i) end
  from kept k
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.create_route_from_activity(uuid, text) from public, anon;
grant execute on function public.create_route_from_activity(uuid, text) to authenticated;
