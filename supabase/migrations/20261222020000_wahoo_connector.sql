-- Wahoo als bron (Cloud API, OAuth2 met refresh-tokens en webhook). Zie docs/adr/0026-wahoo-via-cloud-api.md.
-- Bouwt voort op de Polar-migratie (providers.enabled, oauth_states, save_oauth_connection).

-- Gaat aan zodra de API-sleutels in de Edge Function staan.
insert into public.providers (id, name, auth_type, enabled) values ('wahoo', 'Wahoo', 'oauth2', false)
on conflict (id) do nothing;

-- Een refresh-token werkt één keer: twee runs mogen het nooit tegelijk gebruiken.
alter table public.connections add column if not exists token_refresh_at timestamptz;
comment on column public.connections.token_refresh_at is 'Een connector vernieuwt sinds dit moment het token (slot, 30 s geldig)';

create or replace function public.claim_token_refresh(p_connection uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.connections set token_refresh_at = now()
  where id = p_connection and (token_refresh_at is null or token_refresh_at < now() - interval '30 seconds');
  return found;
end;
$$;
revoke all on function public.claim_token_refresh(uuid) from public, anon, authenticated;
grant execute on function public.claim_token_refresh(uuid) to service_role;

-- Nieuw refresh- en access-token samen bewaren (alles of niets) en het slot vrijgeven.
create or replace function public.save_oauth_tokens(
  p_connection uuid, p_refresh text, p_access text, p_expires_at timestamptz
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret uuid;
begin
  select secret_id into v_secret from public.connections where id = p_connection for update;
  if v_secret is null then raise exception 'koppeling heeft geen geheim'; end if;
  perform vault.update_secret(v_secret, p_refresh);
  perform public.save_connection_token(p_connection, p_access, p_expires_at);
  update public.connections set token_refresh_at = null where id = p_connection;
end;
$$;
revoke all on function public.save_oauth_tokens(uuid, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.save_oauth_tokens(uuid, text, text, timestamptz) to service_role;

-- Elke 15 minuten (minuut 11, 26, 41, 56). De functie slaat koppelingen over die nog niet aan de beurt zijn.
select cron.schedule(
  'wahoo-sync',
  '11-59/15 * * * *',
  $cron$
  select net.http_post(
    url := 'https://snqpcvavqmjlayvgomkq.supabase.co/functions/v1/wahoo-sync',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    ),
    body := '{"mode":"cron"}'::jsonb,
    timeout_milliseconds := 5000
  );
  $cron$
);
