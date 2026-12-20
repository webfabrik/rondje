-- Door je activiteiten bladeren: labels (favoriet, wedstrijd/evenement), "zelfde rondje"-groepen,
-- koppeling met opgeslagen routes, en twee functies voor de gefilterde lijst en de tijdlijn (ADR 0019).

alter table public.activities
  add column favorite boolean not null default false,
  add column event_type text check (event_type in ('race', 'event')),
  add column route_group uuid,
  add column route_id uuid references public.routes (id) on delete set null;

comment on column public.activities.favorite is 'Door de gebruiker (of in Garmin) als favoriet gemarkeerd';
comment on column public.activities.event_type is 'race = wedstrijd, event = evenement (toertocht e.d.), null = gewone activiteit';
comment on column public.activities.route_group is 'Activiteiten met (bijna) dezelfde lijn delen deze waarde: het id van de eerste in de groep';
comment on column public.activities.route_id is 'Opgeslagen route waarvan deze activiteit (bijna) de lijn volgt';

create index activities_route_group_idx on public.activities (route_group) where route_group is not null;
create index activities_route_id_idx on public.activities (route_id) where route_id is not null;
create index activities_user_flags_idx on public.activities (user_id, start_time desc) where favorite or event_type is not null;

-- ---------- Zelfde lijn? ----------
-- Twee lijnen zijn "hetzelfde rondje" als ze over minstens 85% van hun lengte binnen 80 m van elkaar liggen,
-- in beide richtingen gemeten. Robuuster dan Hausdorff: één klein ommetje breekt de match niet.
create or replace function public.same_course(a extensions.geography, b extensions.geography)
returns boolean
language sql
immutable
set search_path = ''
as $$
  with g as (
    select extensions.st_simplify(extensions.st_transform(a::extensions.geometry, 3857), 15) as ga,
           extensions.st_simplify(extensions.st_transform(b::extensions.geometry, 3857), 15) as gb,
           -- Web-Mercator rekt afstanden op met 1/cos(breedtegraad)
           80 / cos(radians(extensions.st_y(extensions.st_startpoint(a::extensions.geometry)))) as tol
  )
  select extensions.st_length(ga) > 0 and extensions.st_length(gb) > 0
     and extensions.st_length(extensions.st_intersection(ga, extensions.st_buffer(gb, tol))) / extensions.st_length(ga) >= 0.85
     and extensions.st_length(extensions.st_intersection(gb, extensions.st_buffer(ga, tol))) / extensions.st_length(gb) >= 0.85
  from g
$$;
revoke all on function public.same_course(extensions.geography, extensions.geography) from public, anon;

