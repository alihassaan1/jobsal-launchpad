-- Lets Postgres start the one-off New Year 2027 email (new-year-broadcast function).
CREATE OR REPLACE FUNCTION public.create_internal_cron_token(_task text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_token text;
BEGIN
  IF _task NOT IN ('scheduled-job-alerts', 'scheduled-email-reminders', 'paypal-subscription-sync', 'weekly-job-alerts', 'viewed-email-rollout', 'new-year-broadcast') THEN
    RAISE EXCEPTION 'Unsupported scheduled task';
  END IF;
  v_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  DELETE FROM public.internal_cron_tokens WHERE expires_at <= now();
  INSERT INTO public.internal_cron_tokens (task, token_hash, expires_at)
  VALUES (_task, encode(extensions.digest(v_token, 'sha256'), 'hex'), now() + interval '2 minutes');
  RETURN v_token;
END;
$function$;
