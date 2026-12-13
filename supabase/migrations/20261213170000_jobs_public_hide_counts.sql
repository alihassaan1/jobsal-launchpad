-- View and application counts are for admins and the job's employer only.
-- jobs_public is the public read model, so it no longer carries them.
-- Public roles also get read-only access (the view was auto-updatable).
BEGIN;
DROP VIEW public.jobs_public;
CREATE VIEW public.jobs_public AS
SELECT id, company_id, posted_by, title, slug, description, requirements, responsibilities,
  job_type, experience_level, category, location, is_remote, salary_min, salary_max,
  salary_currency, is_salary_visible, skills, benefits, application_deadline, is_active,
  is_featured, seo_title, seo_description, created_at, updated_at
FROM public.jobs j
WHERE j.is_active = true
  AND NOT EXISTS (SELECT 1 FROM public.job_listings l WHERE l.job_id = j.id AND l.client_offer_id IS NOT NULL AND l.ends_at <= now())
  AND NOT EXISTS (SELECT 1 FROM public.companies c WHERE c.id = j.company_id AND c.is_hidden);
REVOKE ALL ON public.jobs_public FROM anon, authenticated;
GRANT SELECT ON public.jobs_public TO anon, authenticated;
GRANT ALL ON public.jobs_public TO service_role;
COMMIT;
