-- =============================================================================
-- 0006 · Cashier preview of a guest's check-in code
-- -----------------------------------------------------------------------------
-- When the cashier types the 4-digit code, show who it is, their progress and
-- any reward ready to redeem, before entering the bill amount.
-- =============================================================================

create or replace function public.staff_check_in_preview(p_branch uuid, p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_ci public.check_ins;
  v_c  public.customers;
begin
  select * into v_ci from public.check_ins
    where branch_id = p_branch and code = p_code and status = 'pending' and expires_at > now();
  if not found then
    return null;
  end if;

  if not private.can_access_branch(v_ci.organization_id, p_branch) then
    raise exception 'Not allowed for this branch' using errcode = '42501';
  end if;

  select * into v_c from public.customers where id = v_ci.customer_id;

  return jsonb_build_object(
    'check_in_id', v_ci.id,
    'expires_at', v_ci.expires_at,
    'customer', jsonb_build_object(
      'id', v_c.id,
      'display_name', v_c.display_name,
      'phone_e164', v_c.phone_e164,
      'counted_visits', v_c.counted_visits,
      'first_visit', v_c.total_visits = 0
    ),
    'progress', private.customer_progress(v_c.id),
    'rewards', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'title', r.title, 'expires_at', r.expires_at) order by r.expires_at)
      from public.rewards r
      where r.customer_id = v_c.id and r.status = 'available' and r.expires_at > now()
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.staff_check_in_preview from public, anon;
grant execute on function public.staff_check_in_preview to authenticated;
