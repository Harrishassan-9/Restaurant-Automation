-- =============================================================================
-- 0018 · Security hardening (least privilege for the API roles)
-- -----------------------------------------------------------------------------
-- RLS decides *which rows* a user may touch; these grants decide *which
-- columns*. Before this, row-level "owners update" policies let a signed-in
-- owner write any column of their own rows through the Data API, e.g.:
--   * organizations.status   → lift a suspension set by the platform admin
--   * branches insert/is_active → exceed the plan's branch limit
--   * customers counters     → rewrite a guest's visits or spend
--   * profiles.email         → claim another address in lookups
-- Multi-step writes already go through SECURITY DEFINER RPCs (which run as
-- the function owner and are unaffected by these grants).
-- =============================================================================

-- organizations: only the settings the app edits.
revoke insert, update, delete on public.organizations from authenticated;
grant update (
  name, city, phone, brand_color, logo_path, setup_status, setup_step,
  ordering_enabled, tax_authority, ntn, strn, tax_rate_cash_bps, tax_rate_card_bps,
  service_charge_bps, invoice_prefix
) on public.organizations to authenticated;

-- branches: created and edited only through create_branch / update_branch (plan limits).
revoke insert, update, delete on public.branches from authenticated;
grant update (google_review_url) on public.branches to authenticated;

-- customers: staff may name a guest; counters change only in record_visit / void_visit.
revoke insert, update, delete on public.customers from authenticated;
grant update (display_name) on public.customers to authenticated;

-- profiles: your own name and phone; email mirrors auth.users.
revoke insert, update, delete on public.profiles from authenticated;
grant update (full_name, phone) on public.profiles to authenticated;

-- Tables written only by RPCs, the Stripe webhook or the server (service role).
revoke insert, update, delete on
  public.subscriptions, public.organization_members, public.invitations, public.loyalty_programs,
  public.check_ins, public.visits, public.rewards, public.audit_logs, public.plans, public.platform_admins,
  public.stripe_events, public.orders, public.order_items, public.referrals, public.feedback,
  public.messages, public.invoices, public.diners, public.diner_devices, public.otp_challenges,
  public.auth_otp_events, public.contact_messages
from authenticated;

-- The anonymous role reads nothing but public pricing.
revoke all on all tables in schema public from anon;
grant select on public.plans to anon;

-- Future objects start closed; every grant is explicit in its migration.
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke execute on functions from public, anon;

-- Functions: nothing in public is callable without a session.
do $$
declare r record;
begin
  for r in
    select p.oid::regprocedure as sig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f'
  loop
    execute format('revoke execute on function %s from public, anon', r.sig);
  end loop;
end $$;

-- The server's service-role calls must not depend on the PUBLIC grant revoked above.
grant execute on all functions in schema public to service_role;
