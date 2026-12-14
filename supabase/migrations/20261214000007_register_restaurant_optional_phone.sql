-- =============================================================================
-- 0007 · register_restaurant: phone is optional
-- -----------------------------------------------------------------------------
-- The mobile number is optional on the registration form. Give p_phone a
-- default and treat '' as NULL (organizations.phone has an E.164 check).
-- Body otherwise unchanged from 0001.
-- =============================================================================

create or replace function public.register_restaurant(
  p_name text,
  p_city text,
  p_phone text default null,
  p_province public.pk_province default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user  uuid := (select auth.uid());
  v_org   uuid;
  v_base  text;
  v_slug  text;
  v_try   int := 0;
begin
  if v_user is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if exists (
    select 1 from public.organization_members
    where user_id = v_user and role = 'owner'
  ) then
    raise exception 'This account already owns a restaurant' using errcode = 'P0001', hint = 'already_owner';
  end if;

  v_base := trim(both '-' from regexp_replace(lower(trim(p_name)), '[^a-z0-9]+', '-', 'g'));
  v_base := left(coalesce(nullif(v_base, ''), 'restaurant'), 40);
  v_slug := v_base;

  while exists (select 1 from public.organizations where slug = v_slug) loop
    v_try := v_try + 1;
    v_slug := left(v_base, 40) || '-' || substr(md5(random()::text), 1, 4);
    if v_try > 10 then
      raise exception 'Could not allocate a unique slug';
    end if;
  end loop;

  insert into public.organizations (name, slug, phone, city, created_by)
  values (trim(p_name), v_slug, nullif(trim(p_phone), ''), nullif(trim(p_city), ''), v_user)
  returning id into v_org;

  insert into public.organization_members (organization_id, user_id, role)
  values (v_org, v_user, 'owner');

  insert into public.branches (organization_id, name, city, province)
  values (v_org, trim(p_name) || coalesce(' · ' || nullif(trim(p_city), ''), ''), nullif(trim(p_city), ''), p_province);

  insert into public.subscriptions (organization_id, plan, status)
  values (v_org, 'starter', 'active');

  perform private.write_audit(v_org, 'organization.registered', 'organization', v_org::text,
    null, jsonb_build_object('name', p_name, 'city', p_city));

  return v_org;
end;
$$;
revoke all on function public.register_restaurant from public, anon;
grant execute on function public.register_restaurant to authenticated;
