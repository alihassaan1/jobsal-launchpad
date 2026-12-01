-- Site banners: admin-managed image banners (with a link) or affiliate embed widgets,
-- shown in fixed placements across the site. Highest priority wins a placement;
-- banners with equal priority rotate.

create table if not exists public.site_banners (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null check (kind in ('image', 'embed')),
  placement text not null check (placement in ('home_top', 'jobs_list', 'job_detail_sidebar', 'blog_post')),
  image_url text,
  mobile_image_url text,
  link_url text check (link_url is null or link_url ~* '^https?://'),
  alt_text text,
  embed_code text,
  embed_height integer check (embed_height is null or embed_height between 50 and 1200),
  priority integer not null default 0,
  starts_at timestamptz,
  ends_at timestamptz,
  is_active boolean not null default true,
  show_sponsored_label boolean not null default true,
  impressions bigint not null default 0,
  clicks bigint not null default 0,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint site_banners_image_fields check (kind <> 'image' or (image_url is not null and link_url is not null)),
  constraint site_banners_embed_fields check (kind <> 'embed' or (embed_code is not null and length(embed_code) <= 20000)),
  constraint site_banners_dates check (starts_at is null or ends_at is null or ends_at > starts_at)
);

create index if not exists site_banners_live_idx on public.site_banners (placement, priority desc) where is_active;

alter table public.site_banners enable row level security;

-- Anyone can read banners that are switched on and inside their date window.
drop policy if exists "Live banners are public" on public.site_banners;
create policy "Live banners are public"
  on public.site_banners for select
  to anon, authenticated
  using (
    is_active
    and (starts_at is null or starts_at <= now())
    and (ends_at is null or ends_at > now())
  );

-- Admins manage everything.
drop policy if exists "Admins manage banners" on public.site_banners;
create policy "Admins manage banners"
  on public.site_banners for all
  to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

drop trigger if exists site_banners_updated_at on public.site_banners;
create trigger site_banners_updated_at
  before update on public.site_banners
  for each row execute function public.update_updated_at_column();

-- Counts a view or a click on a live banner. Visitors can't edit banners directly,
-- so this narrow function is the only way their browser can change the counters.
create or replace function public.track_banner_event(_banner_id uuid, _event text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if _event = 'impression' then
    update public.site_banners set impressions = impressions + 1
    where id = _banner_id and is_active;
  elsif _event = 'click' then
    update public.site_banners set clicks = clicks + 1
    where id = _banner_id and is_active;
  end if;
end;
$$;

revoke all on function public.track_banner_event(uuid, text) from public;
grant execute on function public.track_banner_event(uuid, text) to anon, authenticated;
