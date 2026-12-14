-- =============================================================================
-- 0001 · Tenancy foundation
-- -----------------------------------------------------------------------------
-- Multi-tenant model: shared schema, every tenant-owned row carries
-- `organization_id`, isolation enforced by Row Level Security.
--
--   organizations (tenant = restaurant brand)
--     ├── organization_members (user ↔ org, role, optional branch scope)
--     ├── invitations
--     ├── branches
--     └── subscriptions (1:1, plan + Stripe state)
--
-- Platform-level tables (no tenant): profiles, platform_admins, plans,
-- stripe_events, audit_logs (nullable organization_id).
--
-- Conventions
--   * Money is stored as bigint minor units (`*_minor`), currency on the org.
--   * Timestamps are timestamptz, UTC.
--   * Privileged helpers live in the `private` schema, which is NOT exposed
--     through the Data API.
--   * Every composite index used by RLS leads with organization_id.
-- =============================================================================

create extension if not exists citext with schema extensions;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Enums
-- -----------------------------------------------------------------------------
create type public.org_role as enum ('owner', 'manager', 'staff');
create type public.org_status as enum ('active', 'suspended', 'closed');
create type public.plan_tier as enum ('starter', 'growth', 'pro');
create type public.subscription_status as enum (
  'trialing', 'active', 'past_due', 'canceled', 'incomplete', 'unpaid'
);
create type public.pk_province as enum (
  'punjab', 'sindh', 'khyber_pakhtunkhwa', 'balochistan',
  'islamabad', 'gilgit_baltistan', 'azad_kashmir'
);

-- -----------------------------------------------------------------------------
-- Shared trigger: keep updated_at fresh
-- -----------------------------------------------------------------------------
create or replace function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- profiles · one row per auth user (restaurant owners, managers, staff, admins)
-- -----------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       extensions.citext not null,
  full_name   text check (char_length(full_name) <= 120),
  phone       text check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index profiles_email_key on public.profiles (email);

create trigger profiles_touch before update on public.profiles
  for each row execute function private.touch_updated_at();

-- Create the profile when Supabase Auth creates the user.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    new.email,
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- -----------------------------------------------------------------------------
-- platform_admins · internal team (access to /admin)
-- -----------------------------------------------------------------------------
create table public.platform_admins (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  note        text
);

-- -----------------------------------------------------------------------------
-- plans · single source of truth for pricing and limits (read by app + DB)
-- -----------------------------------------------------------------------------
create table public.plans (
  tier                     public.plan_tier primary key,
  name                     text not null,
  tagline                  text not null,
  price_minor              bigint not null check (price_minor >= 0), -- per branch / month
  currency                 char(3) not null default 'PKR',
  max_branches             int,              -- null = unlimited
  max_loyalty_members      int,              -- null = unlimited
  max_staff_seats          int,              -- null = unlimited
  features                 jsonb not null default '{}'::jsonb,
  stripe_price_id          text,             -- filled per environment
  sort_order               smallint not null default 0,
  is_public                boolean not null default true,
  updated_at               timestamptz not null default now()
);

create trigger plans_touch before update on public.plans
  for each row execute function private.touch_updated_at();

insert into public.plans
  (tier, name, tagline, price_minor, max_branches, max_loyalty_members, max_staff_seats, features, sort_order)
values
  ('starter', 'Starter', 'Launch a digital stamp card for one branch.',
    0, 1, 100, 2,
    '{"whatsapp_automations": false, "winback": false, "customer_export": false, "advanced_analytics": false, "multi_branch": false, "review_booster": false}',
    1),
  ('growth', 'Growth', 'Bring regulars back automatically on WhatsApp.',
    499900, 1, null, 5,
    '{"whatsapp_automations": true, "winback": true, "customer_export": true, "advanced_analytics": true, "multi_branch": false, "review_booster": true}',
    2),
  ('pro', 'Pro', 'Run every branch from one dashboard.',
    899900, null, null, null,
    '{"whatsapp_automations": true, "winback": true, "customer_export": true, "advanced_analytics": true, "multi_branch": true, "review_booster": true}',
    3);

