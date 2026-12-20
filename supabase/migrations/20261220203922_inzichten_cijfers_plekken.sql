-- Inzichten: cijfers en plekken.
-- 1. Lijstfilters op gemiddelde snelheid en op startplek (voor links vanuit Inzichten).
-- 2. activity_map_lines(): alle routes vereenvoudigd (~40 m) voor de kaart met plekken.

create or replace function public.activity_speed(a public.activities)
returns float8
language sql
immutable
set search_path = ''
as $$
  -- Zelfde volgorde als de site: afstand / bewegingstijd, anders de gemiddelde snelheid van de bron.
  select coalesce(a.distance_m / nullif(a.moving_time_s, 0), a.avg_speed_mps)
$$;
revoke all on function public.activity_speed(public.activities) from public, anon;
grant execute on function public.activity_speed(public.activities) to authenticated;

create or replace function public.activities_filtered(f jsonb)
returns setof public.activities
language sql
stable
security invoker
set search_path = ''
as $$
  select a.*
  from public.activities a
  where (f ->> 'sport' is null or a.sport = f ->> 'sport')
    and (f ->> 'min_m' is null or a.distance_m >= (f ->> 'min_m')::float8)
    and (f ->> 'max_m' is null or a.distance_m < (f ->> 'max_m')::float8)
    and (f ->> 'min_mps' is null or public.activity_speed(a) >= (f ->> 'min_mps')::float8)
    and (f ->> 'max_mps' is null or public.activity_speed(a) < (f ->> 'max_mps')::float8)
    and (f ->> 'near_lng' is null or f ->> 'near_lat' is null
         or extensions.st_dwithin(
              a.start_point,
              extensions.st_setsrid(extensions.st_makepoint((f ->> 'near_lng')::float8, (f ->> 'near_lat')::float8), 4326)::extensions.geography,
              least(greatest(coalesce((f ->> 'near_m')::float8, 2000), 100), 50000)))
    and (f ->> 'q' is null or a.name ilike '%' || replace(replace(replace(f ->> 'q', '\', '\\'), '%', '\%'), '_', '\_') || '%')
    and (coalesce((f ->> 'favorite')::boolean, false) is false or a.favorite)
    and (f ->> 'event' is null or (case f ->> 'event' when 'any' then a.event_type is not null else a.event_type = f ->> 'event' end))
    and (coalesce((f ->> 'repeat')::boolean, false) is false or a.route_group is not null)
    and (f ->> 'group' is null or a.route_group = (f ->> 'group')::uuid)
    and (coalesce((f ->> 'route')::boolean, false) is false
         or a.route_id is not null
         or a.id in (select r.activity_id from public.routes r where r.activity_id is not null))
    and (coalesce((f ->> 'record')::boolean, false) is false
         or a.id in (select h.activity_id from public.activity_highlights h where h.kind in ('pr', 'longest', 'most_elevation')))
$$;

-- Alle activiteiten met GPS: startpunt en een vereenvoudigde lijn (coördinaten op 5 decimalen).
create or replace function public.activity_map_lines()
returns table (id uuid, name text, sport text, start_time timestamptz, distance_m float8, start_lng float8, start_lat float8, coords jsonb)
language sql
stable
security invoker
set search_path = ''
as $$
  select a.id, a.name, a.sport, a.start_time, a.distance_m,
    extensions.st_x(a.start_point::extensions.geometry), extensions.st_y(a.start_point::extensions.geometry),
    case when a.route is null then null
      else (extensions.st_asgeojson(extensions.st_simplify(a.route::extensions.geometry, 0.0004), 5)::jsonb -> 'coordinates') end
  from public.activities a
  where a.start_point is not null
  order by a.start_time
$$;
revoke all on function public.activity_map_lines() from public, anon;
grant execute on function public.activity_map_lines() to authenticated;
