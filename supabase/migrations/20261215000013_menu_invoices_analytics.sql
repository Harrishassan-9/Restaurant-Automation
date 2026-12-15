-- =============================================================================
-- 0013 · Menu, invoices, analytics
-- -----------------------------------------------------------------------------
--   menu_categories / menu_items   the restaurant's menu, with item photos in
--                                  the public `menu-images` storage bucket
--   invoices                       Stripe invoices mirrored by the webhook:
--                                  revenue analytics + PDF downloads
--   restaurant_daily_stats         owner dashboard charts (org-local days)
--   admin_daily_stats / admin_revenue_monthly / admin_users
--                                  platform admin analytics and user management
--   admin_restaurants              now carries point of contact + performance
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Menu
-- -----------------------------------------------------------------------------
create table public.menu_categories (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  name             text not null check (char_length(name) between 2 and 60),
  description      text check (char_length(description) <= 200),
  sort_order       int not null default 0,
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (organization_id, id)
);
create index menu_categories_org_idx on public.menu_categories (organization_id, sort_order, created_at);

create table public.menu_items (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  category_id      uuid not null,
  name             text not null check (char_length(name) between 2 and 80),
  description      text check (char_length(description) <= 300),
  price_minor      bigint not null check (price_minor >= 0 and price_minor <= 100000000),
  image_path       text,
  tags             text[] not null default '{}' check (cardinality(tags) <= 8),
  is_available     boolean not null default true,
  is_featured      boolean not null default false,
  sort_order       int not null default 0,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  foreign key (organization_id, category_id)
    references public.menu_categories (organization_id, id) on delete cascade
);
create index menu_items_org_category_idx on public.menu_items (organization_id, category_id, sort_order, created_at);

create trigger menu_categories_touch before update on public.menu_categories
  for each row execute function private.touch_updated_at();
create trigger menu_items_touch before update on public.menu_items
  for each row execute function private.touch_updated_at();

alter table public.menu_categories enable row level security;
alter table public.menu_items enable row level security;
revoke all on public.menu_categories, public.menu_items from anon;

create policy "menu_categories: members read" on public.menu_categories
  for select to authenticated using ((select private.is_org_member(organization_id)));
create policy "menu_categories: owners and managers write" on public.menu_categories
  for all to authenticated
  using ((select private.has_org_role(organization_id, array['owner', 'manager']::public.org_role[])))
  with check ((select private.has_org_role(organization_id, array['owner', 'manager']::public.org_role[])));

create policy "menu_items: members read" on public.menu_items
  for select to authenticated using ((select private.is_org_member(organization_id)));
create policy "menu_items: owners and managers write" on public.menu_items
  for all to authenticated
  using ((select private.has_org_role(organization_id, array['owner', 'manager']::public.org_role[])))
  with check ((select private.has_org_role(organization_id, array['owner', 'manager']::public.org_role[])));

