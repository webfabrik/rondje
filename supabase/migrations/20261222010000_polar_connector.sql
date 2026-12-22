-- Polar als bron (AccessLink v3, OAuth2). Zie docs/adr/0025-polar-via-accesslink.md.

-- Bronnen die gebruikers kunnen koppelen. Polar gaat aan zodra de API-sleutels in de Edge Function staan.
alter table public.providers add column if not exists enabled boolean not null default true;
comment on column public.providers.enabled is 'Of Instellingen deze bron aanbiedt om te koppelen';
insert into public.providers (id, name, auth_type, enabled) values ('polar', 'Polar Flow', 'oauth2', false)
on conflict (id) do nothing;

-- Gebruikers-id bij de bron: nodig om bij Polar op te zeggen, en één account hoort bij één gebruiker.
alter table public.connections add column if not exists external_user_id text;
comment on column public.connections.external_user_id is 'Gebruikers-id bij de bron (alleen service role)';
create unique index if not exists connections_external_user_idx
  on public.connections (provider_id, external_user_id) where external_user_id is not null;

-- 'source_down' = storing bij de bron; 'garmin_down' blijft voor Garmin bestaan.
alter table public.connections drop constraint if exists connections_error_kind_check;
alter table public.connections add constraint connections_error_kind_check
  check (error_kind in ('auth', 'rate_limit', 'garmin_down', 'source_down', 'other'));

-- Lopende koppelpogingen: eenmalig, kort geldig en gebonden aan de gebruiker die begon.
create table if not exists public.oauth_states (
  state text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  provider_id text not null references public.providers (id),
  expires_at timestamptz not null
);
create index if not exists oauth_states_user_idx on public.oauth_states (user_id);
alter table public.oauth_states enable row level security; -- bewust geen policies: alleen de service role
revoke all on public.oauth_states from anon, authenticated;

-- Alleen voor connectors (service role): OAuth-token in Vault zetten en de koppeling (weer) actief maken.
create or replace function public.save_oauth_connection(
  p_user uuid, p_provider text, p_token text, p_external_user text, p_expires_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_secret uuid;
begin
  if not exists (select 1 from public.providers where id = p_provider and auth_type = 'oauth2') then
    raise exception 'onbekende bron %', p_provider;
  end if;
  insert into public.connections (user_id, provider_id, external_user_id)
  values (p_user, p_provider, p_external_user)
  on conflict (user_id, provider_id) do update set external_user_id = excluded.external_user_id
  returning id, secret_id into v_id, v_secret;
  if v_secret is not null then
    perform vault.update_secret(v_secret, p_token);
  else
    v_secret := vault.create_secret(p_token, 'conn_' || p_provider || '_' || p_user::text, 'OAuth-token');
  end if;
  update public.connections
    set secret_id = v_secret, secret_expires_at = p_expires_at, status = 'active',
        last_error = null, error_kind = null, error_count = 0
    where id = v_id;
  return v_id;
end;
$$;
revoke all on function public.save_oauth_connection(uuid, text, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.save_oauth_connection(uuid, text, text, text, timestamptz) to service_role;

-- Elke 15 minuten (minuut 4, 19, 34, 49), tussen de Garmin-runs door. Eén lijstverzoek per koppeling per run.
select cron.schedule(
  'polar-sync',
  '4-59/15 * * * *',
  $cron$
  select net.http_post(
    url := 'https://snqpcvavqmjlayvgomkq.supabase.co/functions/v1/polar-sync',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    ),
    body := '{"mode":"cron"}'::jsonb,
    timeout_milliseconds := 5000
  );
  $cron$
);
