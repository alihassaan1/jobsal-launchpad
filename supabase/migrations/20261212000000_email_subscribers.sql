-- Newsletter / job-alert subscribers, double opt-in.
create table if not exists public.email_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  field text,
  city text,
  language text not null default 'sq',
  source text not null default 'job_alert',
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'unsubscribed')),
  confirm_token uuid not null default gen_random_uuid(),
  unsubscribe_token uuid not null default gen_random_uuid(),
  confirmed_at timestamptz,
  unsubscribed_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index if not exists email_subscribers_email_key on public.email_subscribers (lower(email));
create index if not exists email_subscribers_status_idx on public.email_subscribers (status);

alter table public.email_subscribers enable row level security;

-- No public read or write policy: all access goes through the service-role
-- `subscribe` edge function, matching the rest of the site's write path.
drop policy if exists "service role only" on public.email_subscribers;
create policy "service role only" on public.email_subscribers
  for all
  using (false)
  with check (false);