-- Item photos: public read (shown to guests), writes only by our server after
-- the role check (service role), so no storage policies for users.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('menu-images', 'menu-images', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- -----------------------------------------------------------------------------
-- Invoices (written by the Stripe webhook with the service role)
-- -----------------------------------------------------------------------------
create table public.invoices (
  id                   text primary key,               -- Stripe invoice id
  organization_id      uuid not null references public.organizations (id) on delete cascade,
  number               text,
  status               text not null,                   -- draft | open | paid | void | uncollectible
  amount_due_minor     bigint not null default 0,
  amount_paid_minor    bigint not null default 0,
  currency             char(3) not null,
  period_start         timestamptz,
  period_end           timestamptz,
  paid_at              timestamptz,
  hosted_invoice_url   text,
  invoice_pdf          text,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create index invoices_org_created_idx on public.invoices (organization_id, created_at desc);
create index invoices_paid_idx on public.invoices (paid_at) where status = 'paid';

create trigger invoices_touch before update on public.invoices
  for each row execute function private.touch_updated_at();

alter table public.invoices enable row level security;
revoke all on public.invoices from anon;
create policy "invoices: owners read" on public.invoices
  for select to authenticated
  using ((select private.has_org_role(organization_id, array['owner']::public.org_role[])));

-- -----------------------------------------------------------------------------
-- Owner analytics
-- -----------------------------------------------------------------------------
create or replace function public.restaurant_daily_stats(p_org uuid, p_days int default 30)
returns table (
  day date,
  visits int,
  stamped int,
  new_members int,
  returning_guests int,
  spend_minor bigint,
  rewards_unlocked int,
  rewards_redeemed int
)
language sql
stable
security definer
set search_path = ''
as $$
  with o as (
    select timezone from public.organizations where id = p_org and private.is_org_member(p_org)
  ),
  days as (
    select d::date as day
    from o, generate_series(
      (now() at time zone o.timezone)::date - (least(greatest(p_days, 7), 365) - 1),
      (now() at time zone o.timezone)::date, interval '1 day') d
  ),
  v as (
    select v.business_date as day,
           count(*)::int as visits,
           count(*) filter (where v.result = 'counted')::int as stamped,
           count(distinct v.customer_id) filter (where c.created_at < v.business_date::timestamp at time zone o.timezone)::int as returning_guests,
           sum(v.bill_amount_minor)::bigint as spend_minor
    from public.visits v
    join public.customers c on c.id = v.customer_id
    cross join o
    where v.organization_id = p_org and v.voided_at is null
      and v.business_date >= (select min(day) from days)
    group by v.business_date
  ),
  m as (
    select (c.created_at at time zone o.timezone)::date as day, count(*)::int as n
    from public.customers c, o
    where c.organization_id = p_org and c.created_at >= now() - make_interval(days => least(greatest(p_days, 7), 365) + 1)
    group by 1
  ),
  ru as (
    select (r.unlocked_at at time zone o.timezone)::date as day, count(*)::int as n
    from public.rewards r, o
    where r.organization_id = p_org and r.unlocked_at >= now() - make_interval(days => least(greatest(p_days, 7), 365) + 1)
    group by 1
  ),
  rr as (
    select (r.redeemed_at at time zone o.timezone)::date as day, count(*)::int as n
    from public.rewards r, o
    where r.organization_id = p_org and r.status = 'redeemed'
      and r.redeemed_at >= now() - make_interval(days => least(greatest(p_days, 7), 365) + 1)
    group by 1
  )
  select d.day,
         coalesce(v.visits, 0), coalesce(v.stamped, 0), coalesce(m.n, 0), coalesce(v.returning_guests, 0),
         coalesce(v.spend_minor, 0), coalesce(ru.n, 0), coalesce(rr.n, 0)
  from days d
  left join v on v.day = d.day
  left join m on m.day = d.day
  left join ru on ru.day = d.day
  left join rr on rr.day = d.day
  order by d.day;
$$;

-- -----------------------------------------------------------------------------
-- Platform admin analytics (service role only)
-- -----------------------------------------------------------------------------
create or replace function public.admin_daily_stats(p_days int default 30)
returns table (day date, new_restaurants int, new_guests int, visits int, rewards int)
language sql
stable
security definer
set search_path = ''
as $$
  with days as (
    select d::date as day
    from generate_series((now() at time zone 'Asia/Karachi')::date - (least(greatest(p_days, 7), 365) - 1),
                         (now() at time zone 'Asia/Karachi')::date, interval '1 day') d
  ),
  since as (select (min(day)::timestamp at time zone 'Asia/Karachi') as t from days)
  select d.day,
    coalesce((select count(*) from public.organizations o, since where o.created_at >= since.t
              and (o.created_at at time zone 'Asia/Karachi')::date = d.day), 0)::int,
    coalesce((select count(*) from public.customers c, since where c.created_at >= since.t
              and (c.created_at at time zone 'Asia/Karachi')::date = d.day), 0)::int,
    coalesce((select count(*) from public.visits v, since where v.created_at >= since.t and v.voided_at is null
              and (v.created_at at time zone 'Asia/Karachi')::date = d.day), 0)::int,
    coalesce((select count(*) from public.rewards r, since where r.unlocked_at >= since.t
              and (r.unlocked_at at time zone 'Asia/Karachi')::date = d.day), 0)::int
  from days d
  order by d.day;
$$;

-- Collected revenue per month (paid Stripe invoices) and paying restaurants.
create or replace function public.admin_revenue_monthly(p_months int default 12)
returns table (month date, revenue_minor bigint, invoices int, paying_restaurants int)
language sql
stable
security definer
set search_path = ''
as $$
  with months as (
    select date_trunc('month', m)::date as month
    from generate_series(date_trunc('month', now()) - make_interval(months => least(greatest(p_months, 3), 36) - 1),
                         date_trunc('month', now()), interval '1 month') m
  )
  select m.month,
         coalesce(sum(i.amount_paid_minor), 0)::bigint,
         count(i.id)::int,
         count(distinct i.organization_id)::int
  from months m
  left join public.invoices i
    on i.status = 'paid' and date_trunc('month', i.paid_at)::date = m.month
  group by m.month
  order by m.month;
$$;

create or replace function public.admin_users(p_search text default null, p_limit int default 50, p_offset int default 0)
returns table (
  id uuid,
  email text,
  full_name text,
  phone text,
  created_at timestamptz,
  last_sign_in_at timestamptz,
  banned_until timestamptz,
  is_platform_admin boolean,
  restaurants jsonb,
  total_count bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.email::text, p.full_name, p.phone, p.created_at, u.last_sign_in_at, u.banned_until,
         exists (select 1 from public.platform_admins a where a.user_id = p.id),
         coalesce((
           select jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name, 'slug', o.slug, 'role', m.role) order by m.created_at)
           from public.organization_members m join public.organizations o on o.id = m.organization_id
           where m.user_id = p.id
         ), '[]'::jsonb),
         count(*) over ()
  from public.profiles p
  join auth.users u on u.id = p.id
  where p_search is null
     or p.email::text ilike '%' || p_search || '%'
     or p.full_name ilike '%' || p_search || '%'
  order by p.created_at desc
  limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0);
