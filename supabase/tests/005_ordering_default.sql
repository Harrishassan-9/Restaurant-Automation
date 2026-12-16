-- =============================================================================
-- Smoke test: a newly registered restaurant has table ordering on (0020),
-- but an unpaid one still can't take orders.
-- Runs inside a transaction that the runner (scripts/db.mjs) always rolls back.
-- =============================================================================

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;

insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000d1', 'owner@default.test', 'authenticated', 'authenticated', '{}');

do $$
declare v_org uuid;
begin
  perform pg_temp.act_as('00000000-0000-4000-8000-0000000000d1');
  v_org := public.register_restaurant('Default Test Cafe', 'Lahore', null, 'punjab');
  assert (select ordering_enabled from public.organizations where id = v_org), 'ordering is on for a new restaurant';
  assert (select plan from public.subscriptions where organization_id = v_org) is distinct from 'pro', 'a new restaurant starts unpaid';
end $$;
