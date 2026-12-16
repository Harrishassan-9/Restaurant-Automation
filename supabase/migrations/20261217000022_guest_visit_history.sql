-- =============================================================================
-- Guest visit history: the bills a guest's card was stamped for.
--
-- A guest who ordered through the waiter shows their code at the counter; the
-- cashier enters the bill and the visit is recorded. "My orders" on the guest
-- page now lists those visits too (amount, stamp or why not, reward unlocked,
-- and the app order number when the bill came from a table order).
-- Service role only: the app calls it after the remembered-device check.
-- =============================================================================

create function public.guest_visits(p_branch_code text, p_diner uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(x.item order by x.created_at desc), '[]'::jsonb)
  from (
    select v.created_at, jsonb_build_object(
        'id', v.id,
        'created_at', v.created_at,
        'bill_amount_minor', v.bill_amount_minor,
        'result', v.result,
        -- All stamps that filled a card point at its reward; the last of them unlocked it.
        'reward_unlocked', v.reward_id is not null and v.id = (
          select v2.id from public.visits v2 where v2.reward_id = v.reward_id order by v2.created_at desc limit 1),
        'branch', vb.name,
        'order_number', (select o.number from public.orders o where o.visit_id = v.id limit 1)
      ) as item
    from public.branches b
    join public.customers c on c.organization_id = b.organization_id and c.diner_id = p_diner
    join public.visits v on v.customer_id = c.id and v.voided_at is null
    join public.branches vb on vb.id = v.branch_id
    where b.public_code = p_branch_code and b.is_active
    order by v.created_at desc
    limit 10
  ) x;
$$;

revoke all on function public.guest_visits(text, uuid) from public, anon, authenticated;
grant execute on function public.guest_visits(text, uuid) to service_role;
