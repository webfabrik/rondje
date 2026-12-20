-- Activiteit verwijderen zonder dat de sync hem opnieuw importeert.
-- excluded_activities onthoudt (bron, bron-id) van verwijderde activiteiten; de connectors slaan die over.
create table public.excluded_activities (
  user_id uuid not null references auth.users (id) on delete cascade,
  provider_id text not null references public.providers (id),
  source_id text not null,
  name text,
  sport text,
  start_time timestamptz,
  deleted_at timestamptz not null default now(),
  primary key (user_id, provider_id, source_id)
);
alter table public.excluded_activities enable row level security;
create policy "eigen verwijderde activiteiten lezen" on public.excluded_activities for select to authenticated
  using ((select auth.uid()) = user_id);

-- Verwijderen loopt alleen via delete_activity, zodat er altijd een uitsluiting wordt vastgelegd.
drop policy "eigen activiteiten verwijderen" on public.activities;

create or replace function public.delete_activity(p_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.activities;
begin
  select * into a from public.activities where id = p_id and user_id = (select auth.uid());
  if not found then
    raise exception 'Activiteit niet gevonden' using errcode = 'P0002';
  end if;
  insert into public.excluded_activities (user_id, provider_id, source_id, name, sport, start_time)
  values (a.user_id, a.provider_id, a.source_id, a.name, a.sport, a.start_time)
  on conflict do nothing;
  delete from public.activities where id = a.id;
  return a.raw_file_path; -- de site ruimt het originele bestand op via de Storage-API
end;
$$;
revoke all on function public.delete_activity(uuid) from public, anon;
grant execute on function public.delete_activity(uuid) to authenticated;

-- Eigen originele bestanden mogen weg (directe SQL-deletes op storage.objects zijn geblokkeerd).
create policy "eigen bestanden verwijderen" on storage.objects for delete to authenticated
  using (bucket_id = 'activity-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
