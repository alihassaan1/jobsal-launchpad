-- Weekly job-alert emails for confirmed email_subscribers.
-- 1) allow pg_cron to mint single-use tokens for the new task
CREATE OR REPLACE FUNCTION public.create_internal_cron_token(_task text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_token text;
BEGIN
  IF _task NOT IN ('scheduled-job-alerts', 'scheduled-email-reminders', 'paypal-subscription-sync', 'weekly-job-alerts') THEN
    RAISE EXCEPTION 'Unsupported scheduled task';
  END IF;
  v_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  DELETE FROM public.internal_cron_tokens WHERE expires_at <= now();
  INSERT INTO public.internal_cron_tokens (task, token_hash, expires_at)
  VALUES (_task, encode(extensions.digest(v_token, 'sha256'), 'hex'), now() + interval '2 minutes');
  RETURN v_token;
END;
$function$;

-- 2) Mondays, hourly from 06:00 to 09:00 UTC (07:00-10:00 in Albania, winter time).
--    Each run sends a batch to subscribers who have not had this week's email, so later runs
--    finish a long list and an extra run sends nothing twice.
SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'weekly-job-alerts';
SELECT cron.schedule(
  'weekly-job-alerts',
  '0 6-9 * * 1',
  $cron$
  SELECT net.http_post(
    url := 'https://vbnrmpudzcxjfdytlgks.supabase.co/functions/v1/weekly-job-alerts',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-internal-secret', public.create_internal_cron_token('weekly-job-alerts')),
    body := '{}'::jsonb,
    timeout_milliseconds := 150000
  ) AS request_id;
  $cron$
);
