-- =============================================================================
-- Category tree reshape (ticket 313)
-- =============================================================================
-- The founder approved one map for the category tree (tickets 313–317). This
-- file applies it. Everything is keyed by slug, never by id, so a project seeded
-- with other ids still lands on the same tree. New rows carry the fixed ids
-- that supabase/seed.sql also uses.
--
--   PART 1  Two guards on categories:
--             * the tree stays two levels (a parent must be top-level, and a
--               category with children cannot be given a parent);
--             * renaming or moving a category rebuilds the search_vector of
--               every listing in it (and in its children, for a group).
--   PART 2  Re-parent nine subcategories (slug and id kept).
--   PART 3  Merge seventeen subcategories into the one they duplicate. The
--           retired row stays, is_active = false, so old links still resolve
--           (lib/categories/retired.ts maps the slug to the kept one).
--   PART 4  Renames.
--   PART 5  Fourteen new subcategories.
--   PART 6  Levels: every child still on the default {local} takes its
--           parent's levels when the parent allows more.
--   PART 7  Cuisine attribute group + 15 values (Food & Dining).
--   PART 8  Rebuild search_vector for every listing in a category this file
--           touched, then check none is left empty.
--
-- Supabase applies a migration file in one transaction, so a failure anywhere
-- leaves the tree as it was. Every statement is safe to re-run: moves match
-- on the old state, renames and levels set fixed values, inserts use
-- ON CONFLICT DO NOTHING.
--
-- After this runs (staging, then prod, founder OK each): listings need
-- re-embedding (scripts/ops/embed-listings.ts), since a category name is part
-- of the embedded text.
--
-- Rollback (manual). Nothing is deleted, so every step can be undone:
--   1. DROP TRIGGER IF EXISTS categories_depth_guard ON categories;
--      DROP TRIGGER IF EXISTS categories_search_vector_refresh ON categories;
--      DROP FUNCTION IF EXISTS categories_depth_guard();
--      DROP FUNCTION IF EXISTS refresh_search_vectors_for_category();
--   2. Put the old names and parents back from supabase/seed.sql at
--      3031d4f (the commit before this ticket).
--   3. Set is_active = true on the seventeen retired slugs. The listings that
--      moved cannot be told apart from ones already on the kept category, so
--      they stay where they are unless moved by hand.
--   4. DELETE FROM attribute_values WHERE group_id = (SELECT id FROM
--      attribute_groups WHERE slug = 'cuisine'); DELETE FROM attribute_groups
--      WHERE slug = 'cuisine'; (listing_attributes rows cascade, if any.)
--   5. The new subcategories: move their listings out, then DELETE by slug
--      (listings.category_id is ON DELETE RESTRICT).
--   6. UPDATE listings SET search_vector = NULL; to rebuild.
-- =============================================================================


-- =============================================================================
-- PART 1 — guards
-- =============================================================================

-- Two levels only. A category's parent must itself be top-level, and a
-- category that has children cannot become a child. Search, the sorting guide
-- and the facet sidebar all assume this shape.
CREATE OR REPLACE FUNCTION categories_depth_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.parent_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.parent_id = NEW.id THEN
    RAISE EXCEPTION 'A category cannot be its own parent (%)', NEW.slug
      USING ERRCODE = '23514';
  END IF;

  IF EXISTS (SELECT 1 FROM categories p WHERE p.id = NEW.parent_id AND p.parent_id IS NOT NULL) THEN
    RAISE EXCEPTION 'Category % cannot sit under a subcategory: the tree is two levels', NEW.slug
      USING ERRCODE = '23514';
  END IF;

  IF EXISTS (SELECT 1 FROM categories c WHERE c.parent_id = NEW.id) THEN
    RAISE EXCEPTION 'Category % has subcategories, so it cannot be given a parent', NEW.slug
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS categories_depth_guard ON categories;
CREATE TRIGGER categories_depth_guard
  BEFORE INSERT OR UPDATE OF parent_id ON categories
  FOR EACH ROW
  EXECUTE FUNCTION categories_depth_guard();

