-- Nieuwe ritten sneller binnen: de gewone Garmin-sync elke 10 minuten in plaats van elk uur (ADR 0017).
-- Per koppeling kost dat één lijstverzoek per run (token wordt hergebruikt), dus ~6 verzoeken per uur.
-- Minuut 7, 17, 27, ...: valt tussen de backfill-runs (minuut 2, 12, 22, ...).
select cron.unschedule('garmin-sync-hourly');
select cron.schedule(
  'garmin-sync',
  '7-59/10 * * * *',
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
