-- =============================================================================
-- Smoke test: registration → program → visits → reward → redemption,
-- tenant isolation and plan limits. Runs inside a transaction that the
-- runner (scripts/db.mjs) always rolls back.
-- =============================================================================

-- Helpers ---------------------------------------------------------------------
create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;

-- Guest checks in, cashier claims the code with a bill amount.
create function pg_temp.visit(p_diner uuid, p_bill bigint) returns jsonb language plpgsql as $$
declare v jsonb;
begin
  v := public.guest_check_in(current_setting('test.branch_code'), p_diner);
  return public.claim_check_in(current_setting('test.branch')::uuid, v -> 'check_in' ->> 'code', p_bill);
end $$;

-- Pretend all visits so far happened a day earlier. Oldest first: the
-- one-counted-visit-per-day unique index is checked row by row, so a single
-- UPDATE could briefly collide depending on physical row order.
create function pg_temp.next_day() returns void language plpgsql as $$
declare r record;
begin
  for r in
    select id from public.visits
    where organization_id = current_setting('test.org')::uuid
    order by business_date, created_at
  loop
    update public.visits
       set business_date = business_date - 1, created_at = created_at - interval '1 day'
     where id = r.id;
  end loop;
end $$;

-- Fixtures ----------------------------------------------------------------------
insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('00000000-0000-4000-8000-000000000001', 'owner-a@test.local', 'authenticated', 'authenticated', '{"full_name":"Owner A"}'),
  ('00000000-0000-4000-8000-000000000002', 'owner-b@test.local', 'authenticated', 'authenticated', '{"full_name":"Owner B"}');

insert into public.diners (id, phone_e164) values
  ('00000000-0000-4000-9000-000000000001', '+923001110001'),
  ('00000000-0000-4000-9000-000000000002', '+923001110002');

-- 1. Registration -------------------------------------------------------------
do $$
declare v_org uuid; v_branch public.branches;
begin
  perform pg_temp.act_as('00000000-0000-4000-8000-000000000001');
  v_org := public.register_restaurant('Chai & Co.', 'Islamabad', '+923001234567', 'islamabad');

  assert (select full_name from public.profiles where id = '00000000-0000-4000-8000-000000000001') = 'Owner A',
    'profile created from auth metadata';
  assert (select slug::text from public.organizations where id = v_org) = 'chai-co', 'slug generated';
  assert (select role from public.organization_members where organization_id = v_org) = 'owner', 'owner membership';
  assert (select plan from public.subscriptions where organization_id = v_org) = 'starter', 'starter plan';

  -- Paid-only pricing: activate Pro so guests can join (Stripe webhook does this in the app).
  update public.subscriptions set plan = 'pro', status = 'active' where organization_id = v_org;

  select * into v_branch from public.branches where organization_id = v_org;
  perform set_config('test.org', v_org::text, true);
  perform set_config('test.branch', v_branch.id::text, true);
  perform set_config('test.branch_code', v_branch.public_code, true);

  begin
    perform public.register_restaurant('Second Brand', 'Lahore', null);
    assert false, 'second self-serve registration must fail';
  exception when sqlstate 'P0001' then null;
  end;
  raise notice '1. registration ok (slug chai-co, starter plan)';
end $$;

-- 2. Program: 3 visits, PKR 1,000 minimum, 60-day window -------------------------
do $$
begin
  perform public.save_loyalty_program(current_setting('test.org')::uuid, 3, 60, 100000, 'Free brownie', null, 30);
  assert (select onboarding_completed_at is not null from public.organizations
          where id = current_setting('test.org')::uuid), 'onboarding marked complete';
  raise notice '2. program v1 saved';
end $$;

