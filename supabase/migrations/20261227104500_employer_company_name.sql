-- Employers give a company name at signup; it names the company instead of the account holder.
create or replace function public.handle_employer_role_company()
returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare
  v_email text; v_full_name text; v_company text; v_name text;
begin
  if new.role <> 'employer' then return new; end if;
  if exists (select 1 from public.companies where owner_id = new.user_id) then return new; end if;

  select email, full_name into v_email, v_full_name from public.profiles where id = new.user_id;
  select nullif(btrim(raw_user_meta_data->>'company_name'), '') into v_company from auth.users where id = new.user_id;

  -- Accounts without a company name (job seekers who switch later) still start as a draft.
  v_name := coalesce(left(v_company, 120), coalesce(nullif(btrim(v_full_name), ''), split_part(coalesce(v_email, 'employer'), '@', 1)) || ' (Draft)');

  begin
    -- set_company_slug replaces the placeholder slug.
    insert into public.companies (name, slug, owner_id, email, is_verified)
    values (v_name, gen_random_uuid()::text, new.user_id, v_email, false);
  exception when others then
    raise log 'handle_employer_role_company failed for user %: %', new.user_id, sqlerrm;
  end;
  return new;
end $function$;
