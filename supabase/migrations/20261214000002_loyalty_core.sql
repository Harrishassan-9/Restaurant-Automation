-- =============================================================================
-- 0002 · Loyalty core
-- -----------------------------------------------------------------------------
--   diners            platform-wide identity of a guest (verified phone)
--   diner_devices     remembered devices (90-day signed cookie, revocable)
--   otp_challenges    phone one-time codes (hashed)
--   customers         tenant-scoped view of a diner (consent, stats)
--   loyalty_programs  versioned, immutable rule sets
--   check_ins         4-digit code the guest shows the cashier
--   visits            every recorded bill, counted or not (+ reason)
--   rewards           unlocked rewards with snapshot title + expiry
--
-- Diner-facing flows run server-side with the service role (guests never get a
-- Supabase Auth session); staff-facing flows run as the signed-in user under
-- RLS and call SECURITY DEFINER RPCs that re-check permissions.
-- =============================================================================

create type public.check_in_status as enum ('pending', 'claimed', 'expired', 'cancelled');
create type public.visit_result as enum ('counted', 'below_minimum_spend', 'daily_limit_reached');
create type public.reward_status as enum ('available', 'redeemed', 'expired', 'void');

-- -----------------------------------------------------------------------------
-- diners · global guest identity (service role only)
-- -----------------------------------------------------------------------------
create table public.diners (
  id                uuid primary key default gen_random_uuid(),
  phone_e164        text not null unique check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  created_at        timestamptz not null default now(),
  last_verified_at  timestamptz not null default now()
);

create table public.diner_devices (
  id            uuid primary key default gen_random_uuid(),
  diner_id      uuid not null references public.diners (id) on delete cascade,
  token_hash    text not null unique,        -- sha256 of the cookie token
  user_agent    text,
  created_at    timestamptz not null default now(),
  last_seen_at  timestamptz not null default now(),
  expires_at    timestamptz not null default now() + interval '90 days',
  revoked_at    timestamptz
);
create index diner_devices_diner_idx on public.diner_devices (diner_id);

create table public.otp_challenges (
  id            uuid primary key default gen_random_uuid(),
  phone_e164    text not null,
  code_hash     text not null,
  attempts      smallint not null default 0,
  channel       text not null default 'sms' check (channel in ('whatsapp', 'sms', 'dev')),
  ip_address    inet,
  expires_at    timestamptz not null default now() + interval '5 minutes',
  consumed_at   timestamptz,
  created_at    timestamptz not null default now()
);
-- Rate limiting (3 per number per 10 min) scans this index.
create index otp_challenges_phone_created_idx on public.otp_challenges (phone_e164, created_at desc);

-- -----------------------------------------------------------------------------
-- customers · a diner as seen by one restaurant
-- -----------------------------------------------------------------------------
create table public.customers (
  id                     uuid primary key default gen_random_uuid(),
  organization_id        uuid not null references public.organizations (id) on delete cascade,
  diner_id               uuid not null references public.diners (id) on delete cascade,
  phone_e164             text not null,      -- tenant copy, so RLS reads stay in-tenant
  display_name           text check (char_length(display_name) <= 80),
  birthday               date,
  marketing_opt_in       boolean not null default false,
  marketing_opt_in_at    timestamptz,
  marketing_opt_out_at   timestamptz,
  first_branch_id        uuid,
  total_visits           int not null default 0,      -- every recorded bill
  counted_visits         int not null default 0,      -- bills that earned a stamp
  total_spend_minor      bigint not null default 0,
  last_visit_at          timestamptz,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  unique (organization_id, diner_id),
  unique (organization_id, id),
  foreign key (organization_id, first_branch_id)
    references public.branches (organization_id, id) on delete set null (first_branch_id)
);
create index customers_org_created_idx on public.customers (organization_id, created_at desc);
create index customers_org_last_visit_idx on public.customers (organization_id, last_visit_at desc nulls last);
create index customers_org_phone_idx on public.customers (organization_id, phone_e164);

create trigger customers_touch before update on public.customers
  for each row execute function private.touch_updated_at();

