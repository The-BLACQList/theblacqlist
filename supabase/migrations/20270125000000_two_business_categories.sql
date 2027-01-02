-- =============================================================================
-- Architects & Engineers, and Business Supplies & Wholesale (ticket 511)
-- =============================================================================
-- Founder 2027-01-01: "add the new categories". National seeding found certified
-- Black-owned firms with no category that fits: architects and engineers, and
-- companies that sell supplies to other businesses. Both go under Professional
-- Services.
--
-- Roles (ticket 131): architects keep the group's. A wholesaler is a supplier by
-- default, and may also be a maker or local.
--
-- Additive only. Safe before or after the code deploys, and a re-run does
-- nothing. No page moves here.
--
-- DOWN. listings.category_id is ON DELETE RESTRICT, so the delete fails while any
-- page uses these. Move those pages by hand first:
--   SELECT l.id, l.slug FROM listings l JOIN categories c ON c.id = l.category_id
--    WHERE c.slug IN ('architects-engineers', 'business-supplies-wholesale');
-- Then:
--   DELETE FROM categories
--    WHERE slug IN ('architects-engineers', 'business-supplies-wholesale');
-- =============================================================================

INSERT INTO categories (
  id, name, slug, parent_id, display_order, is_active, description,
  default_level, allowed_levels
)
SELECT v.id::uuid, v.name, v.slug, p.id, v.display_order, true, v.description,
       COALESCE(v.default_level, p.default_level),
       COALESCE(v.allowed_levels::text[], p.allowed_levels)
FROM (VALUES
  ('c0000002-0005-0000-0000-000000000010', 'Architects & Engineers', 'architects-engineers', 10,
   'Architects, engineers, surveyors and drafting.', NULL, NULL),
  ('c0000002-0005-0000-0000-000000000011', 'Business Supplies & Wholesale', 'business-supplies-wholesale', 11,
   'Office, medical, building and packaging supplies, sold to businesses.', 'supplier', '{maker,supplier,local}')
) AS v (id, name, slug, display_order, description, default_level, allowed_levels)
JOIN categories p ON p.slug = 'professional-services' AND p.parent_id IS NULL
ON CONFLICT (slug) DO NOTHING;
