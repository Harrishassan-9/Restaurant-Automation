-- =============================================================================
-- 0017 · Birthday and referral rewards, feedback, WhatsApp outbox
-- -----------------------------------------------------------------------------
--   reward_settings   per restaurant: birthday and referral rewards on/off + titles
--   rewards.kind      'stamps' | 'birthday' | 'referral'
--   customers.referral_code / referrals
--                     a guest shares /r/{branch}?ref={code}; when the friend's
--                     first stamped visit is recorded, the referrer gets a reward
--   feedback          1–5 rating after a visit (Google review prompt for 4–5)
--   messages          WhatsApp outbox (nudges, win-back), audited per guest
-- Replaces guest_check_in (adds p_ref), record_visit (referral hook) and
-- guest_card (birthday, referral, feedback fields). Loyalty rules unchanged.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Settings
-- -----------------------------------------------------------------------------
create table public.reward_settings (
  organization_id         uuid primary key references public.organizations (id) on delete cascade,
  birthday_enabled        boolean not null default false,
  birthday_title          text not null default 'Free dessert on your birthday' check (char_length(birthday_title) between 2 and 60),
  birthday_validity_days  smallint not null default 14 check (birthday_validity_days between 3 and 60),
  referral_enabled        boolean not null default false,
  referral_title          text not null default 'Free drink for bringing a friend' check (char_length(referral_title) between 2 and 60),
  referral_validity_days  smallint not null default 30 check (referral_validity_days between 7 and 90),
  updated_at              timestamptz not null default now()
);
create trigger reward_settings_touch before update on public.reward_settings
  for each row execute function private.touch_updated_at();

alter table public.reward_settings enable row level security;
revoke all on public.reward_settings from anon;
create policy "reward_settings: members read" on public.reward_settings
  for select to authenticated using ((select private.is_org_member(organization_id)));
create policy "reward_settings: owners write" on public.reward_settings
  for all to authenticated
  using ((select private.has_org_role(organization_id, array['owner']::public.org_role[])))
  with check ((select private.has_org_role(organization_id, array['owner']::public.org_role[])));

alter table public.rewards
  add column kind text not null default 'stamps' check (kind in ('stamps', 'birthday', 'referral'));
create index rewards_customer_kind_idx on public.rewards (customer_id, kind, unlocked_at desc);

-- -----------------------------------------------------------------------------
-- Referrals
-- -----------------------------------------------------------------------------
alter table public.customers add column referral_code text;

-- 6 characters without look-alikes (0/O, 1/I), unique per restaurant.
create or replace function private.new_referral_code()
returns text
language sql
volatile
set search_path = ''
as $$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '')
  from generate_series(1, 6);
$$;

create or replace function private.set_referral_code()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.referral_code is null then
    new.referral_code := private.new_referral_code();
  end if;
  return new;
end;
$$;
create trigger customers_referral_code before insert on public.customers
  for each row execute function private.set_referral_code();

update public.customers set referral_code = private.new_referral_code() where referral_code is null;
alter table public.customers alter column referral_code set not null;
create unique index customers_org_referral_code_key on public.customers (organization_id, referral_code);

create table public.referrals (
  id                    uuid primary key default gen_random_uuid(),
  organization_id       uuid not null references public.organizations (id) on delete cascade,
  referrer_customer_id  uuid not null,
  referee_customer_id   uuid not null unique,
  status                text not null default 'pending' check (status in ('pending', 'qualified')),
  reward_id             uuid,
  created_at            timestamptz not null default now(),
  qualified_at          timestamptz,
  check (referrer_customer_id <> referee_customer_id),
  foreign key (organization_id, referrer_customer_id) references public.customers (organization_id, id) on delete cascade,
  foreign key (organization_id, referee_customer_id) references public.customers (organization_id, id) on delete cascade,
  foreign key (organization_id, reward_id) references public.rewards (organization_id, id) on delete set null (reward_id)
);
create index referrals_org_idx on public.referrals (organization_id, created_at desc);
create index referrals_referrer_idx on public.referrals (referrer_customer_id);

alter table public.referrals enable row level security;
revoke all on public.referrals from anon;
create policy "referrals: members read" on public.referrals
  for select to authenticated using ((select private.is_org_member(organization_id)));

