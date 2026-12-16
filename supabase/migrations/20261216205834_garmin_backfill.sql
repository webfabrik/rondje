-- Volledige Garmin-geschiedenis importeren (backfill), in stukjes over meerdere runs.
alter table public.connections
  add column if not exists backfill_status text not null default 'idle'
    check (backfill_status in ('idle', 'running', 'done', 'paused')),
  add column if not exists backfill_before timestamptz,
  add column if not exists backfill_count integer not null default 0,
  add column if not exists backfill_started_at timestamptz,
  add column if not exists backfill_finished_at timestamptz,
  add column if not exists backfill_next_at timestamptz;

comment on column public.connections.backfill_status is 'idle, running (bezig), done (klaar), paused (gestopt door fout)';
comment on column public.connections.backfill_before is 'Alles vanaf dit moment is binnen; de backfill zoekt nog oudere activiteiten';
comment on column public.connections.backfill_count is 'Aantal activiteiten dat de backfill heeft toegevoegd';
comment on column public.connections.backfill_next_at is 'Volgende backfill-batch niet eerder dan dit (tempo en wachten na rate limit)';

-- connections heeft kolomrechten: de site moet de voortgang kunnen lezen.
grant select (backfill_status, backfill_before, backfill_count, backfill_started_at, backfill_finished_at)
  on public.connections to authenticated;

-- Backfill starten (of opnieuw starten) voor jezelf, of als admin voor een ander.
create or replace function public.request_garmin_backfill(p_user uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := coalesce(p_user, auth.uid());
  v_oldest timestamptz;
begin
  if auth.uid() is null then raise exception 'niet ingelogd'; end if;
  if v_user <> auth.uid() and not public.is_admin() then raise exception 'alleen voor admins'; end if;
  if not exists (select 1 from public.connections where user_id = v_user and provider_id = 'garmin' and secret_id is not null) then
    raise exception 'geen Garmin-koppeling';
  end if;
  select min(start_time) into v_oldest from public.activities where user_id = v_user and provider_id = 'garmin';
  update public.connections
    set backfill_status = 'running',
        backfill_before = coalesce(v_oldest, now()),
        backfill_count = 0,
        backfill_started_at = now(),
        backfill_finished_at = null,
        backfill_next_at = now()
    where user_id = v_user and provider_id = 'garmin';
end;
$$;
revoke all on function public.request_garmin_backfill(uuid) from public, anon;
grant execute on function public.request_garmin_backfill(uuid) to authenticated;

-- Beheer: backfill-voortgang per gebruiker (los van admin_list_users, zodat die niet hoeft te veranderen).
create or replace function public.admin_garmin_backfill()
returns table(user_id uuid, first_activity_at timestamptz, backfill_status text, backfill_before timestamptz, backfill_count integer)
language plpgsql
stable security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'alleen voor admins'; end if;
  return query
  select c.user_id,
    (select min(a.start_time) from public.activities a where a.user_id = c.user_id),
    c.backfill_status, c.backfill_before, c.backfill_count
  from public.connections c
  where c.provider_id = 'garmin';
end;
$$;
revoke all on function public.admin_garmin_backfill() from public, anon;
grant execute on function public.admin_garmin_backfill() to authenticated;

-- Elke 10 minuten een backfill-batch voor koppelingen die bezig zijn (de functie kijkt zelf naar backfill_next_at).
-- In us-east-1, zie migratie garmin_sync_us_region.
select cron.schedule(
  'garmin-backfill',
  '2-59/10 * * * *',
  $cron$
  select net.http_post(
    url := 'https://snqpcvavqmjlayvgomkq.supabase.co/functions/v1/garmin-sync',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-region', 'us-east-1',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    ),
    body := '{"mode":"backfill"}'::jsonb,
    timeout_milliseconds := 5000
  )
  where exists (select 1 from public.connections where backfill_status = 'running');
  $cron$
);
