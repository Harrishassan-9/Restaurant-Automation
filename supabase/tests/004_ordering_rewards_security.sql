-- =============================================================================
-- Smoke test: QR ordering + tax invoices, referral and birthday rewards,
-- feedback, and the least-privilege grants from 0018.
-- Runs inside a transaction that the runner (scripts/db.mjs) always rolls back.
-- =============================================================================

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;

insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000c1', 'owner@order.test', 'authenticated', 'authenticated', '{}'),
  ('00000000-0000-4000-8000-0000000000c2', 'rival@order.test', 'authenticated', 'authenticated', '{}');
insert into public.diners (id, phone_e164) values
  ('00000000-0000-4000-9000-0000000000c1', '+923001230001'),
  ('00000000-0000-4000-9000-0000000000c2', '+923001230002');

-- Fixtures: a paid restaurant with a program, a table, a menu, tax settings -------------
do $$
declare v_org uuid; v_cat uuid; v_rival uuid; v_rcat uuid;
begin
  perform pg_temp.act_as('00000000-0000-4000-8000-0000000000c1');
  v_org := public.register_restaurant('Order Test Cafe', 'Lahore', null, 'punjab');
  update public.subscriptions set plan = 'pro', status = 'active' where organization_id = v_org;
  update public.organizations set ordering_enabled = true, tax_authority = 'pra',
    tax_rate_cash_bps = 1600, tax_rate_card_bps = 500, service_charge_bps = 500, invoice_prefix = 'OTC'
  where id = v_org;
  perform public.save_loyalty_program(v_org, 2, 60, 0, 'Free chai', null, 30);
  insert into public.reward_settings (organization_id, birthday_enabled, referral_enabled) values (v_org, true, true);
  insert into public.restaurant_tables (organization_id, branch_id, label, public_code)
    select v_org, id, '7', 'tbl7test' from public.branches where organization_id = v_org;
  insert into public.menu_categories (organization_id, name) values (v_org, 'Chai') returning id into v_cat;
  insert into public.menu_items (id, organization_id, category_id, name, price_minor) values
    ('00000000-0000-4000-a000-000000000001', v_org, v_cat, 'Karak chai', 25000),
    ('00000000-0000-4000-a000-000000000002', v_org, v_cat, 'Sold out cake', 50000);
  update public.menu_items set is_available = false where id = '00000000-0000-4000-a000-000000000002';

  perform pg_temp.act_as('00000000-0000-4000-8000-0000000000c2');
  v_rival := public.register_restaurant('Rival Cafe', 'Lahore', null, 'punjab');
  insert into public.menu_categories (organization_id, name) values (v_rival, 'Rival') returning id into v_rcat;
  insert into public.menu_items (id, organization_id, category_id, name, price_minor)
    values ('00000000-0000-4000-a000-000000000003', v_rival, v_rcat, 'Rival item', 100);

  perform set_config('test.org', v_org::text, true);
  perform set_config('test.code', (select public_code from public.branches where organization_id = v_org), true);
end $$;

-- 0. The public card works for first-time visitors and for members --------------------------
do $$
declare c jsonb;
begin
  c := public.guest_card(current_setting('test.code'), null);
  assert c -> 'restaurant' ->> 'name' = 'Order Test Cafe' and c -> 'member' = 'null'::jsonb, 'card for a visitor';
  c := public.guest_card(current_setting('test.code'), '00000000-0000-4000-9000-0000000000c1');
  assert c ->> 'member' is null, 'not a member yet';
  assert (select count(*) from jsonb_array_elements(public.guest_menu(current_setting('test.code')))) = 1, 'menu has one category';
  raise notice '0. guest card + menu ok';
end $$;

-- 1. Ordering: server-side prices, availability and tenant checks, tax by method ---------
do $$
declare r jsonb; v_order uuid; v_close jsonb;
begin
  -- The guest is a loyalty member, so closing the bill can stamp their card.
  perform public.guest_check_in(current_setting('test.code'), '00000000-0000-4000-9000-0000000000c1');

  -- A forged client price is ignored: the menu price is used.
  r := public.guest_place_order(current_setting('test.code'), 'tbl7test', '00000000-0000-4000-9000-0000000000c1',
         '[{"id":"00000000-0000-4000-a000-000000000001","qty":2,"price_minor":1}]'::jsonb, 'Less sugar');
  v_order := (r ->> 'id')::uuid;
  -- 2 x 250 = 500, +5% service = 525, +16% cash tax = 609
  assert (r ->> 'total_minor')::bigint = 60900, format('server-side total expected 60900, got %s', r ->> 'total_minor');

  begin
    perform public.guest_place_order(current_setting('test.code'), 'tbl7test', '00000000-0000-4000-9000-0000000000c1',
      '[{"id":"00000000-0000-4000-a000-000000000002","qty":1}]'::jsonb);
    assert false, 'sold-out item must be rejected';
  exception when sqlstate 'P0001' then null;
  end;
  begin
    perform public.guest_place_order(current_setting('test.code'), 'tbl7test', '00000000-0000-4000-9000-0000000000c1',
      '[{"id":"00000000-0000-4000-a000-000000000003","qty":1}]'::jsonb);
    assert false, 'an item from another restaurant must be rejected';
  exception when sqlstate 'P0001' then null;
  end;
  begin
    perform public.guest_place_order(current_setting('test.code'), 'tbl7test', '00000000-0000-4000-9000-0000000000c1',
      '[{"id":"00000000-0000-4000-a000-000000000001","qty":500}]'::jsonb);
    assert false, 'absurd quantity must be rejected';
  exception when sqlstate '22023' then null;
  end;
  begin
    perform public.guest_place_order(current_setting('test.code'), 'nosuchtb', '00000000-0000-4000-9000-0000000000c1',
      '[{"id":"00000000-0000-4000-a000-000000000001","qty":1}]'::jsonb);
    assert false, 'unknown table must be rejected';
  exception when sqlstate 'P0002' then null;
  end;

  -- Staff closes it by card: tax drops to 5%, invoice number issued, visit stamped.
  perform pg_temp.act_as('00000000-0000-4000-8000-0000000000c1');
  perform public.staff_set_order_status(v_order, 'accepted');
  v_close := public.staff_close_order(v_order, 'card', true);
  assert v_close ->> 'invoice_no' = 'OTC-000001', 'first invoice number';
  assert (v_close ->> 'total_minor')::bigint = 55125, format('card tax 5%% on 525 expected 55125, got %s', v_close ->> 'total_minor');
  assert v_close -> 'visit' ->> 'result' = 'counted', 'closing the bill stamps the card';

  -- The rival owner can't touch it.
  perform pg_temp.act_as('00000000-0000-4000-8000-0000000000c2');
  begin
    perform public.staff_set_order_status(v_order, 'served');
    assert false, 'another tenant must not update orders';
  exception when sqlstate '42501' or sqlstate 'P0001' then null;
  end;
  raise notice '1. ordering + tax invoice ok';
