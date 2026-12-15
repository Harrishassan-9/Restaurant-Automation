-- =============================================================================
-- 0014 · Guided setup progress
-- -----------------------------------------------------------------------------
-- New owners go: paywall → welcome → guided setup. Where they are is stored
-- on the restaurant, so signing out mid-setup resumes at the same step.
--   not_started  never opened the guided setup (paywall / welcome next)
--   in_progress  started; setup_step is the step to resume
--   skipped      chose "skip setup" (the dashboard checklist remains)
--   completed    finished the guided setup
-- Owners write it through the existing "organizations: owners update" policy.
-- =============================================================================

alter table public.organizations
  add column setup_status text not null default 'not_started'
    check (setup_status in ('not_started', 'in_progress', 'skipped', 'completed')),
  add column setup_step text
    check (setup_step is null or setup_step in ('card', 'details', 'qr', 'team', 'menu', 'first-stamp'));

-- Restaurants that already finished onboarding shouldn't see the welcome flow.
update public.organizations set setup_status = 'completed' where onboarding_completed_at is not null;
