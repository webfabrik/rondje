-- Garmin: bearer-token hergebruiken (in Vault) en fouten bijhouden per soort.
-- Garmin raadt aan het token te bewaren tot vlak voor het verloopt, in plaats van elk uur een nieuw aan te vragen.

alter table public.connections
  add column if not exists token_secret_id uuid,
  add column if not exists token_expires_at timestamptz,
  add column if not exists error_kind text
    check (error_kind in ('auth', 'rate_limit', 'garmin_down', 'other')),
  add column if not exists error_count integer not null default 0;

comment on column public.connections.token_secret_id is 'Vault-geheim met het tijdelijke bearer-token (alleen service role)';
comment on column public.connections.error_kind is 'Soort van de laatste fout: auth, rate_limit, garmin_down of other';
comment on column public.connections.error_count is 'Aantal mislukte synchronisaties op rij';

-- Alleen voor de connector (service role): bewaard token ophalen.
create or replace function public.get_connection_token(p_connection uuid)
returns table (token text, expires_at timestamptz)
language sql
security definer
set search_path = ''
as $$
  select ds.decrypted_secret, c.token_expires_at
  from public.connections c
  join vault.decrypted_secrets ds on ds.id = c.token_secret_id
  where c.id = p_connection;
$$;
revoke all on function public.get_connection_token(uuid) from public, anon, authenticated;
grant execute on function public.get_connection_token(uuid) to service_role;

-- Alleen voor de connector (service role): token opslaan of wissen (p_token null).
create or replace function public.save_connection_token(p_connection uuid, p_token text, p_expires_at timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret uuid;
begin
  select token_secret_id into v_secret from public.connections where id = p_connection;
  if p_token is null then
    if v_secret is not null then delete from vault.secrets where id = v_secret; end if;
    update public.connections set token_secret_id = null, token_expires_at = null where id = p_connection;
    return;
  end if;
  if v_secret is not null then
    perform vault.update_secret(v_secret, p_token);
  else
    v_secret := vault.create_secret(p_token, 'token_' || p_connection::text, 'tijdelijk bearer-token');
  end if;
  update public.connections set token_secret_id = v_secret, token_expires_at = p_expires_at where id = p_connection;
end;
$$;
revoke all on function public.save_connection_token(uuid, text, timestamptz) from public, anon, authenticated;
grant execute on function public.save_connection_token(uuid, text, timestamptz) to service_role;

-- Koppeling verwijderen ruimt beide Vault-geheimen op.
create or replace function public.delete_connection_secret() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.secret_id is not null then delete from vault.secrets where id = old.secret_id; end if;
  if old.token_secret_id is not null then delete from vault.secrets where id = old.token_secret_id; end if;
  return old;
end; $$;
revoke all on function public.delete_connection_secret() from public, anon, authenticated;

-- Nieuwe sleutel = oud token weg en foutteller terug naar nul.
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
    if v_conn.token_secret_id is not null then delete from vault.secrets where id = v_conn.token_secret_id; end if;
    update public.connections
      set status = 'active', last_error = null, error_kind = null, error_count = 0,
          token_secret_id = null, token_expires_at = null
      where id = v_conn.id;
    return v_conn.id;
  end if;

  v_secret := vault.create_secret(trim(p_key), 'conn_' || p_provider || '_' || v_user::text, 'persoonlijke sleutel');
  insert into public.connections (user_id, provider_id, secret_id, status)
  values (v_user, p_provider, v_secret, 'active')
  on conflict (user_id, provider_id) do update
    set secret_id = excluded.secret_id, status = 'active', last_error = null, error_kind = null, error_count = 0
  returning id into v_conn.id;
  return v_conn.id;
end;
$$;
revoke all on function public.save_provider_key(text, text) from public, anon;
grant execute on function public.save_provider_key(text, text) to authenticated;