-- A listing's search_vector carries its category name and its parent's name
-- (update_listings_search_vector, 20261010000000_search_places.sql). Before
-- this, renaming a category left every vector holding the old words. Setting
-- search_vector to NULL fires the BEFORE UPDATE builder, the same touch
-- refresh_search_vectors_for_place() uses for cities.
CREATE OR REPLACE FUNCTION refresh_search_vectors_for_category()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE listings SET search_vector = NULL
  WHERE category_id = NEW.id
     OR category_id IN (SELECT id FROM categories WHERE parent_id = NEW.id);
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION refresh_search_vectors_for_category() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION refresh_search_vectors_for_category() FROM anon, authenticated;

DROP TRIGGER IF EXISTS categories_search_vector_refresh ON categories;
CREATE TRIGGER categories_search_vector_refresh
  AFTER UPDATE OF name, parent_id ON categories
  FOR EACH ROW
  WHEN (OLD.name IS DISTINCT FROM NEW.name OR OLD.parent_id IS DISTINCT FROM NEW.parent_id)
  EXECUTE FUNCTION refresh_search_vectors_for_category();


-- Working tables live for this session only. Dropped first so a re-run in
-- the same session starts clean, and again at the end.
DROP TABLE IF EXISTS pg_temp.category_reshape_touched;
DROP TABLE IF EXISTS pg_temp.category_reshape_moves;
DROP TABLE IF EXISTS pg_temp.category_reshape_merges;
DROP TABLE IF EXISTS pg_temp.category_reshape_merge_ids;
DROP TABLE IF EXISTS pg_temp.category_reshape_names;

-- The slugs this file touches, for PART 8.
CREATE TEMP TABLE category_reshape_touched (slug text PRIMARY KEY);


-- =============================================================================
-- PART 2 — re-parent (slug and id kept)
-- =============================================================================
CREATE TEMP TABLE category_reshape_moves (slug text PRIMARY KEY, parent_slug text, display_order int);
INSERT INTO category_reshape_moves VALUES
  ('photography',                'photography-videography', 7),
  ('videography-film',           'photography-videography', 8),
  ('law-legal-services',         'legal-financial',         7),
  ('accounting-tax-preparation', 'legal-financial',         8),
  ('financial-planning-wealth',  'legal-financial',         9),
  ('insurance',                  'legal-financial',         10),
  ('hr-staffing',                'staffing-workforce',      6),
  ('pediatric-healthcare',       'healthcare',              9),
  ('cultural-organizations',     'arts-culture',            6);

UPDATE categories c
SET parent_id = p.id, display_order = m.display_order
FROM category_reshape_moves m
JOIN categories p ON p.slug = m.parent_slug AND p.parent_id IS NULL
WHERE c.slug = m.slug
  AND c.parent_id IS DISTINCT FROM p.id;

INSERT INTO category_reshape_touched SELECT slug FROM category_reshape_moves ON CONFLICT DO NOTHING;


-- =============================================================================
-- PART 3 — merges: retired → kept
-- =============================================================================
CREATE TEMP TABLE category_reshape_merges (retired text PRIMARY KEY, kept text NOT NULL);
INSERT INTO category_reshape_merges VALUES
  ('tax-services',                 'accounting-tax-preparation'),
  ('family-photography',           'portrait-photography'),
  ('content-creation',             'content-creation-reels'),
  ('branding-marketing',           'brand-strategy'),
  ('app-mobile-development',       'software-development'),
  ('mental-behavioral-health',     'mental-health-therapy'),
  ('family-counseling',            'mental-health-therapy'),
  ('tutoring-educational-support', 'academic-tutoring'),
  ('early-childhood-education',    'childcare-centers'),
  ('youth-programs',               'after-school-programs'),
  ('art-instruction-workshops',    'art-classes'),
  ('catering-bar-service',         'catering-events-food'),
  ('books-media-retail',           'bookstores'),
  ('organic-natural-products',     'health-wellness-products'),
  ('mens-grooming',                'barber-shops'),
  ('resume-interview-coaching',    'career-coaching'),
  ('mobile-mechanic',              'auto-repair-mechanics');

