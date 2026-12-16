-- Profielen, rollen en uitnodigingen. Rondje is alleen op uitnodiging te gebruiken.

-- Profiel per gebruiker: naam, rol en persoonlijke instellingen.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  display_name text,
  role text not null default 'member' check (role in ('admin', 'member')),
  units text not null default 'metric' check (units in ('metric', 'imperial')),
  max_heart_rate smallint check (max_heart_rate between 120 and 240),
  resting_heart_rate smallint check (resting_heart_rate between 30 and 120),
  -- Bovengrenzen (bpm) van zone 1 t/m 4; zone 5 loopt tot max. Leeg = standaard op basis van max. hartslag.
  hr_zones smallint[] check (hr_zones is null or array_length(hr_zones, 1) = 4),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- Uitnodigingen: alleen e-mailadressen hierin mogen een account krijgen.
create table public.invites (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  role text not null default 'member' check (role in ('admin', 'member')),
  invited_by uuid references auth.users (id) on delete set null,
  user_id uuid references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create unique index invites_email_idx on public.invites (lower(email));

-- Is de ingelogde gebruiker admin?
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- Nieuwe accounts alleen met uitnodiging (de allereerste gebruiker wordt admin).
create or replace function public.check_invite_before_signup() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.profiles) and not exists (
    select 1 from public.invites where lower(email) = lower(new.email)
  ) then
    raise exception 'Rondje is alleen op uitnodiging te gebruiken';
  end if;
  return new;
end; $$;
create trigger auth_users_invite_only before insert on auth.users
  for each row execute function public.check_invite_before_signup();

-- Profiel aanmaken zodra het account bestaat.
create or replace function public.create_profile_for_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_role text;
begin
  select role into v_role from public.invites where lower(email) = lower(new.email);
  if not exists (select 1 from public.profiles) then v_role := 'admin'; end if;
  insert into public.profiles (id, email, role) values (new.id, new.email, coalesce(v_role, 'member'));
  update public.invites set user_id = new.id where lower(email) = lower(new.email);
  return new;
end; $$;
create trigger auth_users_create_profile after insert on auth.users
  for each row execute function public.create_profile_for_user();

-- E-mail in het profiel gelijk houden.
create or replace function public.sync_profile_email() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set email = new.email where id = new.id;
  return new;
end; $$;
create trigger auth_users_sync_email after update of email on auth.users
  for each row execute function public.sync_profile_email();

revoke all on function public.check_invite_before_signup() from public, anon, authenticated;
revoke all on function public.create_profile_for_user() from public, anon, authenticated;
revoke all on function public.sync_profile_email() from public, anon, authenticated;
grant execute on function public.check_invite_before_signup() to supabase_auth_admin;
grant execute on function public.create_profile_for_user() to supabase_auth_admin;
grant execute on function public.sync_profile_email() to supabase_auth_admin;

-- Bestaande gebruikers een profiel geven; de eerste wordt admin.
insert into public.profiles (id, email, role)
select id, email, case when row_number() over (order by created_at) = 1 then 'admin' else 'member' end
from auth.users
on conflict (id) do nothing;

-- Rechten
alter table public.profiles enable row level security;
alter table public.invites enable row level security;

create policy "eigen profiel of admin lezen" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));
create policy "eigen profiel bijwerken" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
-- Rol en e-mail kun je niet zelf aanpassen.
revoke update on public.profiles from authenticated, anon;
grant update (display_name, units, max_heart_rate, resting_heart_rate, hr_zones) on public.profiles to authenticated;

create policy "admins lezen uitnodigingen" on public.invites for select to authenticated
  using ((select public.is_admin()));
create policy "admins trekken uitnodigingen in" on public.invites for delete to authenticated
  using ((select public.is_admin()) and user_id is null);

-- Beheer: overzicht van alle gebruikers met status en Garmin-sync.
create or replace function public.admin_list_users()
returns table (
  id uuid,
  email text,
  display_name text,
  role text,
  created_at timestamptz,
  last_sign_in_at timestamptz,
  banned_until timestamptz,
  activity_count bigint,
  last_activity_at timestamptz,
  garmin_status text,
  garmin_last_synced_at timestamptz,
  garmin_last_error text
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'alleen voor admins'; end if;
  return query
  select p.id, p.email, p.display_name, p.role, u.created_at, u.last_sign_in_at, u.banned_until,
    (select count(*) from public.activities a where a.user_id = p.id),
    (select max(a.start_time) from public.activities a where a.user_id = p.id),
    c.status, c.last_synced_at, c.last_error
  from public.profiles p
  join auth.users u on u.id = p.id
  left join public.connections c on c.user_id = p.id and c.provider_id = 'garmin'
  order by u.created_at;
end; $$;
revoke all on function public.admin_list_users() from public, anon;
grant execute on function public.admin_list_users() to authenticated;

-- Beheer: rol wijzigen (er blijft altijd minstens één admin).
create or replace function public.admin_set_role(p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'alleen voor admins'; end if;
  if p_role not in ('admin', 'member') then raise exception 'onbekende rol %', p_role; end if;
  if p_role = 'member' and (select count(*) from public.profiles where role = 'admin' and id <> p_user) = 0 then
    raise exception 'er moet minstens één admin overblijven';
  end if;
  update public.profiles set role = p_role where id = p_user;
end; $$;
revoke all on function public.admin_set_role(uuid, text) from public, anon;
grant execute on function public.admin_set_role(uuid, text) to authenticated;
