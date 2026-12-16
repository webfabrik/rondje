-- Inzichten: routepreview per activiteit, beste prestaties (berekend bij sync) en
-- views voor records, highlights en weektotalen.
--
-- Opzet:
-- * Wat duur is (streams doorrekenen) gebeurt één keer, in een trigger zodra de
--   streams binnenkomen: tabel activity_bests. Werkt voor elke connector.
-- * Wat goedkoop is (rangschikken, optellen) gebeurt in views met security_invoker,
--   zodat RLS gewoon geldt en er niets ververst hoeft te worden.

-- ---------- Routepreview ----------

alter table public.activities add column route_preview jsonb;
comment on column public.activities.route_preview is
  'Kleine SVG-lijn van de route: {"d": pad, "w": breedte, "h": hoogte} in een vak van max. 100 bij 100.';

-- Vereenvoudigde lijn in Web Mercator, verschoven naar (0,0) en geschaald naar max. 100.
create or replace function public.route_preview_svg(g extensions.geography) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  m extensions.geometry;
  x0 double precision; y1 double precision; w double precision; h double precision; s double precision;
begin
  if g is null then return null; end if;
  m := extensions.st_transform(g::extensions.geometry, 3857);
  x0 := extensions.st_xmin(m::extensions.box3d);
  y1 := extensions.st_ymax(m::extensions.box3d);
  w := extensions.st_xmax(m::extensions.box3d) - x0;
  h := y1 - extensions.st_ymin(m::extensions.box3d);
  if greatest(w, h) < 50 then return null; end if;      -- (bijna) stilgestaan, geen lijn
  s := 100 / greatest(w, h);
  m := extensions.st_simplify(m, greatest(w, h) / 200);  -- ongeveer een halve pixel op 100 px
  m := extensions.st_scale(extensions.st_translate(m, -x0, -y1), s, s);
  -- st_assvg keert de y-as om, dus y loopt van 0 (boven) naar h (onder).
  return jsonb_build_object('d', extensions.st_assvg(m, 0, 1), 'w', round((w * s)::numeric, 1), 'h', round((h * s)::numeric, 1));
end; $$;

create or replace function public.activities_set_route_preview() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.route_preview := public.route_preview_svg(new.route);
  return new;
end; $$;

create trigger activities_route_preview before insert or update of route on public.activities
  for each row execute function public.activities_set_route_preview();

-- ---------- Beste prestaties per activiteit ----------

