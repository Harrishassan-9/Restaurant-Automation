-- =============================================================================
-- 0015 · Platform admin can read a restaurant's daily stats
-- -----------------------------------------------------------------------------
-- restaurant_daily_stats (0013) only answered org members. The admin console
-- calls it with the service role (after requirePlatformAdmin), so allow that
-- role too. Body otherwise unchanged.
-- =============================================================================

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
    select timezone from public.organizations
    where id = p_org
      and ((select auth.role()) = 'service_role' or private.is_org_member(p_org))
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

grant execute on function public.restaurant_daily_stats to service_role;
