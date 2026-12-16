-- Trainingsplannen: een plan met doel en een lijst geplande trainingen.
-- Of een training gedaan is, wordt afgeleid uit activities (zelfde sport, zelfde dag),
-- of handmatig vastgelegd via activity_id / done.

create table public.training_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  sport text not null check (sport in ('run', 'ride')),
  goal text,                          -- bv. "Halve marathon Utrecht"
  goal_distance_m double precision,
  goal_date date,
  start_date date not null,
  created_at timestamptz not null default now()
);
create index training_plans_user_idx on public.training_plans (user_id, start_date desc);

create table public.planned_workouts (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.training_plans (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  kind text not null check (kind in ('easy', 'long', 'tempo', 'interval', 'recovery', 'race', 'rest')),
  title text,
  distance_m double precision,
  duration_s integer,
  notes text,
  done boolean not null default false,  -- handmatig afgevinkt
  activity_id uuid references public.activities (id) on delete set null,
  created_at timestamptz not null default now()
);
create index planned_workouts_plan_idx on public.planned_workouts (plan_id, date);
create index planned_workouts_user_idx on public.planned_workouts (user_id, date);
create index planned_workouts_activity_idx on public.planned_workouts (activity_id);

alter table public.training_plans enable row level security;
alter table public.planned_workouts enable row level security;

create policy "eigen plannen" on public.training_plans for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "eigen trainingen" on public.planned_workouts for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.training_plans p where p.id = plan_id and p.user_id = (select auth.uid()))
  );
