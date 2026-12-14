-- =============================================================================
-- 0011 · Platform admin reporting
-- -----------------------------------------------------------------------------
-- Service-role-only functions for /admin. Each restaurant row carries its own
-- counts via correlated subqueries that hit organization_id-leading indexes,
-- so the list stays one round trip even at 10k restaurants (paged).
-- =============================================================================

create or replace function public.admin_restaurants(
  p_search text default null,
  p_limit int default 50,
  p_offset int default 0
)
returns table (
  id uuid,
  name text,
  slug text,
  city text,
  status public.org_status,
  plan public.plan_tier,
  subscription_status public.subscription_status,
  members bigint,
  visits_30d bigint,
  owner_email text,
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
    where p_search is null
       or o.name ilike '%' || p_search || '%'
       or o.slug::text ilike '%' || p_search || '%'
       or o.city ilike '%' || p_search || '%'
  )
  select
    o.id, o.name, o.slug::text, o.city, o.status, s.plan, s.status,
    (select count(*) from public.customers c where c.organization_id = o.id),
    (select count(*) from public.visits v where v.organization_id = o.id and v.created_at > now() - interval '30 days' and v.voided_at is null),
    (select p.email::text from public.organization_members m join public.profiles p on p.id = m.user_id
      where m.organization_id = o.id and m.role = 'owner' order by m.created_at limit 1),
    o.onboarding_completed_at is not null,
    o.created_at,
    count(*) over ()
  from filtered o
  left join public.subscriptions s on s.organization_id = o.id
  order by o.created_at desc
  limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0);
$$;

create or replace function public.admin_platform_stats()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'restaurants', (select count(*) from public.organizations),
    'restaurants_7d', (select count(*) from public.organizations where created_at > now() - interval '7 days'),
    'live', (select count(*) from public.subscriptions where plan = 'pro' and status in ('active', 'trialing', 'past_due')),
    'past_due', (select count(*) from public.subscriptions where status = 'past_due'),
    'suspended', (select count(*) from public.organizations where status = 'suspended'),
    'mrr_minor', (select coalesce(sum(p.price_minor), 0) from public.subscriptions s join public.plans p on p.tier = s.plan
                  where s.plan = 'pro' and s.status in ('active', 'trialing', 'past_due')),
    'guests', (select count(*) from public.customers),
    'visits_7d', (select count(*) from public.visits where created_at > now() - interval '7 days' and voided_at is null),
    'rewards_30d', (select count(*) from public.rewards where unlocked_at > now() - interval '30 days'),
    'open_messages', (select count(*) from public.contact_messages where status = 'open')
  );
$$;

revoke all on function public.admin_restaurants, public.admin_platform_stats from public, anon, authenticated;
grant execute on function public.admin_restaurants, public.admin_platform_stats to service_role;