-- -----------------------------------------------------------------------------
-- Feedback
-- -----------------------------------------------------------------------------
create table public.feedback (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  branch_id        uuid not null,
  customer_id      uuid not null,
  visit_id         uuid unique references public.visits (id) on delete set null,
  rating           smallint not null check (rating between 1 and 5),
  comment          text check (char_length(comment) <= 500),
  created_at       timestamptz not null default now(),
  foreign key (organization_id, branch_id) references public.branches (organization_id, id) on delete cascade,
  foreign key (organization_id, customer_id) references public.customers (organization_id, id) on delete cascade
);
create index feedback_org_created_idx on public.feedback (organization_id, created_at desc);

alter table public.feedback enable row level security;
revoke all on public.feedback from anon;
create policy "feedback: owners and managers read" on public.feedback
  for select to authenticated
  using ((select private.has_org_role(organization_id, array['owner', 'manager']::public.org_role[])));

-- -----------------------------------------------------------------------------
-- WhatsApp outbox
-- -----------------------------------------------------------------------------
create table public.messages (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references public.organizations (id) on delete cascade,
  customer_id       uuid,
  phone_e164        text not null,
  kind              text not null check (kind in ('nudge', 'winback', 'birthday', 'referral')),
  body              text not null check (char_length(body) <= 1000),
  status            text not null default 'queued' check (status in ('queued', 'sent', 'failed', 'dev')),
  provider_id       text,
  error             text,
  created_by        uuid references auth.users (id) on delete set null,
  created_at        timestamptz not null default now(),
  sent_at           timestamptz,
  foreign key (organization_id, customer_id) references public.customers (organization_id, id) on delete set null (customer_id)
);
create index messages_org_created_idx on public.messages (organization_id, created_at desc);
create index messages_customer_kind_idx on public.messages (customer_id, kind, created_at desc);

alter table public.messages enable row level security;
revoke all on public.messages from anon;
create policy "messages: owners and managers read" on public.messages
  for select to authenticated
  using ((select private.has_org_role(organization_id, array['owner', 'manager']::public.org_role[])));
-- Writes only by the server after the role + plan + consent checks (service role).

-- -----------------------------------------------------------------------------
-- Birthday rewards
-- -----------------------------------------------------------------------------