-- -----------------------------------------------------------------------------
-- loyalty_programs · immutable versions; editing inserts a new current version
-- -----------------------------------------------------------------------------
create table public.loyalty_programs (
  id                     uuid primary key default gen_random_uuid(),
  organization_id        uuid not null references public.organizations (id) on delete cascade,
  version                int not null,
  visits_required        smallint not null check (visits_required between 2 and 20),
  window_days            smallint not null check (window_days between 7 and 180),
  min_spend_minor        bigint not null default 0 check (min_spend_minor >= 0),
  reward_title           text not null check (char_length(reward_title) between 2 and 60),
  reward_description     text check (char_length(reward_description) <= 200),
  reward_validity_days   smallint not null check (reward_validity_days between 7 and 90),
  is_current             boolean not null default true,
  created_by             uuid references auth.users (id) on delete set null,
  created_at             timestamptz not null default now(),
  unique (organization_id, version),
  unique (organization_id, id)
);
create unique index loyalty_programs_one_current
  on public.loyalty_programs (organization_id) where is_current;

-- -----------------------------------------------------------------------------
-- check_ins · guest shows a 4-digit code, cashier enters it with the bill
-- -----------------------------------------------------------------------------
create table public.check_ins (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  branch_id        uuid not null,
  customer_id      uuid not null,
  code             char(4) not null check (code ~ '^[0-9]{4}$'),
  status           public.check_in_status not null default 'pending',
  expires_at       timestamptz not null default now() + interval '30 minutes',
  claimed_at       timestamptz,
  claimed_by       uuid references auth.users (id) on delete set null,
  created_at       timestamptz not null default now(),
  foreign key (organization_id, branch_id)
    references public.branches (organization_id, id) on delete cascade,
  foreign key (organization_id, customer_id)
    references public.customers (organization_id, id) on delete cascade
);
-- A code is unique among pending check-ins of a branch.
create unique index check_ins_pending_code_unique
  on public.check_ins (branch_id, code) where status = 'pending';
create index check_ins_customer_idx on public.check_ins (customer_id, created_at desc);
create index check_ins_branch_created_idx on public.check_ins (organization_id, branch_id, created_at desc);

-- -----------------------------------------------------------------------------
-- rewards
-- -----------------------------------------------------------------------------
create table public.rewards (
  id                   uuid primary key default gen_random_uuid(),
  organization_id      uuid not null references public.organizations (id) on delete cascade,
  customer_id          uuid not null,
  program_id           uuid not null,
  title                text not null,            -- snapshot: survives program edits
  status               public.reward_status not null default 'available',
  unlocked_at          timestamptz not null default now(),
  expires_at           timestamptz not null,
  redeemed_at          timestamptz,
  redeemed_by          uuid references auth.users (id) on delete set null,
  redeemed_branch_id   uuid,
  created_at           timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, customer_id)
    references public.customers (organization_id, id) on delete cascade,
  foreign key (organization_id, program_id)
    references public.loyalty_programs (organization_id, id),
  foreign key (organization_id, redeemed_branch_id)
    references public.branches (organization_id, id) on delete set null (redeemed_branch_id)
);
create index rewards_customer_status_idx on public.rewards (customer_id, status, expires_at);
create index rewards_org_status_idx on public.rewards (organization_id, status, unlocked_at desc);

-- -----------------------------------------------------------------------------
-- visits · one row per bill recorded against a guest
-- -----------------------------------------------------------------------------
create table public.visits (
  id                  uuid primary key default gen_random_uuid(),
  organization_id     uuid not null references public.organizations (id) on delete cascade,
  branch_id           uuid not null,
  customer_id         uuid not null,
  program_id          uuid not null,
  check_in_id         uuid references public.check_ins (id) on delete set null,
  bill_amount_minor   bigint not null check (bill_amount_minor >= 0),
  result              public.visit_result not null,
  business_date       date not null,             -- local date in the org timezone
  reward_id           uuid,                      -- set when this stamp was used to unlock a reward
  recorded_by         uuid references auth.users (id) on delete set null,
  voided_at           timestamptz,
  voided_by           uuid references auth.users (id) on delete set null,
  void_reason         text,
  created_at          timestamptz not null default now(),
  foreign key (organization_id, branch_id)
    references public.branches (organization_id, id) on delete cascade,
  foreign key (organization_id, customer_id)
    references public.customers (organization_id, id) on delete cascade,
  foreign key (organization_id, program_id)
    references public.loyalty_programs (organization_id, id),
  foreign key (organization_id, reward_id)
    references public.rewards (organization_id, id) on delete set null (reward_id)
);
-- PRD LY-03: at most one counted visit per guest per restaurant per day.
create unique index visits_one_counted_per_day
  on public.visits (organization_id, customer_id, business_date)
  where result = 'counted' and voided_at is null;
