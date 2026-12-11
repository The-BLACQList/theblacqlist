-- =============================================================================
-- Ticket 211: the brand directory, departments and price ranges.
-- =============================================================================
-- Shop sells for Growth and Premium sellers, and also points at Black-owned
-- brands it does not sell for (founder 2026-11-07). This adds:
--
--   * directory_brands: a curated brand, listed only from a source. source_url
--     and source_note say where we learned the brand is Black-owned (Q1 C).
--     Claim and attest columns are filled by ticket 212.
--   * directory_products: a brand's item, with a price range from the brand
--     (Q2 B) and a size line such as "5 oz".
--   * department + product_type on directory_products AND marketplace_products.
--     The seven departments are fixed here; the types per department live in
--     code (lib/marketplace/departments.ts). Services are the "services"
--     department in code and need no column.
--   * A one-time department backfill for existing marketplace_products, from
--     the top-level category of the product's category, else the listing's
--     category, else home_kitchen. Ticket 221 sets these rows to draft, so a
--     seller re-checks the pick before anything is sold.
--
-- RLS: the public reads listed brands, and listed products of listed brands.
-- There are no write policies: writes go through the service role from admin
-- routes only. The claimed brand's own edits come in 212.
--
-- global_slug must be unique across marketplace_products and
-- directory_products. That is checked in code on insert
-- (lib/marketplace/globalSlug.ts) so 217 can serve both from one route.
--
-- Idempotent: safe to run twice.
--
-- DOWN (tested in tests/migrations/directory-brands-departments.test.ts):
--   DROP TABLE IF EXISTS directory_products;
--   DROP TABLE IF EXISTS directory_brands;
--   ALTER TABLE marketplace_products DROP CONSTRAINT IF EXISTS mp_department;
--   DROP INDEX IF EXISTS marketplace_products_department_idx;
--   ALTER TABLE marketplace_products DROP COLUMN IF EXISTS product_type;
--   ALTER TABLE marketplace_products DROP COLUMN IF EXISTS department;
-- =============================================================================

-- ─── Departments on seller products ──────────────────────────────────────────

ALTER TABLE marketplace_products ADD COLUMN IF NOT EXISTS department text;
ALTER TABLE marketplace_products ADD COLUMN IF NOT EXISTS product_type text;

ALTER TABLE marketplace_products DROP CONSTRAINT IF EXISTS mp_department;
ALTER TABLE marketplace_products ADD CONSTRAINT mp_department CHECK (
  department IS NULL OR department IN (
    'grocery_pantry', 'produce_meat_seafood', 'beauty_hair', 'clothing_shoes',
    'home_kitchen', 'kids_baby', 'health_wellness'
  )
);

CREATE INDEX IF NOT EXISTS marketplace_products_department_idx
  ON marketplace_products (department);

-- One-time backfill. Walks each category up to its root, then maps the root.
WITH RECURSIVE up AS (
  SELECT id AS start_id, id, parent_id, slug FROM categories
  UNION ALL
  SELECT up.start_id, c.id, c.parent_id, c.slug
  FROM up JOIN categories c ON c.id = up.parent_id
),
root AS (
  SELECT start_id, slug FROM up WHERE parent_id IS NULL
),
picked AS (
  SELECT p.id,
         CASE coalesce(pr.slug, lr.slug)
           WHEN 'food-dining'                THEN 'grocery_pantry'
           WHEN 'agriculture-sustainability' THEN 'produce_meat_seafood'
           WHEN 'beauty-grooming'            THEN 'beauty_hair'
           WHEN 'fashion-apparel'            THEN 'clothing_shoes'
           WHEN 'childcare-family'           THEN 'kids_baby'
           WHEN 'wellness-health'            THEN 'health_wellness'
           WHEN 'healthcare'                 THEN 'health_wellness'
           ELSE 'home_kitchen'
         END AS department
  FROM marketplace_products p
  JOIN listings l ON l.id = p.listing_id
  LEFT JOIN root pr ON pr.start_id = p.category_id
  LEFT JOIN root lr ON lr.start_id = l.category_id
  WHERE p.department IS NULL
)
UPDATE marketplace_products mp
SET department = picked.department
FROM picked
WHERE mp.id = picked.id;