-- Both ends resolved to ids once, so the moves below are plain joins.
CREATE TEMP TABLE category_reshape_merge_ids AS
SELECT r.id AS retired_id, k.id AS kept_id
FROM category_reshape_merges m
JOIN categories r ON r.slug = m.retired
JOIN categories k ON k.slug = m.kept;

-- Listings: the main category. A move fires the listings BEFORE UPDATE
-- builder, so each moved listing gets a fresh search_vector here too.
UPDATE listings l
SET category_id = x.kept_id
FROM category_reshape_merge_ids x
WHERE l.category_id = x.retired_id;

-- Listings: the extra subcategories (uuid[], no FK). Each retired id becomes
-- the kept one, keeping the first position and dropping repeats, so a listing
-- with two retired ids (or a retired id and its kept one) is fixed in one pass.
UPDATE listings l
SET subcategory_ids = ARRAY(
    SELECT m.id
    FROM (
      SELECT coalesce(x.kept_id, u.id) AS id, min(u.n) AS n
      FROM unnest(l.subcategory_ids) WITH ORDINALITY AS u (id, n)
      LEFT JOIN category_reshape_merge_ids x ON x.retired_id = u.id
      GROUP BY 1
    ) m
    ORDER BY m.n
  )
WHERE l.subcategory_ids && ARRAY(SELECT retired_id FROM category_reshape_merge_ids);

-- Category requests: the group a listing waited under, and the category the
-- team picked on approve. Both point at the kept row from now on.
UPDATE category_requests r
SET parent_category_id = x.kept_id
FROM category_reshape_merge_ids x
WHERE r.parent_category_id = x.retired_id;

UPDATE category_requests r
SET created_category_id = x.kept_id
FROM category_reshape_merge_ids x
WHERE r.created_category_id = x.retired_id;

-- Shop products and sponsored placements: a retired category is never shown
-- again, so a product or placement left on one would drop out of sight.
UPDATE marketplace_products mp
SET category_id = x.kept_id
FROM category_reshape_merge_ids x
WHERE mp.category_id = x.retired_id;

UPDATE sponsored_placements sp
SET category_id = x.kept_id
FROM category_reshape_merge_ids x
WHERE sp.category_id = x.retired_id;

-- Retired rows stay (ids stable, old links resolve) but leave every picker,
-- page and search.
UPDATE categories c
SET is_active = false
FROM category_reshape_merges m
WHERE c.slug = m.retired
  AND c.is_active;

INSERT INTO category_reshape_touched SELECT kept FROM category_reshape_merges ON CONFLICT DO NOTHING;


-- =============================================================================
-- PART 4 — renames (the rename trigger from PART 1 rebuilds the vectors)
-- =============================================================================
CREATE TEMP TABLE category_reshape_names (slug text PRIMARY KEY, name text NOT NULL);
INSERT INTO category_reshape_names VALUES
  ('photography',                'General Photography'),
  ('videography-film',           'Videography & Film'),
  ('accounting-tax-preparation', 'Accounting & Tax Services'),
  ('portrait-photography',       'Portrait & Family Photography'),
  ('brand-strategy',             'Branding & Brand Strategy'),
  ('software-development',       'Software & App Development'),
  ('mental-health-therapy',      'Mental Health, Therapy & Counseling'),
  ('childcare-centers',          'Childcare & Preschools'),
  ('after-school-programs',      'After-School & Youth Programs'),
  ('art-classes',                'Art Classes & Workshops'),
  ('catering-events-food',       'Catering & Bar Service'),
  ('health-wellness-products',   'Natural & Wellness Products'),
  ('barber-shops',               'Barber Shops & Men''s Grooming'),
  ('career-coaching',            'Career & Resume Coaching'),
  ('beauty-supply',              'Beauty Supply & Products'),
  ('formal-occasion-wear',       'Bridal & Formal Wear'),
  ('balloon-floral-design',      'Florists & Balloon Design');

UPDATE categories c
SET name = n.name
FROM category_reshape_names n
WHERE c.slug = n.slug
  AND c.name IS DISTINCT FROM n.name;

INSERT INTO category_reshape_touched SELECT slug FROM category_reshape_names ON CONFLICT DO NOTHING;


