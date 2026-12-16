-- =============================================================================
-- Smoke test: a fresh sign-in gets a new check-in code (0023); a reload keeps it.
-- Runs inside a transaction that the runner (scripts/db.mjs) always rolls back.
-- =============================================================================

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;

insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000a7', 'owner@fresh.test', 'authenticated', 'authenticated', '{}');
insert into public.diners (id, phone_e164) values ('00000000-0000-4000-9000-0000000000a7', '+923001260001');

do $$
declare v_org uuid;
begin
  perform pg_temp.act_as('00000000-0000-4000-8000-0000000000a7');
  v_org := public.register_restaurant('Fresh Code Cafe', 'Lahore', null, 'punjab');
  update public.subscriptions set plan = 'pro', status = 'active' where organization_id = v_org;
  perform public.save_loyalty_program(v_org, 3, 60, 0, 'Free chai', null, 30);
  perform set_config('test.code', (select public_code from public.branches where organization_id = v_org), true);
  perform set_config('test.branch', (select id::text from public.branches where organization_id = v_org), true);
end $$;

do $$
declare
  v_code text := current_setting('test.code');
  v_me uuid := '00000000-0000-4000-9000-0000000000a7';
  a jsonb; b jsonb; c jsonb;
begin
  a := public.guest_check_in(v_code, v_me);
  b := public.guest_check_in(v_code, v_me);
  assert a -> 'check_in' ->> 'id' = b -> 'check_in' ->> 'id', 'a reload keeps the live code';

  c := public.guest_check_in(v_code, v_me, null, true);
  assert c -> 'check_in' ->> 'id' <> a -> 'check_in' ->> 'id', 'a fresh sign-in issues a new code';
  assert (select status from public.check_ins where id = (a -> 'check_in' ->> 'id')::uuid) = 'cancelled', 'the old code is cancelled';
  assert (select count(*) from public.check_ins where customer_id = (c ->> 'customer_id')::uuid and status = 'pending') = 1, 'one live code at a time';

  -- The cancelled code can't be claimed any more.
  perform pg_temp.act_as('00000000-0000-4000-8000-0000000000a7');
  begin
    perform public.claim_check_in(current_setting('test.branch')::uuid, a -> 'check_in' ->> 'code', 10000);
    -- Codes are 4 digits, so the new one may repeat the old digits; only fail if it claimed the old row.
    assert (select status from public.check_ins where id = (a -> 'check_in' ->> 'id')::uuid) = 'cancelled', 'old code stays unclaimed';
  exception when sqlstate 'P0002' or sqlstate 'P0001' then null;
  end;

  assert not has_function_privilege('anon', 'public.guest_check_in(text, uuid, text, boolean)', 'execute'), 'anon cannot check in';
  raise notice '8. fresh check-in code ok';
end $$;
