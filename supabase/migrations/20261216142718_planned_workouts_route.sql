-- Een geplande training kan een route hebben (routes-tabel uit de routes-migratie).
alter table public.planned_workouts add column route_id uuid references public.routes (id) on delete set null;
create index planned_workouts_route_idx on public.planned_workouts (route_id);