-- =============================================================================
-- PART 5 — new subcategories (ids match supabase/seed.sql)
-- =============================================================================
INSERT INTO categories (id, name, slug, parent_id, display_order, is_active, description)
SELECT v.id::uuid, v.name, v.slug, p.id, v.display_order, true, v.description
FROM (VALUES
  ('c0000002-0001-0000-0000-000000000011', 'Wine, Beer & Spirits',              'wine-beer-spirits',       'food-dining',           11, 'Wine shops, breweries, distilleries and liquor stores.'),
  ('c0000002-0002-0000-0000-000000000010', 'Lash & Brow',                       'lash-brow',               'beauty-grooming',       10, 'Lash extensions and lifts, brow shaping and microblading.'),
  ('c0000002-0002-0000-0000-000000000011', 'Tattoo & Piercing',                 'tattoo-piercing',         'beauty-grooming',       11, 'Tattoo artists and studios, and body piercing.'),
  ('c0000002-0003-0000-0000-000000000009', 'Dance Studios',                     'dance-studios',           'wellness-health',       9,  'Dance classes and studios for every age and style.'),
  ('c0000002-0003-0000-0000-000000000010', 'Martial Arts & Boxing',             'martial-arts-boxing',     'wellness-health',       10, 'Martial arts, boxing and self-defense gyms.'),
  ('c0000002-0014-0000-0000-000000000009', 'Doulas & Midwives',                 'doulas-midwives',         'healthcare',            10, 'Birth and postpartum doulas, midwives and lactation support.'),
  ('c0000002-0014-0000-0000-000000000010', 'Home Health & Senior Care',         'home-health-senior-care', 'healthcare',            11, 'In-home care, home health aides and senior care.'),
  ('c0000002-0012-0000-0000-000000000007', 'Funeral Homes & Memorial Services', 'funeral-homes-memorial',  'spiritual-community',   7,  'Funeral homes, memorial services and cremation.'),
  ('c0000002-0021-0000-0000-000000000008', 'Roofing',                           'roofing',                 'construction-trades',   8,  'Roof repair and replacement, and gutters.'),
  ('c0000002-0021-0000-0000-000000000009', 'Pest Control',                      'pest-control',            'construction-trades',   9,  'Pest control, extermination and wildlife removal.'),
  ('c0000002-0021-0000-0000-000000000010', 'Locksmith & Security',              'locksmith-security',      'construction-trades',   10, 'Locksmiths, security systems and cameras.'),
  ('c0000002-0005-0000-0000-000000000009', 'Coworking & Office Space',          'coworking-office-space',  'professional-services', 9,  'Coworking spaces, shared offices and meeting rooms.'),
  ('c0000002-0006-0000-0000-000000000009', 'News & Media Outlets',              'news-media-outlets',      'creative-media',        9,  'Newspapers, magazines, radio and online news.'),
  ('c0000002-0006-0000-0000-000000000010', 'Printing & Signage',                'printing-signage',        'creative-media',        10, 'Printing, signs, banners and custom prints.')
) AS v (id, name, slug, parent_slug, display_order, description)
JOIN categories p ON p.slug = v.parent_slug AND p.parent_id IS NULL
ON CONFLICT (slug) DO NOTHING;


-- =============================================================================
-- PART 6 — levels follow the parent
-- =============================================================================
-- 20261017000000_business_levels.sql copied each group's levels onto its
-- children once. Children added later (ice cream, pharmacies, bath & body,
-- laundry, the rows above) and children moved in PART 2 kept the column
-- default {local}. A child someone set on purpose (a default other than local,
-- or more than one level) is left alone.
UPDATE categories c
SET allowed_levels = p.allowed_levels,
    default_level  = p.default_level
FROM categories p
WHERE p.id = c.parent_id
  AND c.allowed_levels = ARRAY['local']::text[]
  AND c.default_level = 'local'
  AND p.allowed_levels <> ARRAY['local']::text[];


