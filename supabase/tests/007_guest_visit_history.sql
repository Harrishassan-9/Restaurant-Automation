-- =============================================================================
-- Smoke test: guest visit history (0022). Bills stamped at the counter show on
-- the guest's "My orders" tab, newest first, only their own and not voided.
-- Runs inside a transaction that the runner (scripts/db.mjs) always rolls back.
-- =============================================================================

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;

insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000f1', 'owner@history.test', 'authenticated', 'authenticated', '{}');
insert into public.diners (id, phone_e164) values
  ('00000000-0000-4000-9000-0000000000f1', '+923001250001'),
  ('00000000-0000-4000-9000-0000000000f2', '+923001250002');

do $$
declare v_org uuid;
begin
  perform pg_temp.act_as('00000000-0000-4000-8000-0000000000f1');
  v_org := public.register_restaurant('History Test Cafe', 'Lahore', null, 'punjab');
  update public.subscriptions set plan = 'pro', status = 'active' where organization_id = v_org;
  -- Two stamps fill the card; bills under Rs 500 don't stamp.
  perform public.save_loyalty_program(v_org, 2, 60, 50000, 'Free chai', null, 30);
  perform set_config('test.code', (select public_code from public.branches where organization_id = v_org), true);
  perform set_config('test.branch', (select id::text from public.branches where organization_id = v_org), true);
end $$;

do $$
declare
  v_code text := current_setting('test.code');
  v_branch uuid := current_setting('test.branch')::uuid;
  v_me uuid := '00000000-0000-4000-9000-0000000000f1';
  v_other uuid := '00000000-0000-4000-9000-0000000000f2';
  h jsonb;
  ci text;
begin
  assert public.guest_visits(v_code, v_me) = '[]'::jsonb, 'no history before joining';

  -- Ordered through the waiter, then showed the code at the counter: Rs 1,200, stamped.
  ci := public.guest_check_in(v_code, v_me) -> 'check_in' ->> 'code';
  perform pg_temp.act_as('00000000-0000-4000-8000-0000000000f1');
  perform public.claim_check_in(v_branch, ci, 120000);
  h := public.guest_visits(v_code, v_me);
  assert jsonb_array_length(h) = 1, 'one visit after the cashier stamps';
  assert (h -> 0 ->> 'bill_amount_minor')::bigint = 120000 and h -> 0 ->> 'result' = 'counted', 'amount and stamp';
  assert (h -> 0 ->> 'reward_unlocked')::boolean = false, 'first stamp does not unlock';

  -- A small bill is recorded without a stamp.
  ci := public.guest_check_in(v_code, v_me) -> 'check_in' ->> 'code';
  perform public.claim_check_in(v_branch, ci, 30000);
  h := public.guest_visits(v_code, v_me);
  -- (Both visits share one transaction timestamp here, so check membership, not order.)
  assert jsonb_array_length(h) = 2 and exists (select 1 from jsonb_array_elements(h) e where e ->> 'result' = 'below_minimum_spend'), 'below minimum recorded';

  -- Someone else's visit never shows.
  ci := public.guest_check_in(v_code, v_other) -> 'check_in' ->> 'code';
  perform public.claim_check_in(v_branch, ci, 90000);
  assert jsonb_array_length(public.guest_visits(v_code, v_me)) = 2, 'only my own visits';
  assert jsonb_array_length(public.guest_visits(v_code, v_other)) = 1, 'the other guest sees theirs';

  -- Unknown branch code: nothing.
  assert public.guest_visits('nosuchbranch', v_me) = '[]'::jsonb, 'unknown branch is empty';

  -- Closed to the API roles.
  assert not has_function_privilege('anon', 'public.guest_visits(text, uuid)', 'execute'), 'anon cannot read history';
  assert not has_function_privilege('authenticated', 'public.guest_visits(text, uuid)', 'execute'), 'users cannot read history';
  raise notice '7. guest visit history ok';
end $$;
