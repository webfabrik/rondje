-- Filterknoppen kunnen nu ook verbergen: tik één keer = alleen deze, nog een keer = juist zonder deze.
-- activities_filtered krijgt not_sport, not_min_m/not_max_m (afstandsvak verbergen; zonder afstand blijft staan),
-- not_favorite, not_event ('race'|'event'|'any'), not_repeat, not_route en not_record. Verder gelijk aan
-- inzichten_cijfers_plekken (snelheid en plek).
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
    -- ---------- Verbergen ----------
    and (f ->> 'not_sport' is null or a.sport is distinct from f ->> 'not_sport')
    and (f ->> 'not_min_m' is null or a.distance_m is null
         or not (a.distance_m >= (f ->> 'not_min_m')::float8
                 and (f ->> 'not_max_m' is null or a.distance_m < (f ->> 'not_max_m')::float8)))
    and (coalesce((f ->> 'not_favorite')::boolean, false) is false or not coalesce(a.favorite, false))
    and (f ->> 'not_event' is null
         or (case f ->> 'not_event' when 'any' then a.event_type is null else a.event_type is distinct from f ->> 'not_event' end))
    and (coalesce((f ->> 'not_repeat')::boolean, false) is false or a.route_group is null)
    and (coalesce((f ->> 'not_route')::boolean, false) is false
         or (a.route_id is null
             and a.id not in (select r.activity_id from public.routes r where r.activity_id is not null)))
    and (coalesce((f ->> 'not_record')::boolean, false) is false
         or a.id not in (select h.activity_id from public.activity_highlights h
                         where h.kind in ('pr', 'longest', 'most_elevation') and h.activity_id is not null))
$$;
