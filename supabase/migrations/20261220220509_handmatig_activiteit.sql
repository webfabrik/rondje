-- Handmatig een activiteit toevoegen (sportschool, zonder horloge, ...), eventueel met een
-- opgeslagen of zelf getekende route. Bron 'manual'. Alles via één functie die zelf controleert,
-- zodat er geen insert-policy op activities nodig is.
insert into public.providers (id, name, auth_type) values ('manual', 'Handmatig', 'upload')
on conflict (id) do nothing;

create or replace function public.create_manual_activity(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_sport text := p->>'sport';
  v_elapsed integer := nullif(p->>'elapsed_time_s', '')::integer;
  v_dist double precision := nullif(p->>'distance_m', '')::double precision;
  v_gain double precision := nullif(p->>'elevation_gain_m', '')::double precision;
  v_avg_hr smallint := nullif(p->>'avg_heart_rate', '')::smallint;
  v_max_hr smallint := nullif(p->>'max_heart_rate', '')::smallint;
  v_kcal integer := nullif(p->>'calories', '')::integer;
  v_start timestamptz := (p->>'start_time')::timestamptz;
  v_route public.routes%rowtype;
  v_id uuid;
begin
  if v_user is null then
    raise exception 'Niet ingelogd' using errcode = '42501';
  end if;
  if v_sport is null or v_sport not in ('run', 'ride', 'walk', 'hike', 'swim', 'other') then
    raise exception 'Onbekende sport' using errcode = '22023';
  end if;
  if v_start is null or v_start > now() + interval '1 day' then
    raise exception 'Starttijd ongeldig' using errcode = '22023';
  end if;
  if v_elapsed is null or v_elapsed <= 0 or v_elapsed > 7 * 86400 then
    raise exception 'Duur ongeldig' using errcode = '22023';
  end if;
  if (v_dist is not null and (v_dist < 0 or v_dist > 2000000))
     or (v_gain is not null and (v_gain < 0 or v_gain > 20000))
     or (v_avg_hr is not null and (v_avg_hr < 30 or v_avg_hr > 250))
     or (v_max_hr is not null and (v_max_hr < 30 or v_max_hr > 250))
     or (v_kcal is not null and (v_kcal < 0 or v_kcal > 20000)) then
    raise exception 'Waarde buiten bereik' using errcode = '22023';
  end if;

  if nullif(p->>'route_id', '') is not null then
    select * into v_route from public.routes where id = (p->>'route_id')::uuid and user_id = v_user;
    if not found then
      raise exception 'Route niet gevonden' using errcode = '22023';
    end if;
  end if;

  v_dist := coalesce(v_dist, v_route.distance_m);
  insert into public.activities (
    user_id, provider_id, source_id, sport, sub_sport, name, start_time, timezone,
    elapsed_time_s, moving_time_s, distance_m, elevation_gain_m, elevation_loss_m, avg_speed_mps,
    avg_heart_rate, max_heart_rate, calories, route, start_point, route_id, extra
  ) values (
    v_user, 'manual', gen_random_uuid()::text, v_sport, nullif(left(p->>'sub_sport', 50), ''),
    nullif(left(trim(p->>'name'), 200), ''), v_start, nullif(left(p->>'timezone', 64), ''),
    v_elapsed, v_elapsed, v_dist,
    coalesce(v_gain, v_route.elevation_gain_m),
    case when v_route.id is not null then v_route.elevation_loss_m end,
    case when v_dist > 0 then v_dist / v_elapsed end,
    v_avg_hr, v_max_hr, v_kcal,
    v_route.route,
    case when v_route.id is not null
      then extensions.st_startpoint(v_route.route::extensions.geometry)::extensions.geography end,
    v_route.id,
    jsonb_strip_nulls(jsonb_build_object('note', nullif(left(trim(p->>'note'), 2000), '')))
  )
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.create_manual_activity(jsonb) from public, anon;
grant execute on function public.create_manual_activity(jsonb) to authenticated;