end $$;

-- 2. Referral and birthday rewards, feedback ---------------------------------------------
do $$
declare v_code text; v_friend uuid; v_ci public.check_ins;
begin
  select referral_code into v_code from public.customers where diner_id = '00000000-0000-4000-9000-0000000000c1';
  perform public.guest_check_in(current_setting('test.code'), '00000000-0000-4000-9000-0000000000c2', v_code);
  select id into v_friend from public.customers where diner_id = '00000000-0000-4000-9000-0000000000c2';
  assert exists (select 1 from public.referrals where referee_customer_id = v_friend and status = 'pending'), 'referral captured';

  perform pg_temp.act_as('00000000-0000-4000-8000-0000000000c1');
  select * into v_ci from public.check_ins where customer_id = v_friend and status = 'pending';
  perform public.claim_check_in(v_ci.branch_id, v_ci.code, 100000);
  assert exists (select 1 from public.rewards r join public.customers c on c.id = r.customer_id
                 where c.diner_id = '00000000-0000-4000-9000-0000000000c1' and r.kind = 'referral'), 'referrer rewarded';

  -- Birthday today: one reward, and the date can't be changed afterwards.
  perform public.guest_set_birthday(current_setting('test.code'), '00000000-0000-4000-9000-0000000000c2',
    extract(month from now() at time zone 'Asia/Karachi')::int, extract(day from now() at time zone 'Asia/Karachi')::int);
  assert (select count(*) from public.rewards where customer_id = v_friend and kind = 'birthday') = 1, 'birthday reward issued';
  perform public.guest_check_in(current_setting('test.code'), '00000000-0000-4000-9000-0000000000c2');
  assert (select count(*) from public.rewards where customer_id = v_friend and kind = 'birthday') = 1, 'only once a year';
  begin
    perform public.guest_set_birthday(current_setting('test.code'), '00000000-0000-4000-9000-0000000000c2', 1, 1);
    assert false, 'birthday is locked once set';
  exception when sqlstate 'P0001' then null;
  end;

  perform public.guest_leave_feedback(current_setting('test.code'), '00000000-0000-4000-9000-0000000000c2',
    (select id from public.visits where customer_id = v_friend order by created_at desc limit 1), 5, 'Great chai');
  assert exists (select 1 from public.feedback where customer_id = v_friend and rating = 5), 'feedback saved';
  raise notice '2. referral, birthday and feedback ok';
end $$;

-- 3. Least privilege ----------------------------------------------------------------------
do $$
begin
  assert not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')
  ), 'anon can execute no public function';
  assert not exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'v', 'm') and c.relname <> 'plans'
      and has_table_privilege('anon', c.oid, 'select')
  ), 'anon can read no table except plans';
  raise notice '3a. anon locked out';
end $$;

set local role authenticated;
do $$
begin
  perform pg_temp.act_as('00000000-0000-4000-8000-0000000000c1');
  begin
    update public.organizations set status = 'active' where id = current_setting('test.org')::uuid;
    assert false, 'owner must not change status';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.branches (organization_id, name) values (current_setting('test.org')::uuid, 'Sneaky branch');
    assert false, 'branches only via create_branch';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.customers set total_visits = 999 where organization_id = current_setting('test.org')::uuid;
    assert false, 'counters are not writable';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.profiles set email = 'someone@else.test' where id = '00000000-0000-4000-8000-0000000000c1';
    assert false, 'email is not writable';
  exception when insufficient_privilege then null;
  end;
  -- Allowed settings still work.
  update public.organizations set name = 'Order Test Cafe 2' where id = current_setting('test.org')::uuid;
  assert (select name from public.organizations where id = current_setting('test.org')::uuid) = 'Order Test Cafe 2', 'settings writable';
  raise notice '3b. column grants ok';
end $$;
reset role;