-- =============================================================================
-- PART 7 — Cuisine (Food & Dining)
-- =============================================================================
-- Same shape as Dietary: a checkbox group on business and vendor pages. The
-- schema has no per-category scoping for attribute groups, so "Food & Dining
-- only" is the app's job when it shows the group (ticket 316).
INSERT INTO attribute_groups (id, name, slug, description, input_type, applies_to, display_order, is_filterable, is_active)
VALUES ('a1000000-0000-0000-0000-000000000010', 'Cuisine', 'cuisine',
        'Kinds of food served. Food & Dining only.', 'checkbox', '{business,vendor}', 10, true, true)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO attribute_values (id, group_id, name, slug, display_order, is_active)
SELECT v.id::uuid, g.id, v.name, v.slug, v.display_order, true
FROM (VALUES
  ('a2000000-0010-0000-0000-000000000001', 'Soul Food & Southern',  'soul-food-southern',   1),
  ('a2000000-0010-0000-0000-000000000002', 'Caribbean',             'caribbean',            2),
  ('a2000000-0010-0000-0000-000000000003', 'West African',          'west-african',         3),
  ('a2000000-0010-0000-0000-000000000004', 'East African',          'east-african',         4),
  ('a2000000-0010-0000-0000-000000000005', 'Cajun & Creole',        'cajun-creole',         5),
  ('a2000000-0010-0000-0000-000000000006', 'BBQ & Smokehouse',      'bbq-smokehouse',       6),
  ('a2000000-0010-0000-0000-000000000007', 'Seafood',               'seafood',              7),
  ('a2000000-0010-0000-0000-000000000008', 'Vegan & Plant-Based',   'vegan-plant-based',    8),
  ('a2000000-0010-0000-0000-000000000009', 'Breakfast & Brunch',    'breakfast-brunch',     9),
  ('a2000000-0010-0000-0000-000000000010', 'Burgers & Sandwiches',  'burgers-sandwiches',   10),
  ('a2000000-0010-0000-0000-000000000011', 'Chicken & Wings',       'chicken-wings',        11),
  ('a2000000-0010-0000-0000-000000000012', 'Pizza',                 'pizza',                12),
  ('a2000000-0010-0000-0000-000000000013', 'Latin & Afro-Latin',    'latin-afro-latin',     13),
  ('a2000000-0010-0000-0000-000000000014', 'American',              'american',             14),
  ('a2000000-0010-0000-0000-000000000015', 'Fusion',                'fusion',               15)
) AS v (id, name, slug, display_order)
CROSS JOIN attribute_groups g
WHERE g.slug = 'cuisine'
ON CONFLICT (group_id, slug) DO NOTHING;


-- =============================================================================
-- PART 8 — rebuild search vectors, then check
-- =============================================================================
-- The PART 1 trigger already rebuilt the listings under every renamed or moved
-- row, and each merged listing was rebuilt as it moved. One more pass over
-- every touched category keeps this file correct on its own, whatever order
-- the triggers fired in.
UPDATE listings SET search_vector = NULL
WHERE category_id IN (
  SELECT c.id FROM categories c JOIN category_reshape_touched t ON t.slug = c.slug
);

DO $$
DECLARE
  missing integer;
  deep    integer;
BEGIN
  SELECT count(*) INTO missing
  FROM listings l
  JOIN categories c ON c.id = l.category_id
  JOIN category_reshape_touched t ON t.slug = c.slug
  WHERE l.search_vector IS NULL;
  IF missing > 0 THEN
    RAISE EXCEPTION 'category_reshape left % listings with no search_vector', missing;
  END IF;

  SELECT count(*) INTO deep
  FROM categories c JOIN categories p ON p.id = c.parent_id
  WHERE p.parent_id IS NOT NULL;
  IF deep > 0 THEN
    RAISE EXCEPTION 'category_reshape left % categories three levels deep', deep;
  END IF;
END;
$$;

DROP TABLE IF EXISTS pg_temp.category_reshape_touched;
DROP TABLE IF EXISTS pg_temp.category_reshape_moves;
DROP TABLE IF EXISTS pg_temp.category_reshape_merges;
DROP TABLE IF EXISTS pg_temp.category_reshape_merge_ids;
DROP TABLE IF EXISTS pg_temp.category_reshape_names;
