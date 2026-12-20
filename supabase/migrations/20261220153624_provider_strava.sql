-- Bron 'strava' voor activiteiten die eenmalig uit Strava zijn overgezet
-- (Apple Watch-periode die niet in Garmin staat). Geen vaste koppeling.
insert into public.providers (id, name, auth_type) values ('strava', 'Strava', 'upload')
on conflict (id) do nothing;
