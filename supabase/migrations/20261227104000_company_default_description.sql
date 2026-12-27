-- New companies start with a description that carries their own name.
create or replace function public.company_default_description(p_name text)
returns text language sql immutable set search_path = public as $$
  select btrim(p_name) || ' publikon vende pune dhe mundësi karriere në Jobs.al. Shikoni punët te ' || btrim(p_name) || ', njihuni me kompaninë dhe aplikoni online.'
$$;

create or replace function public.set_company_default_description()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.name ilike '%(Draft)' then return new; end if;
  if tg_op = 'INSERT' then
    if coalesce(btrim(new.description), '') = '' then new.description := company_default_description(new.name); end if;
  elsif old.name ilike '%(Draft)' and coalesce(btrim(new.description), '') = '' then
    new.description := company_default_description(new.name);
  elsif new.name is distinct from old.name and new.description = company_default_description(old.name) then
    new.description := company_default_description(new.name);
  end if;
  return new;
end $$;

create trigger set_company_default_description before insert or update of name, description on public.companies
  for each row execute function public.set_company_default_description();
