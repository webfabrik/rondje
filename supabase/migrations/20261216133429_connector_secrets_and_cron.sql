-- Sleutels opslaan in Vault, ophalen door de connector, en elk uur synchroniseren.
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Gebruiker slaat persoonlijke sleutel op (bijv. Garmin). Komt in Vault, nooit leesbaar terug.
create or replace function public.save_provider_key(p_provider text, p_key text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_conn public.connections%rowtype;
  v_secret uuid;
begin
  if v_user is null then raise exception 'niet ingelogd'; end if;
  if coalesce(length(trim(p_key)), 0) < 10 then raise exception 'sleutel lijkt ongeldig'; end if;
  if not exists (select 1 from public.providers where id = p_provider and auth_type = 'personal_token') then
    raise exception 'onbekende bron %', p_provider;
  end if;

  select * into v_conn from public.connections where user_id = v_user and provider_id = p_provider;
  if found and v_conn.secret_id is not null then
    perform vault.update_secret(v_conn.secret_id, trim(p_key));
    update public.connections set status = 'active', last_error = null where id = v_conn.id;
    return v_conn.id;
  end if;

  v_secret := vault.create_secret(trim(p_key), 'conn_' || p_provider || '_' || v_user::text, 'persoonlijke sleutel');
  insert into public.connections (user_id, provider_id, secret_id, status)
  values (v_user, p_provider, v_secret, 'active')
  on conflict (user_id, provider_id) do update set secret_id = excluded.secret_id, status = 'active', last_error = null
  returning id into v_conn.id;
  return v_conn.id;
end;
$$;
revoke all on function public.save_provider_key(text, text) from public, anon;
grant execute on function public.save_provider_key(text, text) to authenticated;

-- Koppeling verwijderen ruimt ook het Vault-geheim op.
create or replace function public.delete_connection_secret() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.secret_id is not null then delete from vault.secrets where id = old.secret_id; end if;
  return old;
end; $$;
create trigger connections_delete_secret after delete on public.connections
  for each row execute function public.delete_connection_secret();
revoke all on function public.delete_connection_secret() from public, anon, authenticated;

-- Alleen voor de connector (service role): geheim van een koppeling ophalen.
create or replace function public.get_connection_secret(p_connection uuid)
returns text
language sql
security definer
set search_path = ''
as $$
  select ds.decrypted_secret
  from public.connections c
  join vault.decrypted_secrets ds on ds.id = c.secret_id
  where c.id = p_connection;
$$;
revoke all on function public.get_connection_secret(uuid) from public, anon, authenticated;
grant execute on function public.get_connection_secret(uuid) to service_role;

-- Geheim voor de uurlijkse cron-aanroep.
select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'cron_secret', 'cron -> garmin-sync');

create or replace function public.check_cron_secret(p_secret text)
returns boolean
language sql
security definer
set search_path = ''
as $$
  select exists (select 1 from vault.decrypted_secrets where name = 'cron_secret' and decrypted_secret = p_secret);
$$;
revoke all on function public.check_cron_secret(text) from public, anon, authenticated;
grant execute on function public.check_cron_secret(text) to service_role;

-- Elk uur (minuut 7) alle actieve koppelingen synchroniseren.
select cron.schedule(
  'garmin-sync-hourly',
  '7 * * * *',
  $cron$
  select net.http_post(
    url := 'https://snqpcvavqmjlayvgomkq.supabase.co/functions/v1/garmin-sync',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    ),
    body := '{"mode":"cron"}'::jsonb,
    timeout_milliseconds := 5000
  );
  $cron$
);