-- Progress lookup: open (unconsumed) stamps of a guest.
create index visits_open_stamps_idx
  on public.visits (customer_id, created_at)
  where result = 'counted' and voided_at is null and reward_id is null;
create index visits_org_created_idx on public.visits (organization_id, created_at desc);
create index visits_branch_created_idx on public.visits (organization_id, branch_id, created_at desc);

-- =============================================================================
-- Internal loyalty functions
-- =============================================================================

-- Current progress of a guest against the current program.
-- Stamps carry over when a program is edited; unlocked rewards keep their own
-- snapshot terms (title + expiry).
create or replace function private.customer_progress(p_customer uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with c as (
    select organization_id from public.customers where id = p_customer
  ),
  p as (
    select lp.* from public.loyalty_programs lp, c
    where lp.organization_id = c.organization_id and lp.is_current
  ),
  s as (
    select count(*)::int as stamps, min(v.created_at) as oldest
    from public.visits v, p
    where v.customer_id = p_customer
      and v.result = 'counted'
      and v.voided_at is null
      and v.reward_id is null
      and v.created_at >= now() - make_interval(days => p.window_days)
  )
  select jsonb_build_object(
    'program_id', p.id,
    'visits_required', p.visits_required,
    'stamps', least(s.stamps, p.visits_required),
    'remaining', greatest(p.visits_required - s.stamps, 0),
    'oldest_stamp_expires_at', s.oldest + make_interval(days => p.window_days)
  )
  from p, s;
$$;

-- Records a bill and applies every loyalty rule atomically.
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

revoke all on function private.customer_progress, private.record_visit from public, anon, authenticated;

-- =============================================================================
-- Staff / owner RPCs (authenticated, permission re-checked inside)
-- =============================================================================

-- Create or edit the program. Editing = new immutable version.
create or replace function public.save_loyalty_program(
  p_org uuid,
  p_visits_required int,
  p_window_days int,
  p_min_spend_minor bigint,
  p_reward_title text,
  p_reward_description text,
  p_reward_validity_days int
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old  public.loyalty_programs;
  v_id   uuid;
begin
  if not private.has_org_role(p_org, array['owner']::public.org_role[]) then
    raise exception 'Only the owner can change the loyalty program' using errcode = '42501';
  end if;

  select * into v_old from public.loyalty_programs
    where organization_id = p_org and is_current
    for update;

  update public.loyalty_programs set is_current = false
    where organization_id = p_org and is_current;

  insert into public.loyalty_programs
    (organization_id, version, visits_required, window_days, min_spend_minor,
     reward_title, reward_description, reward_validity_days, created_by)
  values
    (p_org, coalesce(v_old.version, 0) + 1, p_visits_required, p_window_days, p_min_spend_minor,
     trim(p_reward_title), nullif(trim(p_reward_description), ''), p_reward_validity_days,
     (select auth.uid()))
  returning id into v_id;

  update public.organizations
    set onboarding_completed_at = coalesce(onboarding_completed_at, now())
    where id = p_org;

  perform private.write_audit(p_org,
    case when v_old.id is null then 'loyalty.program.created' else 'loyalty.program.updated' end,
    'loyalty_program', v_id::text,
    case when v_old.id is null then null else to_jsonb(v_old) end,
    jsonb_build_object('visits_required', p_visits_required, 'window_days', p_window_days,
      'min_spend_minor', p_min_spend_minor, 'reward_title', p_reward_title,
      'reward_validity_days', p_reward_validity_days));

  return v_id;
end;
$$;

-- Cashier enters the guest's 4-digit code + bill amount.
create or replace function public.claim_check_in(
  p_branch uuid,
  p_code text,
  p_bill_minor bigint
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ci      public.check_ins;
  v_result  jsonb;
begin
  select * into v_ci from public.check_ins
    where branch_id = p_branch and code = p_code and status = 'pending'
    for update;

  if not found then
    raise exception 'Code not found' using errcode = 'P0002', hint = 'code_not_found';
  end if;

  if not private.can_access_branch(v_ci.organization_id, p_branch) then
    raise exception 'Not allowed for this branch' using errcode = '42501';
  end if;

  if v_ci.expires_at < now() then
    update public.check_ins set status = 'expired' where id = v_ci.id;
    raise exception 'Code expired' using errcode = 'P0001', hint = 'code_expired';
  end if;

  if p_bill_minor is null or p_bill_minor < 0 then
    raise exception 'Invalid bill amount' using errcode = '22023';
  end if;

  update public.check_ins
    set status = 'claimed', claimed_at = now(), claimed_by = (select auth.uid())
    where id = v_ci.id;

  v_result := private.record_visit(v_ci.organization_id, p_branch, v_ci.customer_id, p_bill_minor, v_ci.id);

  return v_result || jsonb_build_object(
    'customer', (select jsonb_build_object('id', id, 'display_name', display_name, 'phone_e164', phone_e164)
                 from public.customers where id = v_ci.customer_id)
  );
end;
$$;

-- Cashier applies an unlocked reward to the current bill.
create or replace function public.redeem_reward(p_reward uuid, p_branch uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_r public.rewards;
begin
  select * into v_r from public.rewards where id = p_reward for update;
  if not found then
    raise exception 'Reward not found' using errcode = 'P0002';
  end if;
  if not private.can_access_branch(v_r.organization_id, p_branch) then
    raise exception 'Not allowed for this branch' using errcode = '42501';
  end if;
  if v_r.status <> 'available' then
    raise exception 'Reward is %', v_r.status using errcode = 'P0001', hint = 'reward_not_available';
  end if;
  if v_r.expires_at < now() then
    update public.rewards set status = 'expired' where id = v_r.id;
    raise exception 'Reward expired' using errcode = 'P0001', hint = 'reward_expired';
  end if;

  update public.rewards set
    status = 'redeemed', redeemed_at = now(),
    redeemed_by = (select auth.uid()), redeemed_branch_id = p_branch
  where id = v_r.id
  returning * into v_r;

  perform private.write_audit(v_r.organization_id, 'reward.redeemed', 'reward', v_r.id::text,
    null, jsonb_build_object('branch_id', p_branch));

  return to_jsonb(v_r);
end;
$$;

-- Manager voids a mistaken visit (only while its stamp is unused).
create or replace function public.void_visit(p_visit uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.visits;
begin
  select * into v from public.visits where id = p_visit for update;
  if not found then
    raise exception 'Visit not found' using errcode = 'P0002';
  end if;
  if not private.has_org_role(v.organization_id, array['owner', 'manager']::public.org_role[])
     or not private.can_access_branch(v.organization_id, v.branch_id) then
    raise exception 'Only a manager can void visits' using errcode = '42501';
  end if;
  if v.voided_at is not null then
    return;
  end if;
  if v.reward_id is not null then
    raise exception 'This stamp already unlocked a reward' using errcode = 'P0001', hint = 'stamp_consumed';
  end if;
  if char_length(coalesce(trim(p_reason), '')) < 3 then
    raise exception 'A reason is required' using errcode = '22023';
  end if;

  update public.visits
    set voided_at = now(), voided_by = (select auth.uid()), void_reason = trim(p_reason)
    where id = p_visit;

  update public.customers set
    total_visits      = greatest(total_visits - 1, 0),
    counted_visits    = greatest(counted_visits - (v.result = 'counted')::int, 0),
    total_spend_minor = greatest(total_spend_minor - v.bill_amount_minor, 0)
  where id = v.customer_id;

  perform private.write_audit(v.organization_id, 'visit.voided', 'visit', v.id::text,
    to_jsonb(v), jsonb_build_object('reason', p_reason));
end;
$$;

revoke all on function
  public.save_loyalty_program, public.claim_check_in, public.redeem_reward, public.void_visit
from public, anon;
grant execute on function
  public.save_loyalty_program, public.claim_check_in, public.redeem_reward, public.void_visit
to authenticated;

-- =============================================================================
-- Guest RPCs (service role only — called by our server after phone OTP)
-- =============================================================================

-- Joins the guest to the restaurant (if needed) and issues a 4-digit check-in.
create or replace function public.guest_check_in(p_branch_code text, p_diner uuid)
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
    -- Plan limit on loyalty members (paywall signal for the owner).
    select p.max_loyalty_members into v_limit
      from public.subscriptions s join public.plans p on p.tier = s.plan
      where s.organization_id = v_org.id;

    if v_limit is not null then
      -- Serialise joins per org so the cap is exact.
      perform pg_advisory_xact_lock(hashtextextended(v_org.id::text, 0));
      select count(*) into v_count from public.customers where organization_id = v_org.id;
      if v_count >= v_limit then
        insert into public.audit_logs (organization_id, actor_type, action, entity_type, metadata)
        values (v_org.id, 'diner', 'customer.blocked_by_plan_limit', 'branch',
                jsonb_build_object('branch_id', v_branch.id, 'limit', v_limit));
        raise exception 'Member limit reached' using errcode = 'P0001', hint = 'member_limit_reached';
      end if;
    end if;

    insert into public.customers (organization_id, diner_id, phone_e164, first_branch_id)
    values (v_org.id, p_diner, v_phone, v_branch.id)
    returning id into v_customer;
  end if;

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
    'check_in', jsonb_build_object('id', v_ci.id, 'code', v_ci.code, 'expires_at', v_ci.expires_at)
  );
end;
$$;

-- Everything the guest card needs, in one round trip.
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
begin
  select * into v_branch from public.branches where public_code = p_branch_code and is_active;
  if not found then
    return null;
  end if;
  select * into v_org from public.organizations where id = v_branch.organization_id;
  select * into v_program from public.loyalty_programs
    where organization_id = v_org.id and is_current;

  if p_diner is not null then
    select * into v_customer from public.customers
      where organization_id = v_org.id and diner_id = p_diner;
  end if;

  return jsonb_build_object(
    'restaurant', jsonb_build_object(
      'name', v_org.name, 'brand_color', v_org.brand_color, 'logo_path', v_org.logo_path,
      'currency', v_org.currency, 'status', v_org.status),
    'branch', jsonb_build_object('id', v_branch.id, 'name', v_branch.name,
      'google_maps_url', v_branch.google_maps_url),
    'program', case when v_program.id is null then null else jsonb_build_object(
      'visits_required', v_program.visits_required, 'window_days', v_program.window_days,
      'min_spend_minor', v_program.min_spend_minor, 'reward_title', v_program.reward_title,
      'reward_description', v_program.reward_description,
      'reward_validity_days', v_program.reward_validity_days) end,
    'member', case when v_customer.id is null then null else jsonb_build_object(
      'customer_id', v_customer.id,
      'display_name', v_customer.display_name,
      'marketing_opt_in', v_customer.marketing_opt_in,
      'progress', private.customer_progress(v_customer.id),
      'rewards', coalesce((
        select jsonb_agg(jsonb_build_object('id', r.id, 'title', r.title, 'expires_at', r.expires_at)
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
      'last_visit', (
        select jsonb_build_object('result', v.result, 'created_at', v.created_at,
                                  'reward_id', v.reward_id)
        from public.visits v
        where v.customer_id = v_customer.id and v.voided_at is null
        order by v.created_at desc limit 1
      )
    ) end
  );
end;
$$;

revoke all on function public.guest_check_in, public.guest_card from public, anon, authenticated;
grant execute on function public.guest_check_in, public.guest_card to service_role;

-- =============================================================================
-- Row Level Security
-- =============================================================================
alter table public.diners            enable row level security;
alter table public.diner_devices     enable row level security;
alter table public.otp_challenges    enable row level security;
alter table public.customers         enable row level security;
alter table public.loyalty_programs  enable row level security;
alter table public.check_ins         enable row level security;
alter table public.visits            enable row level security;
alter table public.rewards           enable row level security;

revoke all on
  public.diners, public.diner_devices, public.otp_challenges, public.customers,
  public.loyalty_programs, public.check_ins, public.visits, public.rewards
from anon;

-- diners, diner_devices, otp_challenges: no policies → service role only.

create policy "customers: members read" on public.customers
  for select to authenticated
  using ((select private.is_org_member(organization_id)));
create policy "customers: owners and managers update" on public.customers
  for update to authenticated
  using ((select private.has_org_role(organization_id, array['owner', 'manager']::public.org_role[])))
  with check ((select private.has_org_role(organization_id, array['owner', 'manager']::public.org_role[])));

create policy "loyalty_programs: members read" on public.loyalty_programs
  for select to authenticated
  using ((select private.is_org_member(organization_id)));

create policy "check_ins: branch members read" on public.check_ins
  for select to authenticated
  using ((select private.can_access_branch(organization_id, branch_id)));

create policy "visits: branch members read" on public.visits
  for select to authenticated
  using ((select private.can_access_branch(organization_id, branch_id)));

create policy "rewards: members read" on public.rewards
  for select to authenticated
  using ((select private.is_org_member(organization_id)));