/* Issues this year's birthday reward when today is within 3 days of the birthday (org timezone). */
create or replace function private.issue_birthday_reward(p_customer uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_c       public.customers;
  v_tz      text;
  v_today   date;
  v_bday    date;
  v_set     public.reward_settings;
  v_program uuid;
  v_reward  uuid;
begin
  select * into v_c from public.customers where id = p_customer;
  if v_c.birthday is null then
    return null;
  end if;
  select * into v_set from public.reward_settings where organization_id = v_c.organization_id;
  if not found or not v_set.birthday_enabled then
    return null;
  end if;
  select id into v_program from public.loyalty_programs where organization_id = v_c.organization_id and is_current;
  if v_program is null then
    return null;
  end if;

  select timezone into v_tz from public.organizations where id = v_c.organization_id;
  v_today := (now() at time zone v_tz)::date;
  -- Birthday in the current year (29 Feb falls back to 28 Feb).
  v_bday := make_date(extract(year from v_today)::int, extract(month from v_c.birthday)::int,
                      least(extract(day from v_c.birthday)::int,
                            extract(day from (make_date(extract(year from v_today)::int, extract(month from v_c.birthday)::int, 1)
                                              + interval '1 month - 1 day'))::int));
  -- Nearest occurrence, so 31 Dec still counts on 1 Jan.
  if v_today - v_bday > 180 then
    v_bday := (v_bday + interval '1 year')::date;
  elsif v_bday - v_today > 180 then
    v_bday := (v_bday - interval '1 year')::date;
  end if;
  if abs(v_today - v_bday) > 3 then
    return null;
  end if;
  if exists (
    select 1 from public.rewards
    where customer_id = p_customer and kind = 'birthday'
      and unlocked_at > (v_bday - 30)::timestamp at time zone v_tz
  ) then
    return null;
  end if;

  insert into public.rewards (organization_id, customer_id, program_id, title, kind, expires_at)
  values (v_c.organization_id, p_customer, v_program, v_set.birthday_title, 'birthday',
          now() + make_interval(days => v_set.birthday_validity_days))
  returning id into v_reward;

  insert into public.audit_logs (organization_id, actor_type, action, entity_type, entity_id, metadata)
  values (v_c.organization_id, 'system', 'reward.birthday_issued', 'reward', v_reward::text, jsonb_build_object('customer_id', p_customer));
  return v_reward;
end;
$$;

/* Daily job: birthday rewards for everyone whose birthday is within 3 days. */
create or replace function public.issue_birthday_rewards()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_n int := 0;
begin
  for r in
    select c.id
    from public.customers c
    join public.reward_settings s on s.organization_id = c.organization_id and s.birthday_enabled
    where c.birthday is not null
      and (abs(extract(doy from c.birthday)::int - extract(doy from now())::int) <= 4
           or abs(extract(doy from c.birthday)::int - extract(doy from now())::int) >= 361)
  loop
    if private.issue_birthday_reward(r.id) is not null then
      v_n := v_n + 1;
    end if;
  end loop;
  return v_n;
end;
$$;
revoke all on function private.issue_birthday_reward, public.issue_birthday_rewards from public, anon, authenticated;
grant execute on function public.issue_birthday_rewards to service_role;

-- Schedule it daily when pg_cron is available (it is on Supabase).
do $$
begin
  create extension if not exists pg_cron;
  perform cron.schedule('issue-birthday-rewards', '15 19 * * *', 'select public.issue_birthday_rewards()'); -- 00:15 PKT
exception when others then
  raise notice 'pg_cron not available, birthday rewards are issued at check-in only: %', sqlerrm;
end $$;

-- -----------------------------------------------------------------------------
-- record_visit: same rules as 0002, plus the referral hook on a first stamp.
-- -----------------------------------------------------------------------------
create or replace function private.record_visit(
  p_org uuid,
  p_branch uuid,
  p_customer uuid,
  p_bill_minor bigint,
  p_check_in uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_program   public.loyalty_programs;
  v_tz        text;
  v_date      date;
  v_result    public.visit_result;
  v_visit     uuid;
  v_reward    public.rewards;
  v_stamps    int;
  v_stamp_ids uuid[];
  v_ref       public.referrals;
  v_set       public.reward_settings;
  v_ref_reward uuid;
begin
  -- Serialise visits per guest so two tills can't double-count.
  perform 1 from public.customers
    where id = p_customer and organization_id = p_org
    for update;
  if not found then
    raise exception 'Customer not found' using errcode = 'P0002';
  end if;

  select * into v_program from public.loyalty_programs
    where organization_id = p_org and is_current;
  if not found then
    raise exception 'No active loyalty program' using errcode = 'P0001', hint = 'no_program';
  end if;

  select timezone into v_tz from public.organizations where id = p_org;
  v_date := (now() at time zone v_tz)::date;

  if p_bill_minor < v_program.min_spend_minor then
    v_result := 'below_minimum_spend';
  elsif exists (
    select 1 from public.visits
    where organization_id = p_org and customer_id = p_customer
      and business_date = v_date and result = 'counted' and voided_at is null
  ) then
    v_result := 'daily_limit_reached';
  else
    v_result := 'counted';
  end if;

  insert into public.visits
    (organization_id, branch_id, customer_id, program_id, check_in_id,
     bill_amount_minor, result, business_date, recorded_by)
  values
    (p_org, p_branch, p_customer, v_program.id, p_check_in,
     p_bill_minor, v_result, v_date, (select auth.uid()))
  returning id into v_visit;

  update public.customers set
    total_visits      = total_visits + 1,
    counted_visits    = counted_visits + (v_result = 'counted')::int,
    total_spend_minor = total_spend_minor + p_bill_minor,
    last_visit_at     = now()
  where id = p_customer;

  if v_result = 'counted' then
    select array_agg(id order by created_at), count(*)
      into v_stamp_ids, v_stamps
    from public.visits
    where customer_id = p_customer
      and result = 'counted' and voided_at is null and reward_id is null
      and created_at >= now() - make_interval(days => v_program.window_days);

    if v_stamps >= v_program.visits_required then
      insert into public.rewards
        (organization_id, customer_id, program_id, title, expires_at)
      values
        (p_org, p_customer, v_program.id, v_program.reward_title,
         now() + make_interval(days => v_program.reward_validity_days))
      returning * into v_reward;

      update public.visits set reward_id = v_reward.id
        where id = any (v_stamp_ids[1:v_program.visits_required]);

      perform private.write_audit(p_org, 'reward.unlocked', 'reward', v_reward.id::text,
        null, jsonb_build_object('customer_id', p_customer, 'title', v_reward.title));
    end if;

    -- Referral: the friend's first stamped visit rewards the guest who invited them.
    select * into v_ref from public.referrals
      where referee_customer_id = p_customer and status = 'pending' for update;
    if found then
      select * into v_set from public.reward_settings where organization_id = p_org;
      if found and v_set.referral_enabled then
        insert into public.rewards (organization_id, customer_id, program_id, title, kind, expires_at)
        values (p_org, v_ref.referrer_customer_id, v_program.id, v_set.referral_title, 'referral',
                now() + make_interval(days => v_set.referral_validity_days))
        returning id into v_ref_reward;
      end if;
      update public.referrals set status = 'qualified', qualified_at = now(), reward_id = v_ref_reward where id = v_ref.id;
      perform private.write_audit(p_org, 'referral.qualified', 'referral', v_ref.id::text, null,
        jsonb_build_object('referrer', v_ref.referrer_customer_id, 'reward_id', v_ref_reward));
    end if;
  end if;

  perform private.write_audit(p_org, 'visit.recorded', 'visit', v_visit::text, null,
    jsonb_build_object('customer_id', p_customer, 'branch_id', p_branch,
                       'bill_amount_minor', p_bill_minor, 'result', v_result));

  return jsonb_build_object(
    'visit_id', v_visit,
    'result', v_result,
    'progress', private.customer_progress(p_customer),
    'reward_unlocked', case when v_reward.id is null then null else jsonb_build_object(
      'id', v_reward.id, 'title', v_reward.title, 'expires_at', v_reward.expires_at) end
  );
end;
$$;
revoke all on function private.record_visit from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- guest_check_in: 0003 behaviour + referral capture + lazy birthday reward.
-- -----------------------------------------------------------------------------
drop function if exists public.guest_check_in(text, uuid);
create function public.guest_check_in(p_branch_code text, p_diner uuid, p_ref text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_branch    public.branches;
  v_org       public.organizations;
  v_phone     text;
  v_customer  uuid;
  v_is_new    boolean := false;
  v_referrer  uuid;
  v_limit     int;
  v_count     int;
  v_ci        public.check_ins;
  v_code      text;
  v_try       int := 0;
begin
  select * into v_branch from public.branches where public_code = p_branch_code and is_active;
  if not found then
    raise exception 'Branch not found' using errcode = 'P0002', hint = 'branch_not_found';
  end if;

  select * into v_org from public.organizations where id = v_branch.organization_id;
  if v_org.status <> 'active' then
    raise exception 'Restaurant unavailable' using errcode = 'P0001', hint = 'org_inactive';
  end if;

  select phone_e164 into v_phone from public.diners where id = p_diner;
  if not found then
    raise exception 'Diner not found' using errcode = 'P0002';
  end if;

  select id into v_customer from public.customers
    where organization_id = v_org.id and diner_id = p_diner;

  if v_customer is null then
    select p.max_loyalty_members into v_limit
      from public.subscriptions s join public.plans p on p.tier = s.plan
      where s.organization_id = v_org.id;

    if v_limit is not null then
      -- Serialise joins per org so the cap is exact.
      perform pg_advisory_xact_lock(hashtextextended(v_org.id::text, 0));
      select count(*) into v_count from public.customers where organization_id = v_org.id;
      if v_count >= v_limit then
        insert into public.audit_logs (organization_id, actor_type, action, entity_type, entity_id, metadata)
        values (v_org.id, 'diner', 'customer.blocked_by_plan_limit', 'branch', v_branch.id::text,
                jsonb_build_object('limit', v_limit, 'diner_id', p_diner));
        return jsonb_build_object('error', 'member_limit_reached', 'limit', v_limit);
      end if;
    end if;

    insert into public.customers (organization_id, diner_id, phone_e164, first_branch_id)
    values (v_org.id, p_diner, v_phone, v_branch.id)
    returning id into v_customer;
    v_is_new := true;

    -- Only brand-new members can be referred, and never by themselves.
    if p_ref is not null and p_ref ~ '^[A-Z0-9]{6}$' then
      select id into v_referrer from public.customers
        where organization_id = v_org.id and referral_code = p_ref and id <> v_customer;
      if v_referrer is not null then
        insert into public.referrals (organization_id, referrer_customer_id, referee_customer_id)
        values (v_org.id, v_referrer, v_customer);
      end if;
    end if;
  end if;

  perform private.issue_birthday_reward(v_customer);

  -- Reuse a live code at this branch, otherwise mint a new one.
  update public.check_ins set status = 'expired'
    where branch_id = v_branch.id and status = 'pending' and expires_at < now();

  select * into v_ci from public.check_ins
    where customer_id = v_customer and branch_id = v_branch.id and status = 'pending'
    order by created_at desc limit 1;

  if not found then
    loop
      v_try := v_try + 1;
      v_code := lpad((floor(random() * 10000))::int::text, 4, '0');
      begin
        insert into public.check_ins (organization_id, branch_id, customer_id, code)
        values (v_org.id, v_branch.id, v_customer, v_code)
        returning * into v_ci;
        exit;
      exception when unique_violation then
        if v_try >= 20 then
          raise exception 'Could not allocate a check-in code';
        end if;
      end;
    end loop;
  end if;

  return jsonb_build_object(
    'customer_id', v_customer,
    'is_new', v_is_new,
    'check_in', jsonb_build_object('id', v_ci.id, 'code', v_ci.code, 'expires_at', v_ci.expires_at)
  );
end;
$$;
revoke all on function public.guest_check_in from public, anon, authenticated;
grant execute on function public.guest_check_in to service_role;

-- -----------------------------------------------------------------------------
-- guest_card: 0002 payload + birthday, referral, feedback and review fields.
-- -----------------------------------------------------------------------------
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
  v_last      record;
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
    select v.id, v.result, v.created_at, v.reward_id,
           exists (select 1 from public.feedback f where f.visit_id = v.id) as has_feedback
      into v_last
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
      'last_visit', case when v_last.id is null then null else jsonb_build_object(
        'id', v_last.id, 'result', v_last.result, 'created_at', v_last.created_at,
        'reward_id', v_last.reward_id, 'has_feedback', v_last.has_feedback) end
    ) end
  );
end;
$$;
revoke all on function public.guest_card from public, anon, authenticated;
grant execute on function public.guest_card to service_role;

-- -----------------------------------------------------------------------------
-- Guest writes (service role)
-- -----------------------------------------------------------------------------

/* Sets the guest's birthday once (changing it later would allow repeat rewards). */
create or replace function public.guest_set_birthday(p_branch_code text, p_diner uuid, p_month int, p_day int)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_customer public.customers;
  v_reward   uuid;
begin
  if p_month not between 1 and 12 or p_day not between 1 and 31
     or p_day > extract(day from (make_date(2024, p_month, 1) + interval '1 month - 1 day'))::int then
    raise exception 'Invalid date' using errcode = '22023', hint = 'invalid_date';
  end if;

  select c.* into v_customer
  from public.customers c join public.branches b on b.organization_id = c.organization_id
  where b.public_code = p_branch_code and b.is_active and c.diner_id = p_diner
  for update of c;
  if not found then
    raise exception 'Not a member' using errcode = 'P0002';
  end if;
  if v_customer.birthday is not null then
    raise exception 'Birthday already set' using errcode = 'P0001', hint = 'birthday_locked';
  end if;

  -- Year 2000 is a placeholder: only month and day are used.
  update public.customers set birthday = make_date(2000, p_month, p_day) where id = v_customer.id;
  v_reward := private.issue_birthday_reward(v_customer.id);
  return jsonb_build_object('reward_issued', v_reward is not null);
end;
$$;

/* One rating per visit, within 3 days, by the guest who made it. */
create or replace function public.guest_leave_feedback(p_branch_code text, p_diner uuid, p_visit uuid, p_rating int, p_comment text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_visit public.visits;
begin
  if p_rating not between 1 and 5 then
    raise exception 'Invalid rating' using errcode = '22023';
  end if;
  select v.* into v_visit
  from public.visits v
  join public.customers c on c.id = v.customer_id
  join public.branches b on b.organization_id = v.organization_id
  where v.id = p_visit and c.diner_id = p_diner and b.public_code = p_branch_code
    and v.voided_at is null and v.created_at > now() - interval '3 days';
  if not found then
    raise exception 'Visit not found' using errcode = 'P0002';
  end if;

  insert into public.feedback (organization_id, branch_id, customer_id, visit_id, rating, comment)
  values (v_visit.organization_id, v_visit.branch_id, v_visit.customer_id, v_visit.id, p_rating,
          nullif(left(trim(p_comment), 500), ''))
  on conflict (visit_id) do nothing;
end;
$$;

revoke all on function public.guest_set_birthday, public.guest_leave_feedback from public, anon, authenticated;
grant execute on function public.guest_set_birthday, public.guest_leave_feedback to service_role;
