-- One-off rollout: tell candidates that employers reviewed their applications,
-- one company per day. Only companies Ali confirmed reviewed their applications,
-- and only applications made before the rollout was set up.
CREATE TABLE IF NOT EXISTS public.viewed_email_rollout (
  company_id uuid PRIMARY KEY REFERENCES public.companies(id) ON DELETE CASCADE,
  position int NOT NULL,
  applied_before timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  emails_sent int
);
ALTER TABLE public.viewed_email_rollout ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admins read rollout" ON public.viewed_email_rollout FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

INSERT INTO public.viewed_email_rollout (company_id, position) VALUES
  ('d9a51a7d-af45-4f1f-bca5-92a821b4aa7a', 1), -- Balgan Composites
  ('2c5c101e-d7d0-4d89-af73-84643eada622', 2), -- Humanly AI
  ('de3d030a-14fd-4368-9de7-f057c75b1e0a', 3), -- Albania 3D Creations
  ('a018c4e6-b882-4fae-bbb7-d5deaede99cb', 4)  -- INDITEX
ON CONFLICT (company_id) DO NOTHING;

-- Allow the rollout to use the internal cron token.
CREATE OR REPLACE FUNCTION public.create_internal_cron_token(_task text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_token text;
BEGIN
  IF _task NOT IN ('scheduled-job-alerts', 'scheduled-email-reminders', 'paypal-subscription-sync', 'weekly-job-alerts', 'viewed-email-rollout') THEN
    RAISE EXCEPTION 'Unsupported scheduled task';
  END IF;
  v_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  DELETE FROM public.internal_cron_tokens WHERE expires_at <= now();
  INSERT INTO public.internal_cron_tokens (task, token_hash, expires_at)
  VALUES (_task, encode(extensions.digest(v_token, 'sha256'), 'hex'), now() + interval '2 minutes');
  RETURN v_token;
END;
$function$;

-- Daily at 09:30 UTC (10:30 in Tirana). Removes itself once every company is done.
SELECT cron.schedule('viewed-email-rollout', '30 9 * * *', $$
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM public.viewed_email_rollout WHERE sent_at IS NULL) THEN
      (SELECT net.http_post(
        url := 'https://vbnrmpudzcxjfdytlgks.supabase.co/functions/v1/viewed-email-rollout',
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-internal-secret', public.create_internal_cron_token('viewed-email-rollout')),
        body := '{}'::jsonb,
        timeout_milliseconds := 150000
      ))::text
    ELSE (SELECT cron.unschedule('viewed-email-rollout'))::text
  END;
$$);