create table public.activity_bests (
  activity_id uuid not null references public.activities (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  sport text not null,
  start_time timestamptz not null,
  kind text not null check (kind in ('distance', 'power')),
  target double precision not null,   -- distance: meters, power: seconden
  value double precision not null,    -- distance: snelste tijd in s, power: hoogste gemiddelde in W
  start_idx integer,                  -- positie in de streams (0-based, zoals in stats.ts)
  end_idx integer,
  primary key (activity_id, kind, target)
);
create index activity_bests_rank_idx on public.activity_bests (user_id, sport, kind, target, value);
comment on table public.activity_bests is
  'Snelste tijd per afstand en hoogste vermogen per tijdsduur, per activiteit. Gevuld door compute_activity_bests (trigger op activity_streams). Zelfde rekenwijze als src/lib/stats.ts.';

alter table public.activity_bests enable row level security;
create policy "eigen prestaties lezen" on public.activity_bests for select to authenticated
  using ((select auth.uid()) = user_id);

-- Rekent de beste prestaties van één activiteit (opnieuw) uit.
-- Distance: twee-pointer zoals bestEfforts(), power: glijdend venster zoals bestAverage().
create or replace function public.compute_activity_bests(p_activity uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  a record;
  s record;
  t integer[];
  d double precision[];
  ix integer[];
  p double precision[];
  n integer;
  total double precision;
  target double precision;
  win integer;
  lo integer;
  hi integer;
  best double precision;
  bs integer;
  be integer;
  dt double precision;
  sm double precision;
  wt double precision;
begin
  select id, user_id, sport, start_time into a from public.activities where id = p_activity;
  if not found then return; end if;
  delete from public.activity_bests where activity_id = p_activity;
  select time_s, distance_m, power_w into s from public.activity_streams where activity_id = p_activity;
  if not found or s.time_s is null then return; end if;

  -- Snelste tijd per afstand (alleen lopen en fietsen, zoals de activiteitpagina).
  if a.sport in ('run', 'ride') and s.distance_m is not null then
    -- Compacte arrays zonder nulls: dan is elk element in O(1) bereikbaar.
    select array_agg(u.tt order by u.i), array_agg(u.dd::double precision order by u.i), array_agg(u.i::integer order by u.i)
      into t, d, ix
    from unnest(s.time_s, s.distance_m) with ordinality as u(tt, dd, i)
    where u.tt is not null and u.dd is not null;
    n := coalesce(array_length(d, 1), 0);
    if n >= 2 and (select max(v) from unnest(d) v) >= 200 then
      total := d[n] - d[1];
      foreach target in array case when a.sport = 'ride'
          then array[5000, 10000, 20000, 40000, 50000, 100000]::double precision[]
          else array[400, 1000, 1609.344, 5000, 10000, 21097.5, 42195]::double precision[] end loop
        exit when target > total;
        best := null;
        lo := 1;
        for hi in 1..n loop
          while lo < hi and d[hi] - d[lo + 1] >= target loop lo := lo + 1; end loop;
          if d[hi] - d[lo] >= target then
            dt := t[hi] - t[lo];
            if dt > 0 and (best is null or dt < best) then best := dt; bs := ix[lo] - 1; be := ix[hi] - 1; end if;
          end if;
        end loop;
        if best is not null then
          insert into public.activity_bests values (a.id, a.user_id, a.sport, a.start_time, 'distance', target, best, bs, be);
        end if;
      end loop;
    end if;
  end if;

  -- Hoogste gemiddelde vermogen per tijdsduur (alle sporten met een vermogensmeter).
  if s.power_w is not null and exists (select 1 from unnest(s.power_w) v where v > 0) then
    -- Ontbrekende waarden worden -1, zodat de array geen nulls heeft.
    select array_agg(u.tt order by u.i), array_agg(coalesce(u.pw, -1)::double precision order by u.i)
      into t, p
    from unnest(s.time_s, s.power_w) with ordinality as u(tt, pw, i)
    where u.tt is not null;
    n := coalesce(array_length(t, 1), 0);
    if n >= 2 then
      foreach win in array array[5, 60, 300, 1200, 3600] loop
        exit when t[n] - t[1] < win;
        best := null; lo := 1; sm := 0; wt := 0;
        for hi in 2..n loop
          dt := least(greatest(t[hi] - t[hi - 1], 0), 30);
          if p[hi] >= 0 then sm := sm + p[hi] * dt; wt := wt + dt; end if;
          while lo < hi and t[hi] - t[lo + 1] >= win loop
            lo := lo + 1;
            dt := case when lo <= 1 then 0 else least(greatest(t[lo] - t[lo - 1], 0), 30) end;
            if p[lo] >= 0 then sm := sm - p[lo] * dt; wt := wt - dt; end if;
          end loop;
          if t[hi] - t[lo] >= win and wt > 0 and (best is null or sm / wt > best) then best := sm / wt; end if;
        end loop;
        if best is not null then
          insert into public.activity_bests values (a.id, a.user_id, a.sport, a.start_time, 'power', win, best, null, null);
        end if;
      end loop;
    end if;
  end if;
end; $$;
revoke all on function public.compute_activity_bests(uuid) from public, anon, authenticated;

create or replace function public.activity_streams_compute_bests() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.compute_activity_bests(new.activity_id);
  return null;
end; $$;
revoke all on function public.activity_streams_compute_bests() from public, anon, authenticated;

create trigger activity_streams_bests after insert or update on public.activity_streams
  for each row execute function public.activity_streams_compute_bests();

-- Sport of starttijd aangepast: gekopieerde velden bijwerken.
create or replace function public.activities_sync_bests() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.sport is distinct from old.sport then
    perform public.compute_activity_bests(new.id);
  elsif new.start_time is distinct from old.start_time then
    update public.activity_bests set start_time = new.start_time where activity_id = new.id;
  end if;
  return null;
end; $$;
revoke all on function public.activities_sync_bests() from public, anon, authenticated;

create trigger activities_bests_sync after update of sport, start_time on public.activities
  for each row execute function public.activities_sync_bests();

-- ---------- Views (security_invoker: RLS van de onderliggende tabellen geldt) ----------

-- Records: de beste prestatie per sport, soort en afstand/duur.
create view public.personal_records with (security_invoker = true) as
select distinct on (user_id, sport, kind, target)
  user_id, sport, kind, target, value, activity_id, start_time
from public.activity_bests
order by user_id, sport, kind, target,
  case when kind = 'distance' then value else -value end, start_time;

-- Highlights per activiteit voor de lijst:
-- * pr: beter dan alles daarvoor (dus een record op het moment zelf), met huidige rang
-- * top3: nu de 2e of 3e beste ooit (bij minstens 5 pogingen)
-- * longest / most_elevation: langste afstand of meeste hoogtemeters tot dan toe
create view public.activity_highlights with (security_invoker = true) as
with b as (
  select activity_id, user_id, sport, kind, target, value, start_time,
    case when kind = 'distance' then value else -value end as score
  from public.activity_bests
), ranked as (
  select b.*,
    rank() over (partition by user_id, sport, kind, target order by score) as current_rank,
    count(*) over (partition by user_id, sport, kind, target) as attempts,
    min(score) over (partition by user_id, sport, kind, target order by start_time, activity_id
      rows between unbounded preceding and 1 preceding) as prev_best
  from b
), a as (
  select id, user_id, sport, start_time, distance_m, elevation_gain_m,
    max(distance_m) over w as prev_distance,
    max(elevation_gain_m) over w as prev_elevation,
    count(*) over w as prev_n
  from public.activities
  window w as (partition by user_id, sport order by start_time, id rows between unbounded preceding and 1 preceding)
)
select activity_id, user_id, sport, case when score < prev_best then 'pr' else 'top3' end as kind,
  kind as effort_kind, target, value, current_rank::integer as current_rank
from ranked
where (prev_best is not null and score < prev_best) or (current_rank between 2 and 3 and attempts >= 5)
union all
select id, user_id, sport, 'longest', null, null, distance_m, null
from a
where prev_n >= 3 and distance_m > 0 and distance_m > coalesce(prev_distance, 0)
union all
select id, user_id, sport, 'most_elevation', null, null, elevation_gain_m, null
from a
where prev_n >= 3 and elevation_gain_m >= 50 and elevation_gain_m > coalesce(prev_elevation, 0);

-- Totalen per week (maandag, Nederlandse tijd) en sport. Basis voor totalen, trends en reeksen.
create view public.activity_weeks with (security_invoker = true) as
select user_id, sport,
  (date_trunc('week', start_time at time zone 'Europe/Amsterdam'))::date as week,
  count(*)::integer as activities,
  coalesce(sum(distance_m), 0) as distance_m,
  coalesce(sum(coalesce(moving_time_s, elapsed_time_s)), 0)::bigint as time_s,
  coalesce(sum(elevation_gain_m), 0) as elevation_gain_m,
  max(distance_m) as longest_m,
  max(elevation_gain_m) as max_elevation_m
from public.activities
group by user_id, sport, 3;

revoke all on public.personal_records, public.activity_highlights, public.activity_weeks from anon, public;
grant select on public.personal_records, public.activity_highlights, public.activity_weeks to authenticated;

-- ---------- Bestaande activiteiten bijwerken ----------

update public.activities set route_preview = public.route_preview_svg(route) where route is not null;
select public.compute_activity_bests(activity_id) from public.activity_streams;