-- -----------------------------------------------------------------------------
-- organizations · the tenant (a restaurant brand)
-- -----------------------------------------------------------------------------
create table public.organizations (
  id                       uuid primary key default gen_random_uuid(),
  name                     text not null check (char_length(name) between 2 and 80),
  slug                     extensions.citext not null unique
                             check (slug ~ '^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$'),
  phone                    text check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  city                     text,
  country_code             char(2) not null default 'PK',
  currency                 char(3) not null default 'PKR',
  timezone                 text not null default 'Asia/Karachi',
  brand_color              text not null default '#E8590C' check (brand_color ~ '^#[0-9A-Fa-f]{6}$'),
  logo_path                text,
  status                   public.org_status not null default 'active',
  onboarding_completed_at  timestamptz,
  created_by               uuid references auth.users (id) on delete set null,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now()
);
create index organizations_created_at_idx on public.organizations (created_at desc);
create index organizations_status_idx on public.organizations (status);

create trigger organizations_touch before update on public.organizations
  for each row execute function private.touch_updated_at();

-- -----------------------------------------------------------------------------
-- branches · physical locations of a brand
-- -----------------------------------------------------------------------------
create table public.branches (
  id                 uuid primary key default gen_random_uuid(),
  organization_id    uuid not null references public.organizations (id) on delete cascade,
  name               text not null check (char_length(name) between 2 and 80),
  -- Public, unguessable code printed in the branch QR: /r/{public_code}
  public_code        text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 10),
  address            text,
  city               text,
  province           public.pk_province,
  latitude           double precision check (latitude between -90 and 90),
  longitude          double precision check (longitude between -180 and 180),
  google_maps_url    text,
  is_active          boolean not null default true,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (organization_id, id)  -- lets child tables FK on (org, branch) pairs
);
create index branches_org_idx on public.branches (organization_id, created_at);

create trigger branches_touch before update on public.branches
  for each row execute function private.touch_updated_at();

-- -----------------------------------------------------------------------------
-- organization_members · who can sign in to which restaurant, with what role
--   branch_id null  → all branches (owners always null)
--   branch_id set   → scoped to one branch (managers / staff)
-- -----------------------------------------------------------------------------
create table public.organization_members (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  user_id          uuid not null references auth.users (id) on delete cascade,
  role             public.org_role not null,
  branch_id        uuid,
  invited_by       uuid references auth.users (id) on delete set null,
  created_at       timestamptz not null default now(),
  unique (organization_id, user_id),
  foreign key (organization_id, branch_id)
    references public.branches (organization_id, id) on delete cascade,
  constraint owners_span_all_branches check (role <> 'owner' or branch_id is null)
);
create index organization_members_user_idx on public.organization_members (user_id);

-- -----------------------------------------------------------------------------
-- invitations · owner/manager invites staff by email (accepted via OTP login)
-- -----------------------------------------------------------------------------
create table public.invitations (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  email            extensions.citext not null,
  role             public.org_role not null check (role <> 'owner'),
  branch_id        uuid,
  token_hash       text not null unique,      -- sha256 of the emailed token
  invited_by       uuid references auth.users (id) on delete set null,
  expires_at       timestamptz not null default now() + interval '7 days',
  accepted_at      timestamptz,
  revoked_at       timestamptz,
  created_at       timestamptz not null default now(),
  foreign key (organization_id, branch_id)
    references public.branches (organization_id, id) on delete cascade
);
create unique index invitations_open_unique
  on public.invitations (organization_id, email)
  where accepted_at is null and revoked_at is null;

-- -----------------------------------------------------------------------------
-- subscriptions · exactly one per organization, mirrors Stripe
-- -----------------------------------------------------------------------------
create table public.subscriptions (
  organization_id          uuid primary key references public.organizations (id) on delete cascade,
  plan                     public.plan_tier not null default 'starter' references public.plans (tier),
  status                   public.subscription_status not null default 'active',
  branch_quantity          int not null default 1 check (branch_quantity >= 1),
  stripe_customer_id       text unique,
  stripe_subscription_id   text unique,
  current_period_end       timestamptz,
  cancel_at_period_end     boolean not null default false,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now()
);
create index subscriptions_plan_idx on public.subscriptions (plan, status);

create trigger subscriptions_touch before update on public.subscriptions
  for each row execute function private.touch_updated_at();

