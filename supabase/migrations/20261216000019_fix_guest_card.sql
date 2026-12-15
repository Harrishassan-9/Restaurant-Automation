-- =============================================================================
-- 0019 · Fix guest_card for guests who aren't members yet
-- -----------------------------------------------------------------------------
-- 0017 read fields of an unassigned RECORD (v_last) when there is no member,
-- which raises "record is not assigned yet" for every first-time visitor.
-- The last visit is now built as jsonb (null when absent). Payload unchanged.
-- =============================================================================

create or replace function public.guest_card(p_branch_code text, p_diner uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_branch    public.branches;
  v_org       public.organizations;
  v_program   public.loyalty_programs;
  v_customer  public.customers;
  v_set       public.reward_settings;
  v_last_id   uuid;
  v_last      jsonb;
begin
  select * into v_branch from public.branches where public_code = p_branch_code and is_active;
  if not found then
    return null;
  end if;
  select * into v_org from public.organizations where id = v_branch.organization_id;
  select * into v_program from public.loyalty_programs
    where organization_id = v_org.id and is_current;
  select * into v_set from public.reward_settings where organization_id = v_org.id;

  if p_diner is not null then
    select * into v_customer from public.customers
      where organization_id = v_org.id and diner_id = p_diner;
  end if;

  if v_customer.id is not null then
    select v.id, jsonb_build_object(
             'id', v.id, 'result', v.result, 'created_at', v.created_at, 'reward_id', v.reward_id,
             'has_feedback', exists (select 1 from public.feedback f where f.visit_id = v.id))
      into v_last_id, v_last
    from public.visits v
    where v.customer_id = v_customer.id and v.voided_at is null
    order by v.created_at desc limit 1;
  end if;

  return jsonb_build_object(
    'restaurant', jsonb_build_object(
      'name', v_org.name, 'brand_color', v_org.brand_color, 'logo_path', v_org.logo_path,
      'currency', v_org.currency, 'status', v_org.status,
      'ordering_enabled', v_org.ordering_enabled and exists (
        select 1 from public.subscriptions s where s.organization_id = v_org.id and s.plan = 'pro')),
    'branch', jsonb_build_object('id', v_branch.id, 'name', v_branch.name,
      'google_maps_url', v_branch.google_maps_url, 'google_review_url', v_branch.google_review_url),
    'program', case when v_program.id is null then null else jsonb_build_object(
      'visits_required', v_program.visits_required, 'window_days', v_program.window_days,
      'min_spend_minor', v_program.min_spend_minor, 'reward_title', v_program.reward_title,
      'reward_description', v_program.reward_description,
      'reward_validity_days', v_program.reward_validity_days) end,
    'extras', jsonb_build_object(
      'birthday_enabled', coalesce(v_set.birthday_enabled, false),
      'birthday_title', v_set.birthday_title,
      'referral_enabled', coalesce(v_set.referral_enabled, false),
      'referral_title', v_set.referral_title),
    'member', case when v_customer.id is null then null else jsonb_build_object(
      'customer_id', v_customer.id,
      'display_name', v_customer.display_name,
      'marketing_opt_in', v_customer.marketing_opt_in,
      'has_birthday', v_customer.birthday is not null,
      'referral_code', v_customer.referral_code,
      'referrals_qualified', (select count(*) from public.referrals r where r.referrer_customer_id = v_customer.id and r.status = 'qualified'),
      'progress', private.customer_progress(v_customer.id),
      'rewards', coalesce((
        select jsonb_agg(jsonb_build_object('id', r.id, 'title', r.title, 'kind', r.kind, 'expires_at', r.expires_at)
                         order by r.expires_at)
        from public.rewards r
        where r.customer_id = v_customer.id and r.status = 'available' and r.expires_at > now()
      ), '[]'::jsonb),
      'pending_check_in', (
        select jsonb_build_object('id', ci.id, 'code', ci.code, 'expires_at', ci.expires_at)
        from public.check_ins ci
        where ci.customer_id = v_customer.id and ci.branch_id = v_branch.id
          and ci.status = 'pending' and ci.expires_at > now()
        order by ci.created_at desc limit 1
      ),
      'last_visit', v_last
    ) end
  );
end;
$$;
revoke all on function public.guest_card from public, anon, authenticated;
grant execute on function public.guest_card to service_role;
