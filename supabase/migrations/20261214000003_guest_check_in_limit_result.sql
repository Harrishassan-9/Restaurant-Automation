-- =============================================================================
-- 0003 · guest_check_in returns the member-limit outcome instead of raising
-- -----------------------------------------------------------------------------
-- Raising rolled back the 'customer.blocked_by_plan_limit' audit row, so the
-- owner never saw how many guests were turned away (the Starter → Growth
-- paywall signal). The function now records the attempt and returns
--   { "error": "member_limit_reached", "limit": n }
-- Success payload is unchanged.
-- =============================================================================

create or replace function public.guest_check_in(p_branch_code text, p_diner uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_branch    public.branches;
  v_org       public.organizations;
  v_phone     text;
  v_customer  uuid;
  v_limit     int;
  v_count     int;
  v_ci        public.check_ins;
  v_code      text;
  v_try       int := 0;
begin
  select * into v_branch from public.branches where public_code = p_branch_code and is_active;
  if not found then
    raise exception 'Branch not found' using errcode = 'P0002', hint = 'branch_not_found';
  end if;

  select * into v_org from public.organizations where id = v_branch.organization_id;
  if v_org.status <> 'active' then
    raise exception 'Restaurant unavailable' using errcode = 'P0001', hint = 'org_inactive';
  end if;

  select phone_e164 into v_phone from public.diners where id = p_diner;
  if not found then
    raise exception 'Diner not found' using errcode = 'P0002';
  end if;

  select id into v_customer from public.customers
    where organization_id = v_org.id and diner_id = p_diner;

  if v_customer is null then
    select p.max_loyalty_members into v_limit
      from public.subscriptions s join public.plans p on p.tier = s.plan
      where s.organization_id = v_org.id;

    if v_limit is not null then
      -- Serialise joins per org so the cap is exact.
      perform pg_advisory_xact_lock(hashtextextended(v_org.id::text, 0));
      select count(*) into v_count from public.customers where organization_id = v_org.id;
      if v_count >= v_limit then
        insert into public.audit_logs (organization_id, actor_type, action, entity_type, entity_id, metadata)
        values (v_org.id, 'diner', 'customer.blocked_by_plan_limit', 'branch', v_branch.id::text,
                jsonb_build_object('limit', v_limit, 'diner_id', p_diner));
        return jsonb_build_object('error', 'member_limit_reached', 'limit', v_limit);
      end if;
    end if;

    insert into public.customers (organization_id, diner_id, phone_e164, first_branch_id)
    values (v_org.id, p_diner, v_phone, v_branch.id)
    returning id into v_customer;
  end if;

  -- Reuse a live code at this branch, otherwise mint a new one.
  update public.check_ins set status = 'expired'
    where branch_id = v_branch.id and status = 'pending' and expires_at < now();

  select * into v_ci from public.check_ins
    where customer_id = v_customer and branch_id = v_branch.id and status = 'pending'
    order by created_at desc limit 1;

  if not found then
    loop
      v_try := v_try + 1;
      v_code := lpad((floor(random() * 10000))::int::text, 4, '0');
      begin
        insert into public.check_ins (organization_id, branch_id, customer_id, code)
        values (v_org.id, v_branch.id, v_customer, v_code)
        returning * into v_ci;
        exit;
      exception when unique_violation then
        if v_try >= 20 then
          raise exception 'Could not allocate a check-in code';
        end if;
      end;
    end loop;
  end if;

  return jsonb_build_object(
    'customer_id', v_customer,
    'check_in', jsonb_build_object('id', v_ci.id, 'code', v_ci.code, 'expires_at', v_ci.expires_at)
  );
end;
$$;

revoke all on function public.guest_check_in from public, anon, authenticated;
grant execute on function public.guest_check_in to service_role;