-- Stripe webhook idempotency: each event id is processed once.
create table public.stripe_events (
  id            text primary key,
  type          text not null,
  received_at   timestamptz not null default now(),
  processed_at  timestamptz,
  error         text
);

-- -----------------------------------------------------------------------------
-- audit_logs · append-only record of sensitive actions (PRD BR-03, NFR-12)
-- Candidate for monthly range partitioning once it passes ~50M rows.
-- -----------------------------------------------------------------------------
create table public.audit_logs (
  id               bigint generated always as identity primary key,
  organization_id  uuid references public.organizations (id) on delete cascade,
  actor_user_id    uuid references auth.users (id) on delete set null,
  actor_type       text not null check (actor_type in ('user', 'platform_admin', 'system', 'diner')),
  action           text not null,            -- e.g. 'loyalty.program.updated'
  entity_type      text,
  entity_id        text,
  old_values       jsonb,
  new_values       jsonb,
  metadata         jsonb not null default '{}'::jsonb,
  created_at       timestamptz not null default now()
);
create index audit_logs_org_created_idx on public.audit_logs (organization_id, created_at desc);
create index audit_logs_actor_idx on public.audit_logs (actor_user_id, created_at desc);

-- =============================================================================
-- Authorization helpers (SECURITY DEFINER so RLS policies can call them
-- without recursive RLS evaluation on organization_members).
-- Wrapped as (select ...) inside policies so Postgres caches per statement.
-- =============================================================================
create or replace function private.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.platform_admins where user_id = (select auth.uid())
  );
$$;

create or replace function private.org_role(p_org uuid)
returns public.org_role
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.organization_members
  where organization_id = p_org and user_id = (select auth.uid());
$$;

create or replace function private.is_org_member(p_org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.organization_members
    where organization_id = p_org and user_id = (select auth.uid())
  );
$$;

create or replace function private.has_org_role(p_org uuid, p_roles public.org_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.organization_members
    where organization_id = p_org
      and user_id = (select auth.uid())
      and role = any (p_roles)
  );
$$;

-- True when the user can act on this branch (all-branch members or scoped to it).
create or replace function private.can_access_branch(p_org uuid, p_branch uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.organization_members
    where organization_id = p_org
      and user_id = (select auth.uid())
      and (branch_id is null or branch_id = p_branch)
  );
$$;

create or replace function private.shares_org_with(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_members me
    join public.organization_members them
      on them.organization_id = me.organization_id
    where me.user_id = (select auth.uid()) and them.user_id = p_user
  );
$$;

revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated, service_role;

