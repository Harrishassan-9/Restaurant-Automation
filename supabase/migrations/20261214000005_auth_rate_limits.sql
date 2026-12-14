-- =============================================================================
-- 0005 · Rate limiting for restaurant email OTP
-- -----------------------------------------------------------------------------
-- We generate email codes with auth.admin.generateLink and deliver them
-- ourselves (branded email, or on-screen in demo mode), so Supabase's own
-- email rate limits no longer apply. This table records sends and failed
-- verifications so the server can throttle per email and per IP.
-- Service role only; rows older than a day are useless and can be purged.
-- =============================================================================

create table public.auth_otp_events (
  id          bigint generated always as identity primary key,
  email       extensions.citext not null,
  ip_address  inet,
  kind        text not null check (kind in ('send', 'verify_failed')),
  purpose     text not null check (purpose in ('register', 'login')),
  created_at  timestamptz not null default now()
);
create index auth_otp_events_email_idx on public.auth_otp_events (email, kind, created_at desc);
create index auth_otp_events_ip_idx on public.auth_otp_events (ip_address, kind, created_at desc);

alter table public.auth_otp_events enable row level security;
revoke all on public.auth_otp_events from anon, authenticated;
-- no policies → service role only

-- Membership list for the signed-in user (restaurant switcher, /app redirect).
create or replace function public.my_restaurants()
returns table (
  organization_id uuid,
  name text,
  slug text,
  role public.org_role,
  branch_id uuid,
  status public.org_status,
  onboarding_completed boolean,
  plan public.plan_tier
)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, o.name, o.slug::text, m.role, m.branch_id, o.status,
         o.onboarding_completed_at is not null, s.plan
  from public.organization_members m
  join public.organizations o on o.id = m.organization_id
  left join public.subscriptions s on s.organization_id = o.id
  where m.user_id = (select auth.uid())
  order by m.created_at;
$$;
revoke all on function public.my_restaurants from public, anon;
grant execute on function public.my_restaurants to authenticated;
