-- =============================================================================
-- 0004 · Pricing: one free plan + one paid plan
-- -----------------------------------------------------------------------------
--   starter  Free          1 branch, 100 loyalty members, 2 staff seats
--   pro      $199 / month  per restaurant, everything unlimited
--
-- The 'growth' enum value is kept (Postgres cannot drop enum values) but has no
-- plan row, so it can never be assigned (subscriptions.plan → plans.tier FK).
-- stripe_price_id is filled per environment by `npm run stripe:setup`.
-- =============================================================================

delete from public.plans where tier = 'growth';

update public.plans set
  name                = 'Starter',
  tagline             = 'A digital stamp card for one branch. Free forever.',
  price_minor         = 0,
  currency            = 'USD',
  sort_order          = 1
where tier = 'starter';

update public.plans set
  name                = 'Pro',
  tagline             = 'Turn every first-timer into a regular, automatically.',
  price_minor         = 19900,
  currency            = 'USD',
  max_branches        = null,
  max_loyalty_members = null,
  max_staff_seats     = null,
  sort_order          = 2
where tier = 'pro';

comment on column public.subscriptions.branch_quantity is
  'Reserved for per-branch pricing; the Pro plan is billed per restaurant (quantity 1).';
