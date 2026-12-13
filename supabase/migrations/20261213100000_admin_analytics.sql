-- Admin Analytics page: real trends for a period, in one admin-only call.
CREATE OR REPLACE FUNCTION public.admin_analytics(_days int)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  d int := greatest(7, least(coalesce(_days, 90), 730));
  since timestamptz := now() - make_interval(days => d);
  prev timestamptz := now() - make_interval(days => 2 * d);
  result jsonb;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admin access required'; END IF;

  WITH roles AS (
    SELECT p.id, p.created_at,
      CASE WHEN EXISTS (SELECT 1 FROM user_roles r WHERE r.user_id = p.id AND r.role = 'employer') THEN 'employer' ELSE 'seeker' END AS kind
    FROM profiles p
    WHERE p.created_at >= prev
      AND NOT EXISTS (SELECT 1 FROM user_roles r WHERE r.user_id = p.id AND r.role = 'admin')
  )
  SELECT jsonb_build_object(
    'days', d,
    'views_since', (SELECT min(created_at) FROM page_view_receipts),
    'totals', jsonb_build_object(
      'job_views', (SELECT count(*) FROM page_view_receipts WHERE content_type = 'job' AND created_at >= since),
      'job_views_prev', (SELECT count(*) FROM page_view_receipts WHERE content_type = 'job' AND created_at >= prev AND created_at < since),
      'seekers', (SELECT count(*) FROM roles WHERE kind = 'seeker' AND created_at >= since),
      'seekers_prev', (SELECT count(*) FROM roles WHERE kind = 'seeker' AND created_at < since),
      'employers', (SELECT count(*) FROM roles WHERE kind = 'employer' AND created_at >= since),
      'jobs', (SELECT count(*) FROM jobs WHERE created_at >= since),
      'jobs_prev', (SELECT count(*) FROM jobs WHERE created_at >= prev AND created_at < since),
      'applications', (SELECT count(*) FROM applications WHERE created_at >= since),
      'applications_prev', (SELECT count(*) FROM applications WHERE created_at >= prev AND created_at < since),
      'job_viewers', (SELECT count(DISTINCT visitor_hash) FROM page_view_receipts WHERE content_type = 'job' AND created_at >= since),
      'applicants', (SELECT count(DISTINCT applicant_id) FROM applications WHERE created_at >= since)
    ),
    'signups', coalesce((
      SELECT jsonb_agg(jsonb_build_object('week', w, 'seekers', s, 'employers', e) ORDER BY w)
      FROM (
        SELECT date_trunc(CASE WHEN d > 120 THEN 'month' ELSE 'week' END, created_at)::date AS w,
          count(*) FILTER (WHERE kind = 'seeker') AS s, count(*) FILTER (WHERE kind = 'employer') AS e
        FROM roles WHERE created_at >= since GROUP BY 1
      ) x), '[]'::jsonb),
    'by_field', coalesce((
      SELECT jsonb_agg(jsonb_build_object('name', c, 'n', n) ORDER BY n DESC)
      FROM (SELECT coalesce(nullif(j.category, ''), 'Other') AS c, count(*) AS n
            FROM applications a JOIN jobs j ON j.id = a.job_id WHERE a.created_at >= since
            GROUP BY 1 ORDER BY 2 DESC LIMIT 8) x), '[]'::jsonb),
    'by_city', coalesce((
      SELECT jsonb_agg(jsonb_build_object('name', c, 'n', n) ORDER BY n DESC)
      FROM (SELECT coalesce(nullif(trim(split_part(location, ',', 1)), ''), 'Not set') AS c, count(*) AS n
            FROM jobs WHERE created_at >= since GROUP BY 1 ORDER BY 2 DESC LIMIT 8) x), '[]'::jsonb),
    'top_pages', coalesce((
      SELECT jsonb_agg(jsonb_build_object('type', t, 'id', cid, 'title', title, 'slug', slug, 'n', n) ORDER BY n DESC)
      FROM (
        SELECT v.content_type AS t, v.content_id AS cid, count(*) AS n,
          coalesce(j.title, c.name, 'Removed') AS title, coalesce(j.slug, c.slug) AS slug
        FROM page_view_receipts v
        LEFT JOIN jobs j ON v.content_type = 'job' AND j.id = v.content_id
        LEFT JOIN companies c ON v.content_type = 'company' AND c.id = v.content_id
        WHERE v.created_at >= since
        GROUP BY 1, 2, 4, 5 ORDER BY 3 DESC LIMIT 6) x), '[]'::jsonb)
  ) INTO result;
  RETURN result;
END $$;
REVOKE EXECUTE ON FUNCTION public.admin_analytics(int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_analytics(int) TO authenticated;
