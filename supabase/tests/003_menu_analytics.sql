-- =============================================================================
-- Smoke test: menu RLS, owner daily stats, admin reporting functions.
-- Runs inside a transaction that the runner (scripts/db.mjs) always rolls back.
-- =============================================================================

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;

insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000b1', 'owner@menu.test', 'authenticated', 'authenticated', '{"full_name":"Menu Owner"}'),
  ('00000000-0000-4000-8000-0000000000b2', 'other@menu.test', 'authenticated', 'authenticated', '{}');

do $$
declare v_org uuid; v_other uuid;
begin
  perform pg_temp.act_as('00000000-0000-4000-8000-0000000000b1');
  v_org := public.register_restaurant('Menu Test Cafe', 'Karachi', null, 'sindh');
  perform set_config('test.org', v_org::text, true);
  perform pg_temp.act_as('00000000-0000-4000-8000-0000000000b2');
  v_other := public.register_restaurant('Other Cafe', 'Karachi', null, 'sindh');
end $$;

-- 1. Owner manages their menu under RLS; another tenant can't see or write it ---
set local role authenticated;
do $$
declare v_cat uuid;
begin
  perform pg_temp.act_as('00000000-0000-4000-8000-0000000000b1');
  insert into public.menu_categories (organization_id, name) values (current_setting('test.org')::uuid, 'Chai')
    returning id into v_cat;
  insert into public.menu_items (organization_id, category_id, name, price_minor)
    values (current_setting('test.org')::uuid, v_cat, 'Doodh patti', 25000);
  assert (select count(*) from public.menu_items) = 1, 'owner sees their item';

  perform pg_temp.act_as('00000000-0000-4000-8000-0000000000b2');
  assert (select count(*) from public.menu_items) = 0, 'other tenant sees nothing';
  begin
    insert into public.menu_categories (organization_id, name) values (current_setting('test.org')::uuid, 'Hacked');
    assert false, 'other tenant must not write';
  exception when insufficient_privilege or check_violation then null;
  end;
  raise notice '1. menu RLS ok';
end $$;

-- 2. Daily stats: one row per day for members, nothing for outsiders --------------
do $$
begin
  perform pg_temp.act_as('00000000-0000-4000-8000-0000000000b1');
  assert (select count(*) from public.restaurant_daily_stats(current_setting('test.org')::uuid, 30)) = 30, '30 days returned';
  perform pg_temp.act_as('00000000-0000-4000-8000-0000000000b2');
  assert (select count(*) from public.restaurant_daily_stats(current_setting('test.org')::uuid, 30)) = 0, 'outsider gets no rows';
  raise notice '2. daily stats ok';
end $$;
reset role;

-- 3. Admin reporting -----------------------------------------------------------------
do $$
declare r record;
begin
  select * into r from public.admin_restaurants('Menu Test', 10, 0) limit 1;
  assert r.owner_email = 'owner@menu.test' and r.owner_name = 'Menu Owner', 'point of contact present';
  assert (select count(*) from public.admin_revenue_monthly(12)) = 12, '12 months returned';
  assert (select count(*) from public.admin_daily_stats(14)) = 14, '14 days returned';
  assert exists (select 1 from public.admin_users('menu.test', 10, 0) where email = 'owner@menu.test'), 'user listed';
  raise notice '3. admin reporting ok';
end $$;
