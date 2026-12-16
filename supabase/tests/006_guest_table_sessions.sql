-- =============================================================================
-- Smoke test: guest table sittings (0021). A guest sees only their own open
-- orders at the scanned table; closing or cancelling ends the sitting.
-- Runs inside a transaction that the runner (scripts/db.mjs) always rolls back.
-- =============================================================================

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;

insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000e1', 'owner@sitting.test', 'authenticated', 'authenticated', '{}');
insert into public.diners (id, phone_e164) values
  ('00000000-0000-4000-9000-0000000000e1', '+923001240001'),
  ('00000000-0000-4000-9000-0000000000e2', '+923001240002');

do $$
declare v_org uuid; v_cat uuid;
begin
  perform pg_temp.act_as('00000000-0000-4000-8000-0000000000e1');
  v_org := public.register_restaurant('Sitting Test Cafe', 'Lahore', null, 'punjab');
  update public.subscriptions set plan = 'pro', status = 'active' where organization_id = v_org;
  update public.organizations set ordering_enabled = true where id = v_org;
  insert into public.restaurant_tables (organization_id, branch_id, label, public_code)
    select v_org, id, l, c from public.branches, (values ('1', 'sitt1tst'), ('3', 'sitt3tst')) as t(l, c) where organization_id = v_org;
  insert into public.menu_categories (organization_id, name) values (v_org, 'Chai') returning id into v_cat;
  insert into public.menu_items (id, organization_id, category_id, name, price_minor)
    values ('00000000-0000-4000-a000-0000000000e1', v_org, v_cat, 'Karak chai', 25000);
  perform set_config('test.code', (select public_code from public.branches where organization_id = v_org), true);
end $$;

do $$
declare
  v_code text := current_setting('test.code');
  v_me uuid := '00000000-0000-4000-9000-0000000000e1';
  v_friend uuid := '00000000-0000-4000-9000-0000000000e2';
  v_item jsonb := '[{"id":"00000000-0000-4000-a000-0000000000e1","qty":1}]';
  v_t1 uuid; v_t1b uuid;
begin
  v_t1 := (public.guest_place_order(v_code, 'sitt1tst', v_me, v_item) ->> 'id')::uuid;
  perform public.guest_place_order(v_code, 'sitt1tst', v_friend, v_item);

  -- At Table 1: only my order, not my friend's at the same table.
  assert jsonb_array_length(public.guest_orders(v_code, v_me, 'sitt1tst')) = 1, 'own open order at this table';
  assert (public.guest_orders(v_code, v_me, 'sitt1tst') -> 0 ->> 'id')::uuid = v_t1, 'it is my order';
  -- Scanning Table 3: a fresh sitting, the Table 1 order doesn't show.
  assert jsonb_array_length(public.guest_orders(v_code, v_me, 'sitt3tst')) = 0, 'other table starts empty';
  -- An unknown table code shows nothing.
  assert jsonb_array_length(public.guest_orders(v_code, v_me, 'nosuchtb')) = 0, 'unknown table is empty';
  -- Without a table code the old behaviour stays (all of my recent orders).
  assert jsonb_array_length(public.guest_orders(v_code, v_me)) = 1, 'two-argument call unchanged';

  -- Staff close my order: the sitting ends. Cancelling ends it too.
  perform pg_temp.act_as('00000000-0000-4000-8000-0000000000e1');
  perform public.staff_close_order(v_t1, 'cash', false);
  assert jsonb_array_length(public.guest_orders(v_code, v_me, 'sitt1tst')) = 0, 'closed order ends the sitting';
  assert jsonb_array_length(public.guest_orders(v_code, v_me)) = 1, 'history call still sees the closed order';

  v_t1b := (public.guest_place_order(v_code, 'sitt1tst', v_me, v_item) ->> 'id')::uuid;
  assert jsonb_array_length(public.guest_orders(v_code, v_me, 'sitt1tst')) = 1, 'a new order starts a new sitting';
  perform public.staff_set_order_status(v_t1b, 'cancelled', 'Test');
  assert jsonb_array_length(public.guest_orders(v_code, v_me, 'sitt1tst')) = 0, 'cancelled order ends the sitting';

  -- Still closed to the API roles.
  assert not has_function_privilege('anon', 'public.guest_orders(text, uuid, text)', 'execute'), 'anon cannot read guest orders';
  assert not has_function_privilege('authenticated', 'public.guest_orders(text, uuid, text)', 'execute'), 'users cannot read guest orders';
  raise notice '6. guest table sittings ok';
end $$;
