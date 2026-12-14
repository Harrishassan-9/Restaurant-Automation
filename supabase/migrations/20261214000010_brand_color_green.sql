-- =============================================================================
-- 0010 · Default card colour follows the new brand (logo green)
-- =============================================================================

alter table public.organizations alter column brand_color set default '#0B8A5E';

-- Restaurants still on the old default get the new one; custom colours are kept.
update public.organizations set brand_color = '#0B8A5E' where upper(brand_color) = '#E8590C';
