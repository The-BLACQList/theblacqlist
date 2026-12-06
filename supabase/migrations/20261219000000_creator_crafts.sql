-- =============================================================================
-- Musicians & Singers, Dancers & Choreographers (ticket 326)
-- =============================================================================
-- The founder widened Creators to people who make work (2026-12-06): "I want
-- creators to include people who create, like photographers, designers,
-- dancers, singers, artists, etc." Photographers, designers, artists, writers
-- and music producers already had subcategories. Singers and dancers did not:
-- the closest were DJs & Live Music (a party booking) and Dance Studios (a
-- place). The founder picked two new subcategories under Creative & Media:
--
--   Creative & Media > Musicians & Singers
--   Creative & Media > Dancers & Choreographers
--
-- Both are on the Creators tab (lib/listings/type-shortcuts.ts
-- CREATOR_CRAFT_SLUGS). Both start empty; an admin moves pages in later.
--
-- Additive only, the same pattern as 20261208000000_laundry_dry_cleaning.
-- The ids match supabase/seed.sql so every environment agrees, and the parent
-- is looked up by slug. Roles follow the parent (Creative & Media is local
-- only on prod and staging, 2026-12-06), as part 6 of the 313 reshape does.
-- ON CONFLICT (slug) DO NOTHING makes a re-run a no-op.
--
-- Rollback. listings.category_id is ON DELETE RESTRICT, so the delete fails
-- while any listing uses them. Move those listings out first, then:
--   SELECT c.slug, count(l.id) FROM categories c
--     LEFT JOIN listings l ON l.category_id = c.id
--    WHERE c.slug IN ('musicians-singers', 'dancers-choreographers')
--    GROUP BY c.slug;
--   DELETE FROM categories WHERE slug IN ('musicians-singers', 'dancers-choreographers');
-- The app skips a slug it cannot find, so the code runs with or without them.
-- =============================================================================

INSERT INTO categories (
  id, name, slug, parent_id, display_order, is_active, description,
  default_level, allowed_levels
)
SELECT v.id::uuid, v.name, v.slug, p.id, v.display_order, true, v.description,
       p.default_level, p.allowed_levels
FROM (VALUES
  ('c0000002-0006-0000-0000-000000000011', 'Musicians & Singers',      'musicians-singers',      'creative-media', 11, 'Singers, rappers, bands and musicians to book or follow.'),
  ('c0000002-0006-0000-0000-000000000012', 'Dancers & Choreographers', 'dancers-choreographers', 'creative-media', 12, 'Dancers and choreographers for shows, videos and events.')
) AS v (id, name, slug, parent_slug, display_order, description)
JOIN categories p ON p.slug = v.parent_slug AND p.parent_id IS NULL
ON CONFLICT (slug) DO NOTHING;
