-- =============================================================================
-- 0012 · Team invitations, branch management, owner insights
-- -----------------------------------------------------------------------------
--   invite_member / revoke_invitation / accept_invitation / remove_member
--     Owners invite managers and staff; managers invite staff to their branch.
--     Seats are capped by plans.max_staff_seats (owner + members + open
--     invites), so an unpaid restaurant hits the paywall on its first invite.
--     The emailed token is random; only its sha256 is stored.
--   create_branch / update_branch
--     Owner only. Branch count is capped by plans.max_branches, and a
--     restaurant always keeps at least one active branch.
--   almost_there        guests exactly one stamp away from a reward
--   staff_customer_card progress + rewards of one guest for the dashboard
--   record_customer_export  audit trail for CSV exports (PII leaves the app)
-- =============================================================================

-- Seat usage for an organization: members plus open, unexpired invitations.
create or replace function private.seats_used(p_org uuid)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select count(*) from public.organization_members where organization_id = p_org)::int
    + (select count(*) from public.invitations
       where organization_id = p_org and accepted_at is null and revoked_at is null and expires_at > now())::int;
$$;
revoke all on function private.seats_used from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Team
-- -----------------------------------------------------------------------------
create or replace function public.invite_member(
  p_org uuid,
  p_email text,
  p_role public.org_role,
  p_branch uuid,
  p_token_hash text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me     public.organization_members;
  v_email  text := lower(trim(p_email));
  v_limit  int;
  v_id     uuid;
begin
  select * into v_me from public.organization_members
    where organization_id = p_org and user_id = (select auth.uid());
  if not found or v_me.role = 'staff' then
    raise exception 'Only owners and managers can invite' using errcode = '42501';
  end if;

  if p_role not in ('manager', 'staff') then
    raise exception 'Invalid role' using errcode = '22023';
  end if;
  -- Managers add staff to the branches they run, never other managers.
  if v_me.role = 'manager' then
    if p_role <> 'staff' then
      raise exception 'Managers can only invite staff' using errcode = '42501', hint = 'role_not_allowed';
    end if;
    if v_me.branch_id is not null and p_branch is distinct from v_me.branch_id then
      raise exception 'Managers can only invite to their branch' using errcode = '42501', hint = 'branch_not_allowed';
    end if;
  end if;

  if p_branch is not null and not exists (
    select 1 from public.branches where id = p_branch and organization_id = p_org and is_active
  ) then
    raise exception 'Branch not found' using errcode = 'P0002';
  end if;

  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Invalid email' using errcode = '22023';
  end if;
  if char_length(coalesce(p_token_hash, '')) <> 64 then
    raise exception 'Invalid token' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.organization_members m join public.profiles p on p.id = m.user_id
    where m.organization_id = p_org and p.email = v_email
  ) then
    raise exception 'Already a member' using errcode = 'P0001', hint = 'already_member';
  end if;

  -- Serialise invites per org so the seat cap is exact.
  perform pg_advisory_xact_lock(hashtextextended('seats:' || p_org::text, 0));

  -- Re-inviting the same email replaces the open invitation (new link).
  update public.invitations set revoked_at = now()
    where organization_id = p_org and email = v_email and accepted_at is null and revoked_at is null;

  select p.max_staff_seats into v_limit
    from public.subscriptions s join public.plans p on p.tier = s.plan
    where s.organization_id = p_org;
  if v_limit is not null and private.seats_used(p_org) >= v_limit then
    raise exception 'Seat limit reached' using errcode = 'P0001', hint = 'seat_limit';
  end if;

  insert into public.invitations (organization_id, email, role, branch_id, token_hash, invited_by)
  values (p_org, v_email, p_role, p_branch, p_token_hash, (select auth.uid()))
  returning id into v_id;

  perform private.write_audit(p_org, 'team.invited', 'invitation', v_id::text, null,
    jsonb_build_object('email', v_email, 'role', p_role, 'branch_id', p_branch));
  return v_id;
end;
$$;

