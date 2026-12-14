-- =============================================================================
-- 0009 · Contact & support messages from the public site
-- -----------------------------------------------------------------------------
-- Written by a server action with the service role (rate limited by IP),
-- read and resolved by platform admins in /admin.
-- =============================================================================

create table public.contact_messages (
  id            uuid primary key default gen_random_uuid(),
  kind          text not null check (kind in ('sales', 'support')),
  name          text not null check (char_length(name) between 2 and 120),
  email         extensions.citext not null,
  phone         text,
  restaurant    text check (char_length(restaurant) <= 120),
  topic         text check (char_length(topic) <= 60),
  message       text not null check (char_length(message) between 10 and 4000),
  ip_address    inet,
  status        text not null default 'open' check (status in ('open', 'resolved')),
  resolved_at   timestamptz,
  resolved_by   uuid references auth.users (id) on delete set null,
  created_at    timestamptz not null default now()
);
create index contact_messages_status_idx on public.contact_messages (status, created_at desc);
create index contact_messages_ip_idx on public.contact_messages (ip_address, created_at desc);

alter table public.contact_messages enable row level security;
revoke all on public.contact_messages from anon, authenticated;
-- no policies → service role only
