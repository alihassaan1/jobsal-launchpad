-- Lookup used by the auth-email function (service role only): does an account exist
-- for this email, is it confirmed, and when was the last auth email sent.
CREATE OR REPLACE FUNCTION public.auth_user_email_status(p_email text)
 RETURNS TABLE(user_id uuid, confirmed boolean, app_meta jsonb)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select u.id, u.email_confirmed_at is not null, u.raw_app_meta_data
  from auth.users u
  where lower(u.email) = lower(p_email)
  limit 1
$function$;
REVOKE EXECUTE ON FUNCTION public.auth_user_email_status(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.auth_user_email_status(text) TO service_role;
