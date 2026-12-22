-- The rollout now works backwards one week of applications per run (see the function).
-- The daily job stops itself once every included application has had its email.
CREATE OR REPLACE FUNCTION public.viewed_email_rollout_pending()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.viewed_email_rollout r
    JOIN public.jobs j ON j.company_id = r.company_id
    JOIN public.applications a ON a.job_id = j.id AND a.created_at <= r.applied_before
    WHERE NOT EXISTS (
      SELECT 1 FROM public.email_logs e
      WHERE e.template_slug = 'application-viewed' AND e.metadata->>'delivery_key' = 'application-viewed:' || a.id
    )
  );
$$;
REVOKE EXECUTE ON FUNCTION public.viewed_email_rollout_pending() FROM PUBLIC, anon, authenticated;

SELECT cron.unschedule('viewed-email-rollout');
SELECT cron.schedule('viewed-email-rollout', '30 9 * * *', $$
  SELECT CASE
    WHEN public.viewed_email_rollout_pending() THEN
      (SELECT net.http_post(
        url := 'https://vbnrmpudzcxjfdytlgks.supabase.co/functions/v1/viewed-email-rollout',
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-internal-secret', public.create_internal_cron_token('viewed-email-rollout')),
        body := '{}'::jsonb,
        timeout_milliseconds := 150000
      ))::text
    ELSE (SELECT cron.unschedule('viewed-email-rollout'))::text
  END;
$$);
