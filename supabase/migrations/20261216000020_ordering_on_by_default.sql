-- =============================================================================
-- Table ordering from the QR is on by default.
-- It still only works once the restaurant is on Pro and has tables
-- (guest_place_order checks both), so a fresh, unpaid restaurant can't take
-- orders by accident. Owners can still switch it off in Settings.
--
-- Existing restaurants are switched on too: when this shipped every one of
-- them had the old "off" default, none had turned it off on purpose.
-- =============================================================================

alter table public.organizations alter column ordering_enabled set default true;

update public.organizations set ordering_enabled = true where not ordering_enabled;
