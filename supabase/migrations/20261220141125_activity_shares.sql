-- Activiteiten delen via een openbare link (zie docs/adr/0018-openbare-deellinks.md).
-- Een deellink is een willekeurig token; wie het kent ziet de activiteit, ook zonder account.
-- Wat er zichtbaar is, stelt de eigenaar in op zijn profiel. De database filtert dat zelf,
-- zodat verborgen gegevens nooit de server verlaten.

-- Deelinstellingen op het profiel. share_fields null = alles delen.
alter table public.profiles
  add column share_fields text[],
  add column share_hide_ends boolean not null default false;
comment on column public.profiles.share_fields is
  'Wat een deellink toont (map, start_time, speed, elevation, heart_rate, power, cadence, calories, temperature, charts, splits). null = alles.';
comment on column public.profiles.share_hide_ends is
  'Verberg op deellinks het stuk route binnen 200 m van start en finish.';
grant update (share_fields, share_hide_ends) on public.profiles to authenticated;

create table public.activity_shares (
  token text primary key default translate(encode(extensions.gen_random_bytes(12), 'base64'), '+/', '-_'),
  activity_id uuid not null unique references public.activities (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index activity_shares_user_idx on public.activity_shares (user_id);

alter table public.activity_shares enable row level security;
create policy "eigen deellinks lezen" on public.activity_shares for select to authenticated
  using (user_id = (select auth.uid()));
create policy "eigen activiteit delen" on public.activity_shares for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.activities a where a.id = activity_id and a.user_id = (select auth.uid()))
  );
create policy "eigen deellink intrekken" on public.activity_shares for delete to authenticated
  using (user_id = (select auth.uid()));
revoke all on public.activity_shares from anon, authenticated;
grant select, insert, delete on public.activity_shares to authenticated;

-- Openbare weergave van een gedeelde activiteit. Ook voor anon (zonder account).
create or replace function public.get_shared_activity(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  all_fields constant text[] := array['map', 'start_time', 'speed', 'elevation', 'heart_rate', 'power',
                                      'cadence', 'calories', 'temperature', 'charts', 'splits'];
  sh public.activity_shares;
  a public.activities;
  s public.activity_streams;
  p public.profiles;
  f text[];
  v_lat double precision[];
  v_lng double precision[];
  lat0 double precision; lng0 double precision; lat1 double precision; lng1 double precision;
  has_streams boolean;
  tz constant text := 'Europe/Amsterdam';
begin
  if p_token is null or length(p_token) > 64 then return null; end if;
  select * into sh from public.activity_shares where token = p_token;
  if not found then return null; end if;
  select * into a from public.activities where id = sh.activity_id;
  select * into p from public.profiles where id = a.user_id;
  select * into s from public.activity_streams where activity_id = a.id;
  has_streams := found;
  f := coalesce(p.share_fields, all_fields);

  if 'map' = any(f) and has_streams then
    v_lat := s.lat;
    v_lng := s.lng;
  end if;

  -- Start en finish verbergen: punten binnen 200 m (hemelsbreed) van het eerste of laatste punt.
  if v_lat is not null and p.share_hide_ends then
    select t.la, t.lo into lat0, lng0 from unnest(v_lat, v_lng) with ordinality t(la, lo, i)
      where t.la is not null and t.lo is not null order by t.i limit 1;
    select t.la, t.lo into lat1, lng1 from unnest(v_lat, v_lng) with ordinality t(la, lo, i)
      where t.la is not null and t.lo is not null order by t.i desc limit 1;
    if lat0 is not null then
      select array_agg(case when keep then la end order by i), array_agg(case when keep then lo end order by i)
        into v_lat, v_lng
      from (
        select t.la, t.lo, t.i,
          t.la is not null and t.lo is not null
          and 6371000 * sqrt(power(radians(t.la - lat0), 2) + power(cos(radians(lat0)) * radians(t.lo - lng0), 2)) > 200
          and 6371000 * sqrt(power(radians(t.la - lat1), 2) + power(cos(radians(lat1)) * radians(t.lo - lng1), 2)) > 200
          as keep
        from unnest(v_lat, v_lng) with ordinality t(la, lo, i)
      ) x;
    end if;
  end if;

  return jsonb_build_object(
    'token', sh.token,
    'owner_name', nullif(btrim(p.display_name), ''),
    'units', p.units,
    'fields', to_jsonb(f),
    'hide_ends', p.share_hide_ends,
    'max_heart_rate', case when 'heart_rate' = any(f) then p.max_heart_rate end,
    'hr_zones', case when 'heart_rate' = any(f) then to_jsonb(p.hr_zones) end,
    'activity', jsonb_build_object(
      'name', a.name,
      'sport', a.sport,
      'sub_sport', a.sub_sport,
      'provider_id', a.provider_id,
      -- Zonder exact tijdstip: alleen de dag (12:00 lokale tijd).
      'start_time', case when 'start_time' = any(f) then a.start_time
                         else (date_trunc('day', a.start_time at time zone tz) + interval '12 hours') at time zone tz end,
      'distance_m', a.distance_m,
      'moving_time_s', a.moving_time_s,
      'elapsed_time_s', a.elapsed_time_s,
      'elevation_gain_m', case when 'elevation' = any(f) then a.elevation_gain_m end,
      'elevation_loss_m', case when 'elevation' = any(f) then a.elevation_loss_m end,
      'avg_speed_mps', case when 'speed' = any(f) then a.avg_speed_mps end,
      'max_speed_mps', case when 'speed' = any(f) then a.max_speed_mps end,
      'avg_heart_rate', case when 'heart_rate' = any(f) then a.avg_heart_rate end,
      'max_heart_rate', case when 'heart_rate' = any(f) then a.max_heart_rate end,
      'avg_cadence', case when 'cadence' = any(f) then a.avg_cadence end,
      'avg_power_w', case when 'power' = any(f) then a.avg_power_w end,
      'normalized_power_w', case when 'power' = any(f) then a.normalized_power_w end,
      'calories', case when 'calories' = any(f) then a.calories end
    ),
    'streams', case when has_streams then jsonb_build_object(
      'time_s', s.time_s,
      'lat', v_lat,
      'lng', v_lng,
      'distance_m', s.distance_m,
      'altitude_m', case when 'elevation' = any(f) then s.altitude_m end,
      'speed_mps', case when 'speed' = any(f) then s.speed_mps end,
      'heart_rate', case when 'heart_rate' = any(f) then s.heart_rate end,
      'cadence', case when 'cadence' = any(f) then s.cadence end,
      'power_w', case when 'power' = any(f) then s.power_w end,
      'temperature_c', case when 'temperature' = any(f) then s.temperature_c end
    ) end
  );
end $$;
revoke execute on function public.get_shared_activity(text) from public;
grant execute on function public.get_shared_activity(text) to anon, authenticated;
