-- Garmins token-endpoint geeft vanaf Europese Supabase-regio's (Frankfurt, Londen) een 500 voor geldige sleutels,
-- vanaf us-east-1 werkt het wel (gemeten 16 dec 2026). Daarom draait garmin-sync in us-east-1 (header x-region).
select cron.unschedule('garmin-sync-hourly');
select cron.schedule(
  'garmin-sync-hourly',
  '7 * * * *',
  $cron$
  select net.http_post(
    url := 'https://snqpcvavqmjlayvgomkq.supabase.co/functions/v1/garmin-sync',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-region', 'us-east-1',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    ),
    body := '{"mode":"cron"}'::jsonb,
    timeout_milliseconds := 5000
  );
  $cron$
);