create or replace function public.revoke_invitation(p_invitation uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.invitations;
begin
  select * into v from public.invitations where id = p_invitation for update;
  if not found then
    raise exception 'Invitation not found' using errcode = 'P0002';
  end if;
  if not private.has_org_role(v.organization_id, array['owner', 'manager']::public.org_role[]) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if v.accepted_at is not null or v.revoked_at is not null then
    return;
  end if;
  update public.invitations set revoked_at = now() where id = v.id;
  perform private.write_audit(v.organization_id, 'team.invitation_revoked', 'invitation', v.id::text, null,
    jsonb_build_object('email', v.email));
end;
$$;

-- Called by the invited person right after they verify their email code.
-- Returns the restaurant slug to open.
create or replace function public.accept_invitation(p_token_hash text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user   uuid := (select auth.uid());
  v_email  text;
  v_inv    public.invitations;
  v_slug   text;
begin
  if v_user is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  select * into v_inv from public.invitations where token_hash = p_token_hash for update;
  if not found or v_inv.revoked_at is not null then
    raise exception 'Invitation not found' using errcode = 'P0002', hint = 'invite_invalid';
  end if;

  select slug::text into v_slug from public.organizations where id = v_inv.organization_id;

  -- The link only works for the address it was sent to.
  select email::text into v_email from auth.users where id = v_user;
  if lower(v_email) <> lower(v_inv.email::text) then
    raise exception 'Invitation is for another email' using errcode = '42501', hint = 'invite_wrong_email';
  end if;

  if v_inv.accepted_at is not null then
    if exists (select 1 from public.organization_members where organization_id = v_inv.organization_id and user_id = v_user) then
      return v_slug;
    end if;
    raise exception 'Invitation already used' using errcode = 'P0001', hint = 'invite_invalid';
  end if;
  if v_inv.expires_at < now() then
    raise exception 'Invitation expired' using errcode = 'P0001', hint = 'invite_expired';
  end if;

  insert into public.organization_members (organization_id, user_id, role, branch_id, invited_by)
  values (v_inv.organization_id, v_user, v_inv.role, v_inv.branch_id, v_inv.invited_by)
  on conflict (organization_id, user_id) do nothing;

  update public.invitations set accepted_at = now() where id = v_inv.id;

  perform private.write_audit(v_inv.organization_id, 'team.joined', 'organization_member', v_user::text, null,
    jsonb_build_object('email', v_inv.email, 'role', v_inv.role, 'branch_id', v_inv.branch_id));
  return v_slug;
end;
$$;

create or replace function public.remove_member(p_org uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me     public.organization_members;
  v_them   public.organization_members;
begin
  select * into v_me from public.organization_members where organization_id = p_org and user_id = (select auth.uid());
  select * into v_them from public.organization_members where organization_id = p_org and user_id = p_user for update;
  if v_them.id is null then
    raise exception 'Member not found' using errcode = 'P0002';
  end if;
  if v_them.role = 'owner' then
    raise exception 'The owner cannot be removed' using errcode = 'P0001', hint = 'is_owner';
  end if;
  if v_me.id is null
     or v_me.role = 'staff'
     or (v_me.role = 'manager' and (v_them.role <> 'staff'
         or (v_me.branch_id is not null and v_them.branch_id is distinct from v_me.branch_id))) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  delete from public.organization_members where id = v_them.id;
  perform private.write_audit(p_org, 'team.removed', 'organization_member', p_user::text, to_jsonb(v_them), null);
end;
$$;

-- -----------------------------------------------------------------------------
-- Branches
-- -----------------------------------------------------------------------------
create or replace function public.create_branch(
  p_org uuid,
  p_name text,
  p_address text,
  p_city text,
  p_province public.pk_province,
  p_google_maps_url text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit int;
  v_id    uuid;
begin
  if not private.has_org_role(p_org, array['owner']::public.org_role[]) then
    raise exception 'Only the owner can add branches' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('branches:' || p_org::text, 0));
  select p.max_branches into v_limit
    from public.subscriptions s join public.plans p on p.tier = s.plan
    where s.organization_id = p_org;
  if v_limit is not null
     and (select count(*) from public.branches where organization_id = p_org and is_active) >= v_limit then
    raise exception 'Branch limit reached' using errcode = 'P0001', hint = 'branch_limit';
  end if;

  insert into public.branches (organization_id, name, address, city, province, google_maps_url)
  values (p_org, trim(p_name), nullif(trim(p_address), ''), nullif(trim(p_city), ''), p_province,
          nullif(trim(p_google_maps_url), ''))
  returning id into v_id;

  perform private.write_audit(p_org, 'branch.created', 'branch', v_id::text, null,
    jsonb_build_object('name', p_name, 'city', p_city));
  return v_id;
end;
$$;

create or replace function public.update_branch(
  p_branch uuid,
  p_name text,
  p_address text,
  p_city text,
  p_province public.pk_province,
  p_google_maps_url text,
  p_is_active boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old   public.branches;
  v_limit int;
begin
  select * into v_old from public.branches where id = p_branch for update;
  if not found then
    raise exception 'Branch not found' using errcode = 'P0002';
  end if;
  if not private.has_org_role(v_old.organization_id, array['owner']::public.org_role[]) then
    raise exception 'Only the owner can edit branches' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('branches:' || v_old.organization_id::text, 0));

  if v_old.is_active and not p_is_active and (
    select count(*) from public.branches where organization_id = v_old.organization_id and is_active
  ) <= 1 then
    raise exception 'Keep at least one active branch' using errcode = 'P0001', hint = 'last_branch';
  end if;

  -- Reactivating counts against the plan like a new branch.
  if not v_old.is_active and p_is_active then
    select p.max_branches into v_limit
      from public.subscriptions s join public.plans p on p.tier = s.plan
      where s.organization_id = v_old.organization_id;
    if v_limit is not null
       and (select count(*) from public.branches where organization_id = v_old.organization_id and is_active) >= v_limit then
      raise exception 'Branch limit reached' using errcode = 'P0001', hint = 'branch_limit';
    end if;
  end if;

  update public.branches set
    name            = trim(p_name),
    address         = nullif(trim(p_address), ''),
    city            = nullif(trim(p_city), ''),
    province        = p_province,
    google_maps_url = nullif(trim(p_google_maps_url), ''),
    is_active       = p_is_active
  where id = p_branch;

  perform private.write_audit(v_old.organization_id,
    case when v_old.is_active and not p_is_active then 'branch.deactivated'
         when not v_old.is_active and p_is_active then 'branch.reactivated'
         else 'branch.updated' end,
    'branch', p_branch::text, to_jsonb(v_old),
    jsonb_build_object('name', p_name, 'address', p_address, 'city', p_city, 'is_active', p_is_active));
end;
$$;

-- -----------------------------------------------------------------------------
-- Insights
-- -----------------------------------------------------------------------------

-- Guests exactly one counted visit away from a reward under the current
-- program. Mirrors private.customer_progress (open stamps inside the window).
create or replace function public.almost_there(p_org uuid, p_limit int default 5)
returns table (
  customer_id uuid,
  phone_e164 text,
  display_name text,
  stamps int,
  visits_required int,
  last_visit_at timestamptz,
  marketing_opt_in boolean,
  total_count bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with p as (
    select * from public.loyalty_programs where organization_id = p_org and is_current
  ),
  open_stamps as (
    select v.customer_id, count(*)::int as stamps
    from public.visits v, p
    where v.organization_id = p_org
      and v.result = 'counted' and v.voided_at is null and v.reward_id is null
      and v.created_at >= now() - make_interval(days => p.window_days)
    group by v.customer_id
  )
  select c.id, c.phone_e164, c.display_name, s.stamps, p.visits_required::int,
         c.last_visit_at, c.marketing_opt_in, count(*) over ()
  from open_stamps s
  join public.customers c on c.id = s.customer_id
  cross join p
  where private.is_org_member(p_org)
    and s.stamps = p.visits_required - 1
  order by c.last_visit_at desc nulls last
  limit least(greatest(p_limit, 1), 100);
$$;

create or replace function public.staff_customer_card(p_customer uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_org uuid;
begin
  select organization_id into v_org from public.customers where id = p_customer;
  if v_org is null or not private.is_org_member(v_org) then
    return null;
  end if;
  return jsonb_build_object(
    'progress', private.customer_progress(p_customer),
    'rewards', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'title', r.title, 'unlocked_at', r.unlocked_at, 'expires_at', r.expires_at,
        'redeemed_at', r.redeemed_at,
        'status', case when r.status = 'available' and r.expires_at < now() then 'expired' else r.status::text end
      ) order by r.unlocked_at desc)
      from public.rewards r where r.customer_id = p_customer
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.record_customer_export(p_org uuid, p_rows int)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.has_org_role(p_org, array['owner', 'manager']::public.org_role[]) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  perform private.write_audit(p_org, 'customers.exported', 'organization', p_org::text, null,
    jsonb_build_object('rows', p_rows));
end;
$$;

revoke all on function
  public.invite_member, public.revoke_invitation, public.accept_invitation, public.remove_member,
  public.create_branch, public.update_branch,
  public.almost_there, public.staff_customer_card, public.record_customer_export
from public, anon;
grant execute on function
  public.invite_member, public.revoke_invitation, public.accept_invitation, public.remove_member,
  public.create_branch, public.update_branch,
  public.almost_there, public.staff_customer_card, public.record_customer_export
to authenticated;

-- Team page lists open invitations per restaurant (and seats_used counts them).
create index if not exists invitations_org_open_idx
  on public.invitations (organization_id, created_at desc)
  where accepted_at is null and revoked_at is null;