-- 3. Visit rules ------------------------------------------------------------------
do $$
declare r jsonb; d uuid := '00000000-0000-4000-9000-000000000001';
begin
  r := pg_temp.visit(d, 50000);
  assert r ->> 'result' = 'below_minimum_spend', 'PKR 500 bill must not count';

  r := pg_temp.visit(d, 150000);
  assert r ->> 'result' = 'counted', 'PKR 1,500 bill counts';
  assert (r -> 'progress' ->> 'stamps')::int = 1, 'one stamp';

  r := pg_temp.visit(d, 200000);
  assert r ->> 'result' = 'daily_limit_reached', 'second visit same day must not count';

  perform pg_temp.next_day();
  r := pg_temp.visit(d, 120000);
  assert (r -> 'progress' ->> 'stamps')::int = 2, 'two stamps';

  perform pg_temp.next_day();
  r := pg_temp.visit(d, 300000);
  assert r -> 'reward_unlocked' ->> 'title' = 'Free brownie', 'reward unlocked on 3rd stamp';
  assert (r -> 'progress' ->> 'stamps')::int = 0, 'card resets after unlock';

  assert (select total_visits from public.customers where diner_id = d) = 5, 'all bills tracked';
  assert (select counted_visits from public.customers where diner_id = d) = 3, 'counted bills tracked';
  raise notice '3. visit rules ok (min spend, daily limit, unlock, reset)';
end $$;

-- 4. Program edit keeps progress; reward keeps its snapshot ----------------------
do $$
declare r jsonb; d uuid := '00000000-0000-4000-9000-000000000001';
begin
  perform pg_temp.next_day();
  r := pg_temp.visit(d, 150000);
  perform public.save_loyalty_program(current_setting('test.org')::uuid, 5, 60, 100000, 'Free coffee', null, 30);
  assert (select count(*) from public.loyalty_programs where organization_id = current_setting('test.org')::uuid) = 2,
    'edit creates a new version';
  assert (public.guest_card(current_setting('test.branch_code'), d) -> 'member' -> 'progress' ->> 'stamps')::int = 1,
    'stamp carries over to the new version';
  assert (select title from public.rewards where customer_id =
            (select id from public.customers where diner_id = d)) = 'Free brownie',
    'unlocked reward keeps its original title';
  raise notice '4. program versioning ok';
end $$;

-- 5. Redemption -----------------------------------------------------------------
do $$
declare v_reward uuid;
begin
  select id into v_reward from public.rewards where organization_id = current_setting('test.org')::uuid;
  perform public.redeem_reward(v_reward, current_setting('test.branch')::uuid);
  assert (select status from public.rewards where id = v_reward) = 'redeemed', 'reward redeemed';
  begin
    perform public.redeem_reward(v_reward, current_setting('test.branch')::uuid);
    assert false, 'double redemption must fail';
  exception when sqlstate 'P0001' then null;
  end;
  raise notice '5. redemption ok (no double redeem)';
end $$;

-- 6. Tenant isolation under RLS ---------------------------------------------------
do $$
begin
  perform pg_temp.act_as('00000000-0000-4000-8000-000000000002');
  perform set_config('test.org_b', public.register_restaurant('Burger Lab', 'Lahore', null, 'punjab')::text, true);
end $$;

set local role authenticated;
do $$
begin
  assert (select count(*) from public.customers) = 0, 'owner B sees no customers of A';
  assert (select count(*) from public.visits) = 0, 'owner B sees no visits of A';
  assert (select count(*) from public.organizations) = 1, 'owner B sees only their org';
  begin
    perform public.claim_check_in(current_setting('test.branch')::uuid, '0000', 1000);
    assert false, 'owner B must not claim codes in A';
  exception when sqlstate 'P0002' or sqlstate '42501' then null;
  end;
  begin
    perform public.guest_card(current_setting('test.branch_code'), null);
    assert false, 'guest RPCs are service-role only';
  exception when insufficient_privilege then null;
  end;
  raise notice '6. tenant isolation ok';
end $$;
reset role;

-- 7. Unsubscribed restaurant: guests cannot join, attempt is logged ------------
do $$
declare r jsonb;
begin
  update public.subscriptions set plan = 'starter' where organization_id = current_setting('test.org')::uuid;
  r := public.guest_check_in(current_setting('test.branch_code'), '00000000-0000-4000-9000-000000000002');
  assert r ->> 'error' = 'member_limit_reached', 'second member must hit the cap';
  assert (select count(*) from public.customers
          where organization_id = current_setting('test.org')::uuid) = 1, 'no customer created over the cap';
  assert (select count(*) from public.audit_logs
          where organization_id = current_setting('test.org')::uuid
            and action = 'customer.blocked_by_plan_limit') = 1, 'blocked join is logged for the paywall';
  raise notice '7. unsubscribed restaurant blocks joins (logged for paywall)';
end $$;