-- ─── directory_brands ────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS directory_brands (
  id             uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  name           text NOT NULL,
  slug           text NOT NULL UNIQUE,
  website_url    text,
  city           text,
  state          text,
  description    text,
  logo_path      text,
  source_url     text NOT NULL,
  source_note    text NOT NULL,
  status         text NOT NULL DEFAULT 'draft',
  claimed_by     uuid REFERENCES profiles(id) ON DELETE SET NULL,
  attested_at    timestamptz,
  attest_version text,
  created_by     uuid REFERENCES profiles(id) ON DELETE SET NULL,
  updated_by     uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT db_status CHECK (status IN ('draft', 'listed', 'hidden')),
  -- Belt and braces for the 422 SOURCE_REQUIRED in the admin route: a listed
  -- brand always says where we learned it is Black-owned.
  CONSTRAINT db_listed_has_source CHECK (
    status <> 'listed'
    OR (length(btrim(source_url)) > 0 AND length(btrim(source_note)) > 0)
  )
);

CREATE INDEX IF NOT EXISTS directory_brands_status_idx ON directory_brands (status);

DROP TRIGGER IF EXISTS directory_brands_updated_at ON directory_brands;
CREATE TRIGGER directory_brands_updated_at
  BEFORE UPDATE ON directory_brands
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ─── directory_products ──────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS directory_products (
  id               uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  brand_id         uuid NOT NULL REFERENCES directory_brands(id) ON DELETE CASCADE,
  name             text NOT NULL,
  global_slug      text NOT NULL UNIQUE,
  description      text,
  image_path       text,
  department       text NOT NULL,
  product_type     text,
  price_low_cents  integer NOT NULL,
  price_high_cents integer NOT NULL,
  size_text        text,
  status           text NOT NULL DEFAULT 'draft',
  created_by       uuid REFERENCES profiles(id) ON DELETE SET NULL,
  updated_by       uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT dp_status CHECK (status IN ('draft', 'listed', 'hidden')),
  CONSTRAINT dp_price_range CHECK (price_low_cents > 0 AND price_high_cents >= price_low_cents),
  CONSTRAINT dp_department CHECK (department IN (
    'grocery_pantry', 'produce_meat_seafood', 'beauty_hair', 'clothing_shoes',
    'home_kitchen', 'kids_baby', 'health_wellness'
  ))
);

CREATE INDEX IF NOT EXISTS directory_products_brand_idx      ON directory_products (brand_id);
CREATE INDEX IF NOT EXISTS directory_products_department_idx ON directory_products (department);
CREATE INDEX IF NOT EXISTS directory_products_status_idx     ON directory_products (status);

DROP TRIGGER IF EXISTS directory_products_updated_at ON directory_products;
CREATE TRIGGER directory_products_updated_at
  BEFORE UPDATE ON directory_products
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ─── RLS: public reads listed only; no write policies (service role only) ────

ALTER TABLE directory_brands   ENABLE ROW LEVEL SECURITY;
ALTER TABLE directory_products ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "directory_brands_read" ON directory_brands;
CREATE POLICY "directory_brands_read"
  ON directory_brands FOR SELECT
  USING (status = 'listed');

DROP POLICY IF EXISTS "directory_products_read" ON directory_products;
CREATE POLICY "directory_products_read"
  ON directory_products FOR SELECT
  USING (
    status = 'listed'
    AND EXISTS (
      SELECT 1 FROM directory_brands b
      WHERE b.id = directory_products.brand_id
        AND b.status = 'listed'
    )
  );

GRANT SELECT ON directory_brands, directory_products TO anon, authenticated;
