-- =============================================================================
-- 0008 · Paid-only pricing
-- -----------------------------------------------------------------------------
-- There is no free plan. A registered restaurant can design its card and see
-- the live preview, but guests can only join once the restaurant activates Pro
-- ($199 / month). The 'starter' tier now represents "not subscribed":
--   * hidden from public pricing
--   * 0 loyalty members → guest_check_in returns member_limit_reached and logs
--     the blocked join, which powers the "go live" paywall on the dashboard
-- =============================================================================

update public.plans set
  name                = 'Not active',
  tagline             = 'Subscribe to Pro to put your loyalty card live.',
  price_minor         = 0,
  max_branches        = 1,
  max_loyalty_members = 0,
  max_staff_seats     = 1,
  is_public           = false,
  sort_order          = 0
where tier = 'starter';

update public.plans set
  tagline    = 'Everything you need to turn first-time diners into regulars.',
  sort_order = 1
where tier = 'pro';
