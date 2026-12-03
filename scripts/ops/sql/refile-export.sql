-- Ticket 315: read-only export for scripts/ops/suggest-subcategories.ts --from-json.
-- Run it with:
--   supabase db query --linked --project-ref <ref> -f scripts/ops/sql/refile-export.sql > export.json
-- One SELECT, no writes. Public listing text and ids only: no owner, contact
-- or address fields. Every live or in-review page except jobs, each with its
-- category slug, that category's group slug (null when filed on a group) and
-- its Cuisine tags (none on a database without ticket 313's migration).
SELECT
  l.id,
  l.name,
  l.tagline,
  coalesce(d.description, e.description) AS description,
  c.slug AS category_slug,
  p.slug AS parent_slug,
  l.entity_type,
  l.status,
  coalesce(
    (SELECT array_agg(v.slug ORDER BY v.display_order)
       FROM listing_attributes la
       JOIN attribute_values v ON v.id = la.value_id
       JOIN attribute_groups g ON g.id = v.group_id
      WHERE la.listing_id = l.id AND g.slug = 'cuisine'),
    ARRAY[]::text[]
  ) AS cuisine_slugs
FROM listings l
JOIN categories c ON c.id = l.category_id
LEFT JOIN categories p ON p.id = c.parent_id
LEFT JOIN listing_details_business d ON d.listing_id = l.id
LEFT JOIN listing_details_event e ON e.listing_id = l.id
WHERE l.deleted_at IS NULL
  AND l.entity_type <> 'job'
  AND l.status IN ('published', 'pending')
ORDER BY l.name, l.id;