-- Writes an audit entry. Called from other SECURITY DEFINER functions.
create or replace function private.write_audit(
  p_org uuid,
  p_action text,
  p_entity_type text,
  p_entity_id text,
  p_old jsonb default null,
  p_new jsonb default null,
  p_metadata jsonb default '{}'::jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.audit_logs
    (organization_id, actor_user_id, actor_type, action, entity_type, entity_id, old_values, new_values, metadata)
  values
    (p_org, (select auth.uid()),
     case when (select auth.uid()) is null then 'system' else 'user' end,
     p_action, p_entity_type, p_entity_id, p_old, p_new, coalesce(p_metadata, '{}'::jsonb));
$$;
revoke all on function private.write_audit from public, anon, authenticated;

-- =============================================================================
-- RPC: register a restaurant (called right after the owner verifies their OTP)
-- Creates org + owner membership + first branch + Starter subscription in one
-- transaction, so a tenant can never exist half-created.
-- =============================================================================
create or replace function public.register_restaurant(
  p_name text,
  p_city text,
  p_phone text,
  p_province public.pk_province default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user  uuid := (select auth.uid());
  v_org   uuid;
  v_base  text;
  v_slug  text;
  v_try   int := 0;
begin
  if v_user is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  -- One owned restaurant per account in self-serve; more via admin/support.
  if exists (
    select 1 from public.organization_members
    where user_id = v_user and role = 'owner'
  ) then
    raise exception 'This account already owns a restaurant' using errcode = 'P0001', hint = 'already_owner';
  end if;

  v_base := trim(both '-' from regexp_replace(lower(trim(p_name)), '[^a-z0-9]+', '-', 'g'));
  v_base := left(coalesce(nullif(v_base, ''), 'restaurant'), 40);
  v_slug := v_base;

  while exists (select 1 from public.organizations where slug = v_slug) loop
    v_try := v_try + 1;
    v_slug := left(v_base, 40) || '-' || substr(md5(random()::text), 1, 4);
    if v_try > 10 then
      raise exception 'Could not allocate a unique slug';
    end if;
  end loop;

  insert into public.organizations (name, slug, phone, city, created_by)
  values (trim(p_name), v_slug, p_phone, nullif(trim(p_city), ''), v_user)
  returning id into v_org;

  insert into public.organization_members (organization_id, user_id, role)
  values (v_org, v_user, 'owner');

  insert into public.branches (organization_id, name, city, province)
  values (v_org, trim(p_name) || coalesce(' · ' || nullif(trim(p_city), ''), ''), nullif(trim(p_city), ''), p_province);

  insert into public.subscriptions (organization_id, plan, status)
  values (v_org, 'starter', 'active');

  perform private.write_audit(v_org, 'organization.registered', 'organization', v_org::text,
    null, jsonb_build_object('name', p_name, 'city', p_city));

  return v_org;
end;
$$;
revoke all on function public.register_restaurant from public, anon;
grant execute on function public.register_restaurant to authenticated;

-- =============================================================================
-- Row Level Security
-- Default posture: RLS on everywhere, anon gets nothing on tenant data.
-- Multi-step writes go through SECURITY DEFINER RPCs; service-role-only
-- tables have RLS enabled with no policies.
-- =============================================================================
alter table public.profiles             enable row level security;
alter table public.platform_admins      enable row level security;
alter table public.plans                enable row level security;
alter table public.organizations        enable row level security;
alter table public.branches             enable row level security;
alter table public.organization_members enable row level security;
alter table public.invitations          enable row level security;
alter table public.subscriptions        enable row level security;
alter table public.stripe_events        enable row level security;
alter table public.audit_logs           enable row level security;

revoke all on
  public.profiles, public.platform_admins, public.organizations, public.branches,
  public.organization_members, public.invitations, public.subscriptions,
  public.stripe_events, public.audit_logs
from anon;

-- profiles
create policy "profiles: read self and teammates" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select private.shares_org_with(id)));
create policy "profiles: update self" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- plans: public pricing page reads them
create policy "plans: readable by everyone" on public.plans
  for select to anon, authenticated using (is_public);

-- organizations
create policy "organizations: members read" on public.organizations
  for select to authenticated
  using ((select private.is_org_member(id)));
create policy "organizations: owners update" on public.organizations
  for update to authenticated
  using ((select private.has_org_role(id, array['owner']::public.org_role[])))
  with check ((select private.has_org_role(id, array['owner']::public.org_role[])));

-- branches
create policy "branches: members read" on public.branches
  for select to authenticated
  using ((select private.is_org_member(organization_id)));
create policy "branches: owners insert" on public.branches
  for insert to authenticated
  with check ((select private.has_org_role(organization_id, array['owner']::public.org_role[])));
create policy "branches: owners and branch managers update" on public.branches
  for update to authenticated
  using (
    (select private.has_org_role(organization_id, array['owner']::public.org_role[]))
    or ((select private.has_org_role(organization_id, array['manager']::public.org_role[]))
        and (select private.can_access_branch(organization_id, id)))
  )
  with check ((select private.is_org_member(organization_id)));

-- organization_members: read-only from the client; changes go through server actions
create policy "members: read own org" on public.organization_members
  for select to authenticated
  using ((select private.is_org_member(organization_id)));

-- invitations
create policy "invitations: owners and managers read" on public.invitations
  for select to authenticated
  using ((select private.has_org_role(organization_id, array['owner', 'manager']::public.org_role[])));

-- subscriptions: members read, writes only by the Stripe webhook (service role)
create policy "subscriptions: members read" on public.subscriptions
  for select to authenticated
  using ((select private.is_org_member(organization_id)));

-- audit logs: owners and managers read
create policy "audit_logs: owners and managers read" on public.audit_logs
  for select to authenticated
  using (
    organization_id is not null
    and (select private.has_org_role(organization_id, array['owner', 'manager']::public.org_role[]))
  );

-- platform_admins, stripe_events: no policies → service role only.