-- Zoek voor één activiteit de groep (vaker gereden) en een passende opgeslagen route.
create or replace function public.match_activity_course(p_activity uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.activities%rowtype;
  v_match public.activities%rowtype;
  v_group uuid;
  v_route uuid;
begin
  select * into v from public.activities where id = p_activity;
  if not found or v.route is null or coalesce(v.distance_m, 0) < 500 then
    update public.activities set route_group = null where id = p_activity and route_group is not null;
    return;
  end if;

  -- Eerdere (of latere) activiteit met dezelfde lijn: voorfilter op sport, afstand en startpunt.
  select a.* into v_match
  from public.activities a
  where a.user_id = v.user_id and a.sport = v.sport and a.id <> v.id and a.route is not null
    and abs(a.distance_m - v.distance_m) <= greatest(0.1 * v.distance_m, 300)
    and extensions.st_dwithin(a.start_point, v.start_point, 500)
    and public.same_course(a.route, v.route)
  order by (a.route_group is null), a.start_time
  limit 1;

  if found then
    v_group := coalesce(v_match.route_group, v_match.id);
    update public.activities set route_group = v_group where id = v_match.id and route_group is null;
  end if;

  select r.id into v_route
  from public.routes r
  where r.user_id = v.user_id
    and abs(r.distance_m - v.distance_m) <= greatest(0.1 * v.distance_m, 300)
    and extensions.st_dwithin(extensions.st_startpoint(r.route::extensions.geometry)::extensions.geography, v.start_point, 500)
    and public.same_course(r.route, v.route)
  order by r.created_at
  limit 1;

  update public.activities
  set route_group = v_group, route_id = coalesce(v_route, route_id)
  where id = p_activity and (route_group is distinct from v_group or route_id is distinct from coalesce(v_route, route_id));
end;
$$;
revoke all on function public.match_activity_course(uuid) from public, anon, authenticated;

-- Bij elke nieuwe of gewijzigde lijn opnieuw matchen (de sync doet een upsert).
create or replace function public.activities_match_course()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.match_activity_course(new.id);
  return null;
end;
$$;
revoke all on function public.activities_match_course() from public, anon, authenticated;
create trigger activities_match_course
  after insert or update of route on public.activities
  for each row execute function public.activities_match_course();

-- Nieuwe of gewijzigde route: koppel eerdere activiteiten die dezelfde lijn volgen.
create or replace function public.routes_match_activities()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.activities a
  set route_id = new.id
  where a.user_id = new.user_id and a.route_id is null and a.route is not null
    and abs(a.distance_m - new.distance_m) <= greatest(0.1 * new.distance_m, 300)
    and extensions.st_dwithin(a.start_point, extensions.st_startpoint(new.route::extensions.geometry)::extensions.geography, 500)
    and public.same_course(a.route, new.route);
  return null;
end;
$$;
revoke all on function public.routes_match_activities() from public, anon, authenticated;
create trigger routes_match_activities
  after insert or update of route on public.routes
  for each row execute function public.routes_match_activities();

-- ---------- Labels uit Garmin ----------
-- De sync zet Garmins eventType en favoriet in extra; de kolommen zijn van de gebruiker.
-- Alleen "opwaarderen": een label dat de gebruiker zelf heeft weggehaald, komt niet terug zolang Garmin niets wijzigt.
create or replace function public.activities_garmin_labels()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.extra is not distinct from old.extra then return new; end if;
  if new.event_type is null then
    new.event_type := case new.extra ->> 'garminEventType' when 'race' then 'race' when 'specialEvent' then 'event' end;
  end if;
  if (new.extra ->> 'garminFavorite')::boolean is true and (tg_op = 'INSERT' or (old.extra ->> 'garminFavorite')::boolean is not true) then
    new.favorite := true;
  end if;
  return new;
end;
$$;
create trigger activities_garmin_labels
  before insert or update of extra on public.activities
  for each row execute function public.activities_garmin_labels();

-- ---------- Lijst en tijdlijn ----------
-- Filters als jsonb, zodat web en latere app dezelfde functie gebruiken:
-- sport, min_m, max_m (afstand), q (naam), favorite, event ('race'|'event'|'any'), record, route, repeat, group (route_group).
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

-- Eén pagina van de lijst. Zonder p_after: ouder dan p_before (nieuwste eerst).
-- Met p_after: nieuwer dan p_after (oudste eerst), om na een sprong naar een datum terug omhoog te laden.
create or replace function public.search_activities(f jsonb default '{}', p_before timestamptz default null,
  p_after timestamptz default null, p_limit integer default 30)
returns table (
  id uuid, name text, sport text, sub_sport text, start_time timestamptz, distance_m float8, moving_time_s integer,
  elapsed_time_s integer, elevation_gain_m float8, avg_heart_rate smallint, provider_id text, route_preview jsonb,
  favorite boolean, event_type text, route_group uuid, route_id uuid, repeat_count integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  select a.id, a.name, a.sport, a.sub_sport, a.start_time, a.distance_m, a.moving_time_s, a.elapsed_time_s,
    a.elevation_gain_m, a.avg_heart_rate, a.provider_id, a.route_preview, a.favorite, a.event_type, a.route_group,
    a.route_id,
    case when a.route_group is null then 0
      else (select count(*)::integer from public.activities g where g.route_group = a.route_group) end
  from public.activities_filtered(f) a
  where (p_after is not null and a.start_time > p_after)
     or (p_after is null and (p_before is null or a.start_time < p_before))
  order by case when p_after is null then a.start_time end desc,
           case when p_after is not null then a.start_time end asc
  limit least(greatest(p_limit, 1), 100)
$$;

-- Aantal activiteiten en afstand per maand (Nederlandse tijd), met dezelfde filters. Voor de tijdlijn.
create or replace function public.activity_months(f jsonb default '{}')
returns table (month date, activities integer, distance_m float8)
language sql
stable
security invoker
set search_path = ''
as $$
  select date_trunc('month', a.start_time at time zone 'Europe/Amsterdam')::date as month,
    count(*)::integer, coalesce(sum(a.distance_m), 0)
  from public.activities_filtered(f) a
  group by 1
  order by 1 desc
$$;

revoke all on function public.activities_filtered(jsonb) from public, anon;
revoke all on function public.search_activities(jsonb, timestamptz, timestamptz, integer) from public, anon;
revoke all on function public.activity_months(jsonb) from public, anon;
grant execute on function public.activities_filtered(jsonb) to authenticated;
grant execute on function public.search_activities(jsonb, timestamptz, timestamptz, integer) to authenticated;
grant execute on function public.activity_months(jsonb) to authenticated;

-- ---------- Bestaande activiteiten ----------
select public.match_activity_course(id) from (select id from public.activities where route is not null order by start_time) s;
update public.activities a set route_id = r.id
from public.routes r
where r.activity_id = a.id and a.route_id is null;
