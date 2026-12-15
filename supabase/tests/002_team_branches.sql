-- =============================================================================
-- Smoke test: team invitations, branch limits, almost-there insight.
-- Runs inside a transaction that the runner (scripts/db.mjs) always rolls back.
-- =============================================================================

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;

insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000a1', 'owner@team.test', 'authenticated', 'authenticated', '{"full_name":"Owner"}'),
  ('00000000-0000-4000-8000-0000000000a2', 'manager@team.test', 'authenticated', 'authenticated', '{}'),
  ('00000000-0000-4000-8000-0000000000a3', 'staff@team.test', 'authenticated', 'authenticated', '{}'),
  ('00000000-0000-4000-8000-0000000000a4', 'intruder@team.test', 'authenticated', 'authenticated', '{}');

-- 1. Unpaid restaurant: first invite hits the seat paywall --------------------
do $$
declare v_org uuid;
begin
  perform pg_temp.act_as('00000000-0000-4000-8000-0000000000a1');
  v_org := public.register_restaurant('Team Test Cafe', 'Lahore', null, 'punjab');
  perform set_config('test.org', v_org::text, true);
  perform set_config('test.branch', (select id::text from public.branches where organization_id = v_org), true);

  begin
    perform public.invite_member(v_org, 'manager@team.test', 'manager', null, repeat('a', 64));
    assert false, 'starter must not have spare seats';
  exception when sqlstate 'P0001' then
    null;
  end;

  begin
    perform public.create_branch(v_org, 'Second branch', null, 'Lahore', 'punjab', null);
    assert false, 'starter must be capped at one branch';
  exception when sqlstate 'P0001' then
    null;
  end;
  raise notice '1. starter blocks invites and second branch';
end $$;

-- 2. Pro: invite, accept with the right email only ------------------------------
do $$
declare v_org uuid := current_setting('test.org')::uuid; v_slug text;
begin
  update public.subscriptions set plan = 'pro', status = 'active' where organization_id = v_org;
  perform public.invite_member(v_org, 'Manager@Team.test', 'manager', null, repeat('b', 64));
  assert (select email::text from public.invitations where token_hash = repeat('b', 64)) = 'manager@team.test',
    'email normalised';

  perform pg_temp.act_as('00000000-0000-4000-8000-0000000000a4');
  begin
    perform public.accept_invitation(repeat('b', 64));
    assert false, 'another account must not accept';
  exception when sqlstate '42501' then
    null;
  end;

  perform pg_temp.act_as('00000000-0000-4000-8000-0000000000a2');
  v_slug := public.accept_invitation(repeat('b', 64));
  assert v_slug = 'team-test-cafe', 'accept returns slug';
  assert (select role from public.organization_members
          where organization_id = v_org and user_id = '00000000-0000-4000-8000-0000000000a2') = 'manager',
    'manager joined';
  assert public.accept_invitation(repeat('b', 64)) = v_slug, 'accepting twice is idempotent';
  raise notice '2. invite + accept ok';
end $$;

-- 3. Manager rules: can invite staff, not managers; can remove staff -----------
do $$
declare v_org uuid := current_setting('test.org')::uuid;
begin
  perform pg_temp.act_as('00000000-0000-4000-8000-0000000000a2');
  begin
    perform public.invite_member(v_org, 'other@team.test', 'manager', null, repeat('c', 64));
    assert false, 'manager must not invite managers';
  exception when sqlstate '42501' then
    null;
  end;

  perform public.invite_member(v_org, 'staff@team.test', 'staff', current_setting('test.branch')::uuid, repeat('d', 64));
  perform pg_temp.act_as('00000000-0000-4000-8000-0000000000a3');
  perform public.accept_invitation(repeat('d', 64));

  perform pg_temp.act_as('00000000-0000-4000-8000-0000000000a2');
  perform public.remove_member(v_org, '00000000-0000-4000-8000-0000000000a3');
  assert not exists (select 1 from public.organization_members
                     where organization_id = v_org and user_id = '00000000-0000-4000-8000-0000000000a3'),
    'staff removed';
  begin
    perform public.remove_member(v_org, '00000000-0000-4000-8000-0000000000a1');
    assert false, 'owner cannot be removed';
  exception when sqlstate 'P0001' then
    null;
  end;
  raise notice '3. manager permissions ok';
end $$;

-- 4. Branches on Pro; last active branch is protected ----------------------------
do $$
declare v_org uuid := current_setting('test.org')::uuid; v_new uuid;
begin
  perform pg_temp.act_as('00000000-0000-4000-8000-0000000000a1');
  v_new := public.create_branch(v_org, 'Gulberg', 'MM Alam Road', 'Lahore', 'punjab', null);
  perform public.update_branch(v_new, 'Gulberg', 'MM Alam Road', 'Lahore', 'punjab', null, false);
  begin
    perform public.update_branch(current_setting('test.branch')::uuid, 'Main', null, 'Lahore', 'punjab', null, false);
    assert false, 'last active branch must stay active';
  exception when sqlstate 'P0001' then
    null;
  end;
  raise notice '4. branch management ok';
end $$;

-- 5. Almost there + staff card -----------------------------------------------------
do $$
declare v_org uuid := current_setting('test.org')::uuid; v_ci jsonb; r record; v_card jsonb;
begin
  perform pg_temp.act_as('00000000-0000-4000-8000-0000000000a1');
  perform public.save_loyalty_program(v_org, 2, 60, 0, 'Free chai', null, 30);
  insert into public.diners (id, phone_e164) values ('00000000-0000-4000-9000-0000000000a1', '+923001119991');

  v_ci := public.guest_check_in((select public_code from public.branches where id = current_setting('test.branch')::uuid),
                                '00000000-0000-4000-9000-0000000000a1');
  perform public.claim_check_in(current_setting('test.branch')::uuid, v_ci -> 'check_in' ->> 'code', 50000);

  select * into r from public.almost_there(v_org, 5);
  assert r.stamps = 1 and r.visits_required = 2 and r.total_count = 1, 'guest is one stamp away';

  v_card := public.staff_customer_card(r.customer_id);
  assert (v_card -> 'progress' ->> 'remaining')::int = 1, 'staff card shows progress';

  perform pg_temp.act_as('00000000-0000-4000-8000-0000000000a4');
  assert public.staff_customer_card(r.customer_id) is null, 'outsiders see nothing';
  assert (select count(*) from public.almost_there(v_org, 5)) = 0, 'outsiders get no rows';
  raise notice '5. almost-there insight ok';
end $$;
