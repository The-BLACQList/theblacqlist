-- =============================================================================
-- Maker roles (ticket 327)
-- =============================================================================
-- Founder pick 2026-12-06, "Fix 7 + Bath & Body": the role words are Growers
-- & Raw Goods, Makers, Suppliers and Shop or Service (the `local` key, which
-- goes unsaid). Prod had 0 Makers. These 7 unclaimed pages make the product
-- you buy, so they become Maker:
--
--   4 candle makers, already in Candles & Home Fragrance (which defaults to
--   maker): they sat at local because the default only fills on INSERT and
--   they were filed there after they were created.
--   3 Bath & Body makers: Bubble Bistro, Hanahana Beauty, Papa Rozier Farms.
--
-- Bath & Body's default role becomes maker, so a new page filed there starts
-- as a Maker. King & Queen Emporium and the 3 Handmade boutiques were checked
-- and are shops, so they stay Shop or Service.
--
-- Checked against the triggers and CHECKs on both tables:
--   * categories_allowed_levels_check needs default_level in allowed_levels.
--     Bath & Body allows maker, supplier, local on staging and prod; the
--     guard below makes a database without maker allowed a no-op, not an error.
--   * listings_primary_level_check: 'maker' is one of the four.
--   * listings_extra_levels_check: the main role can't repeat as an extra.
--     All 7 have no extras on staging and prod; the guard below skips any
--     row that has maker as an extra rather than fail.
--   * a0_listings_owner_guard, a1_listings_peak_tier and
--     a2_listings_standing_guard pass system writers (anything but
--     authenticated/anon), so this runs without an auth context.
--     listings_on_subcategory_guard fires only on status or category_id.
--     listings_fill_primary_level is INSERT only. The ticket 245 audit
--     trigger is on admin_audit_log, not listings.
--   * Only unclaimed pages (owner_user_id IS NULL) that are still local and
--     not deleted change: an owner's own pick is never overwritten.
--
-- Expected: 1 category row, 7 listing rows, on staging and on prod.
-- Safe to re-run: a second run changes nothing.
--
-- DOWN (rollback):
--   UPDATE listings SET primary_level = 'local'
--    WHERE slug IN ('bubble-bistro', 'hanahana-beauty-chi', 'papa-rozier-farms',
--                   'black-luxe-candle-co-chi', 'guillory-candle-co-hou',
--                   'mount-airy-candle-co', 'simply-scents-candle-co-hou')
--      AND owner_user_id IS NULL AND primary_level = 'maker';
--   UPDATE categories SET default_level = 'local'
--    WHERE slug = 'bath-body' AND 'local' = ANY (allowed_levels);
-- =============================================================================

UPDATE categories
SET default_level = 'maker'
WHERE slug = 'bath-body'
  AND 'maker' = ANY (allowed_levels)
  AND default_level IS DISTINCT FROM 'maker';

UPDATE listings
SET primary_level = 'maker'
WHERE slug IN (
    'bubble-bistro',
    'hanahana-beauty-chi',
    'papa-rozier-farms',
    'black-luxe-candle-co-chi',
    'guillory-candle-co-hou',
    'mount-airy-candle-co',
    'simply-scents-candle-co-hou'
  )
  AND owner_user_id IS NULL
  AND primary_level = 'local'
  AND deleted_at IS NULL
  AND NOT ('maker' = ANY (extra_levels));
