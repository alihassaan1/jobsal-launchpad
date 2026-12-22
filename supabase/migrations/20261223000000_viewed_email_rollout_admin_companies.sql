-- Add the companies Ali manages himself to the rollout, after the four already queued,
-- largest first. Only applications made up to now are included.
INSERT INTO public.viewed_email_rollout (company_id, position, applied_before)
SELECT c.id, 4 + row_number() OVER (ORDER BY count(a.id) DESC, max(a.created_at) DESC), now()
FROM public.companies c
JOIN public.profiles p ON p.id = c.owner_id AND p.email = 'hasnitrg@gmail.com'
JOIN public.jobs j ON j.company_id = c.id
JOIN public.applications a ON a.job_id = j.id
GROUP BY c.id
ON CONFLICT (company_id) DO NOTHING;
