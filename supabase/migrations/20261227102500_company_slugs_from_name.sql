-- Company URLs come from the company name, never the account holder's name.
create table public.company_slug_redirects (
  old_slug text primary key,
  company_id uuid not null references public.companies(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.company_slug_redirects enable row level security;
create policy "Old company links are public" on public.company_slug_redirects for select using (true);
grant select on public.company_slug_redirects to anon, authenticated;
revoke insert, update, delete on public.company_slug_redirects from anon, authenticated;

create or replace function public.company_slug_for(p_name text, p_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare base text; candidate text; n int := 1;
begin
  base := translate(lower(coalesce(p_name, '')), 'ëçáàâäãéèêíìîïóòôöõúùûüñšžčćđ', 'ecaaaaaeeeiiiiooooouuuunszccd');
  base := trim(both '-' from regexp_replace(left(regexp_replace(base, '[^a-z0-9]+', '-', 'g'), 60), '-+', '-', 'g'));
  if base = '' then base := 'company-' || substr(replace(p_id::text, '-', ''), 1, 6); end if;
  candidate := base;
  while exists (select 1 from companies where slug = candidate and id <> p_id)
     or exists (select 1 from company_slug_redirects where old_slug = candidate and company_id <> p_id) loop
    n := n + 1; candidate := base || '-' || n;
  end loop;
  return candidate;
end $$;
revoke execute on function public.company_slug_for(text, uuid) from public, anon, authenticated;

create or replace function public.set_company_slug()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    -- Drafts are placeholders named after the person, so their URL stays anonymous.
    if new.name ilike '%(Draft)' then
      new.slug := 'company-' || substr(replace(new.id::text, '-', ''), 1, 8);
    else
      new.slug := company_slug_for(new.name, new.id);
    end if;
  elsif old.name ilike '%(Draft)' and new.name not ilike '%(Draft)' then
    new.slug := company_slug_for(new.name, new.id);
  end if;
  return new;
end $$;
revoke execute on function public.set_company_slug() from public, anon, authenticated;
create trigger set_company_slug before insert or update of name on public.companies
  for each row execute function public.set_company_slug();

-- Existing named companies whose URL does not start with their own name (old links keep working).
do $$
declare c record; s text;
begin
  for c in
    select id, name, slug from public.companies
    where not is_hidden and name not ilike '%(Draft)'
      and split_part(slug, '-', 1) <> split_part(public.company_slug_for(name, id), '-', 1)
  loop
    s := public.company_slug_for(c.name, c.id);
    insert into public.company_slug_redirects (old_slug, company_id) values (c.slug, c.id);
    update public.companies set slug = s where id = c.id;
  end loop;
end $$;
