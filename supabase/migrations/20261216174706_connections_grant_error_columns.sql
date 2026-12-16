-- connections heeft kolomrechten (geheime verwijzingen zijn niet leesbaar). De nieuwe
-- foutkolommen uit garmin_token_cache misten SELECT, waardoor de activiteitenpagina faalde.
grant select (error_kind, error_count) on public.connections to authenticated;
