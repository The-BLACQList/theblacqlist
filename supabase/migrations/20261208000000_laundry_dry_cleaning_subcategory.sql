-- =============================================================================
-- Laundry & Dry Cleaning subcategory (ticket 294)
-- =============================================================================
-- The founder asked for Black-owned cleaners, laundry services, home
-- organizers and home installers (2026-11-29). Cleaning, organizing, smart
-- home installation, landscaping and handyman work already had a home under
-- Home & Living. Laundromats, dry cleaners and wash-and-fold services did not:
-- the closest was Tailoring & Alterations. The founder picked one new
-- subcategory under Home & Living.
--
--   Home & Living > Laundry & Dry Cleaning
--
-- Additive only, the same pattern as 20261205000000_bath_body_subcategory.
-- The id matches supabase/seed.sql so every environment agrees, and the parent
-- is looked up by slug so a project whose parents were seeded with other ids
-- still gets the right link. ON CONFLICT (slug) DO NOTHING makes a re-run a
-- no-op. Existing listings move in through scripts/ops/suggest-subcategories.ts
-- --into=laundry-dry-cleaning and apply-subcategories.ts once the founder
-- approves the CSV, not here.
--
-- Rollback. listings.category_id is ON DELETE RESTRICT, so the delete fails
-- while any listing uses it. Move those listings out first, then:
--   SELECT count(*) FROM listings l JOIN categories c ON c.id = l.category_id
--    WHERE c.slug = 'laundry-dry-cleaning';
--   DELETE FROM categories WHERE slug = 'laundry-dry-cleaning';
-- =============================================================================

INSERT INTO categories (id, name, slug, parent_id, display_order, is_active)
SELECT v.id::uuid, v.name, v.slug, p.id, v.display_order, true
FROM (VALUES
  ('c0000002-0007-0000-0000-000000000009', 'Laundry & Dry Cleaning', 'laundry-dry-cleaning', 'home-living', 9)
) AS v (id, name, slug, parent_slug, display_order)
JOIN categories p ON p.slug = v.parent_slug AND p.parent_id IS NULL
ON CONFLICT (slug) DO NOTHING;