$$;

-- Restaurants list with point of contact and performance (replaces 0011's).
drop function if exists public.admin_restaurants(text, int, int);
create function public.admin_restaurants(
  p_search text default null,
  p_limit int default 50,
  p_offset int default 0,
  p_plan public.plan_tier default null
)
returns table (
  id uuid,
  name text,
  slug text,
  city text,
  phone text,
  status public.org_status,
  plan public.plan_tier,
  subscription_status public.subscription_status,
  current_period_end timestamptz,
  members bigint,
  visits_30d bigint,
  rewards_30d bigint,
  branches bigint,
  team bigint,
  revenue_minor bigint,
  owner_name text,
  owner_email text,
  owner_phone text,
  last_visit_at timestamptz,
  onboarding_completed boolean,
  created_at timestamptz,
  total_count bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with filtered as (
    select o.*
    from public.organizations o
    left join public.subscriptions s on s.organization_id = o.id
    where (p_search is null
       or o.name ilike '%' || p_search || '%'
       or o.slug::text ilike '%' || p_search || '%'
       or o.city ilike '%' || p_search || '%')
      and (p_plan is null or s.plan = p_plan)
  ),
  owner as (
    select distinct on (m.organization_id) m.organization_id, p.full_name, p.email::text as email, p.phone
    from public.organization_members m join public.profiles p on p.id = m.user_id
    where m.role = 'owner'
    order by m.organization_id, m.created_at
  )
  select
    o.id, o.name, o.slug::text, o.city, o.phone, o.status, s.plan, s.status, s.current_period_end,
    (select count(*) from public.customers c where c.organization_id = o.id),
    (select count(*) from public.visits v where v.organization_id = o.id and v.created_at > now() - interval '30 days' and v.voided_at is null),
    (select count(*) from public.rewards r where r.organization_id = o.id and r.unlocked_at > now() - interval '30 days'),
    (select count(*) from public.branches b where b.organization_id = o.id and b.is_active),
    (select count(*) from public.organization_members m where m.organization_id = o.id),
    (select coalesce(sum(i.amount_paid_minor), 0) from public.invoices i where i.organization_id = o.id and i.status = 'paid'),
    ow.full_name, ow.email, ow.phone,
    (select max(c.last_visit_at) from public.customers c where c.organization_id = o.id),
    o.onboarding_completed_at is not null,
    o.created_at,
    count(*) over ()
  from filtered o
  left join public.subscriptions s on s.organization_id = o.id
  left join owner ow on ow.organization_id = o.id
  order by o.created_at desc
  limit least(greatest(p_limit, 1), 1000) offset greatest(p_offset, 0);
$$;

revoke all on function public.restaurant_daily_stats from public, anon;
grant execute on function public.restaurant_daily_stats to authenticated;

revoke all on function public.admin_daily_stats, public.admin_revenue_monthly, public.admin_users, public.admin_restaurants
  from public, anon, authenticated;
grant execute on function public.admin_daily_stats, public.admin_revenue_monthly, public.admin_users, public.admin_restaurants
  to service_role;
