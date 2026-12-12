-- =============================================================================
-- Ticket 213: stores and stockists, added by the brand and reviewed.
-- =============================================================================
-- "Where to buy" on the product page (217) needs, per row, a store, a source
-- and a date. This adds both tables. No public page reads them yet.
--
--   * stores: a physical shop (address, geocoded in code with the N7 geocoder
--     when it is created) or an online one (url). A store is created the first
--     time a stockist names it. match_key is the normalized address (lower case,
--     dots and apostrophes dropped, other marks to one space) plus the
--     5-digit zip (or the normalized url for an online store) and is unique, so
--     the same shop is never saved twice. lib/marketplace/stockists.ts
--     storeMatchKey() mirrors the expression and a migration test pins them
--     together.
--   * stockists: one store carrying one product. Exactly one of
--     marketplace_product_id (a seller's product) or directory_product_id (a
--     directory brand's product) is set. Every new row starts pending; the
--     founder approves or declines it. brand_updated_at is the date shown as
--     "Reported by the brand · updated {date}": set on approval to the day the
--     brand reported it, and moved to today when the brand says the store
--     still carries it. reported_missing_at is set by "Tell us it's not there"
--     and cleared by that same brand update. Nothing about the shopper is kept.
--   * stockist_product_owned(): true when the signed-in person owns the
--     product: the seller product's listing is theirs, or the directory
--     brand's claimed_by is them (ticket 212).
--
-- RLS:
--   * stores: anyone reads them. No write policies (service role, from code).
--   * stockists: anyone reads approved rows whose product they can see (the
--     product subquery runs under that product table's own RLS). An owner
--     reads, adds (pending, source owner, nothing reviewed) and removes rows
--     on their own products. No update policy: review, the brand's update and
--     shopper reports go through server code with the service role after its
--     checks.
--
-- Idempotent: safe to run twice.
--
-- DOWN (tested in tests/migrations/stores-stockists.test.ts):
--   DROP TABLE IF EXISTS stockists;
--   DROP FUNCTION IF EXISTS stockist_product_owned(uuid, uuid);
--   DROP TABLE IF EXISTS stores;
-- =============================================================================

-- ─── stores ──────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS stores (
  id          uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  name        text NOT NULL,
  banner      text,
  kind        text NOT NULL,
  url         text,
  address     text,
  city        text,
  state       text,
  zip         text,
  lat         double precision,
  lng         double precision,
  status      text NOT NULL DEFAULT 'active',
  match_key   text GENERATED ALWAYS AS (
    CASE kind
      WHEN 'physical' THEN
        btrim(regexp_replace(regexp_replace(lower(coalesce(address, '')), '[.''’]', '', 'g'), '[^a-z0-9]+', ' ', 'g'))
        || '|' || left(regexp_replace(coalesce(zip, ''), '[^0-9]', '', 'g'), 5)
      ELSE
        'url|' || regexp_replace(
          regexp_replace(lower(btrim(coalesce(url, ''))), '^https?://(www\.)?', ''),
          '/+$', '')
    END
  ) STORED,
  created_by  uuid REFERENCES profiles(id) ON DELETE SET NULL,
  updated_by  uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT stores_kind CHECK (kind IN ('physical', 'online')),
  CONSTRAINT stores_status CHECK (status IN ('active', 'closed')),
  CONSTRAINT stores_name CHECK (length(btrim(name)) > 0),
  CONSTRAINT stores_physical_address CHECK (
    kind <> 'physical' OR (
      length(btrim(coalesce(address, ''))) > 0
      AND length(btrim(coalesce(city, ''))) > 0
      AND length(btrim(coalesce(state, ''))) > 0
      AND coalesce(zip, '') ~ '^[0-9]{5}(-[0-9]{4})?$'
    )
  ),
  CONSTRAINT stores_online_url CHECK (kind <> 'online' OR coalesce(url, '') ~ '^https://[^[:space:]]+\.[^[:space:]]+$')
);

CREATE UNIQUE INDEX IF NOT EXISTS stores_match_key_unique ON stores (match_key);
CREATE INDEX IF NOT EXISTS stores_zip_idx ON stores (zip) WHERE kind = 'physical';

DROP TRIGGER IF EXISTS stores_updated_at ON stores;
CREATE TRIGGER stores_updated_at
  BEFORE UPDATE ON stores
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ─── stockists ───────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS stockists (
  id                     uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  store_id               uuid NOT NULL REFERENCES stores(id) ON DELETE RESTRICT,
  marketplace_product_id uuid REFERENCES marketplace_products(id) ON DELETE CASCADE,
  directory_product_id   uuid REFERENCES directory_products(id) ON DELETE CASCADE,
  status                 text NOT NULL DEFAULT 'pending',
  source                 text NOT NULL,
  brand_updated_at       timestamptz,
  reported_missing_at    timestamptz,
  submitted_by           uuid REFERENCES profiles(id) ON DELETE SET NULL,
  reviewed_by            uuid REFERENCES profiles(id) ON DELETE SET NULL,
  reviewed_at            timestamptz,
  created_at             timestamptz NOT NULL DEFAULT now(),
  updated_at             timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT stockists_one_product CHECK (num_nonnulls(marketplace_product_id, directory_product_id) = 1),
  CONSTRAINT stockists_status CHECK (status IN ('pending', 'approved', 'declined')),
  CONSTRAINT stockists_source CHECK (source IN ('owner', 'admin')),
  -- A row shows a date only once it has been reviewed.
  CONSTRAINT stockists_approved_dated CHECK (status <> 'approved' OR brand_updated_at IS NOT NULL)
);

-- One row per store per product.
CREATE UNIQUE INDEX IF NOT EXISTS stockists_store_product_unique
  ON stockists (store_id, coalesce(marketplace_product_id, directory_product_id));
CREATE INDEX IF NOT EXISTS stockists_mp_idx ON stockists (marketplace_product_id) WHERE marketplace_product_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS stockists_dp_idx ON stockists (directory_product_id) WHERE directory_product_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS stockists_queue_idx ON stockists (created_at)
  WHERE status = 'pending' OR reported_missing_at IS NOT NULL;

DROP TRIGGER IF EXISTS stockists_updated_at ON stockists;
CREATE TRIGGER stockists_updated_at
  BEFORE UPDATE ON stockists
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ─── Ownership ───────────────────────────────────────────────────────────────
-- SECURITY DEFINER so the check sees the listing and brand rows whatever their
-- own RLS says; it only ever answers for auth.uid().
CREATE OR REPLACE FUNCTION stockist_product_owned(p_marketplace_product_id uuid, p_directory_product_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND (
    EXISTS (
      SELECT 1
      FROM marketplace_products mp
      JOIN listings l ON l.id = mp.listing_id
      WHERE mp.id = p_marketplace_product_id
        AND l.owner_user_id = auth.uid()
        AND l.deleted_at IS NULL
    )
    OR EXISTS (
      SELECT 1
      FROM directory_products dp
      JOIN directory_brands b ON b.id = dp.brand_id
      WHERE dp.id = p_directory_product_id
        AND b.claimed_by = auth.uid()
    )
  )
$$;

REVOKE ALL ON FUNCTION stockist_product_owned(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION stockist_product_owned(uuid, uuid) TO authenticated, service_role;

-- ─── RLS ─────────────────────────────────────────────────────────────────────

ALTER TABLE stores    ENABLE ROW LEVEL SECURITY;
ALTER TABLE stockists ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "stores_read" ON stores;
CREATE POLICY "stores_read" ON stores FOR SELECT USING (true);

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON stores FROM anon, authenticated;
GRANT SELECT ON stores TO anon, authenticated;

DROP POLICY IF EXISTS "stockists_public_read" ON stockists;
CREATE POLICY "stockists_public_read"
  ON stockists FOR SELECT
  USING (
    status = 'approved'
    AND (
      EXISTS (SELECT 1 FROM marketplace_products mp WHERE mp.id = stockists.marketplace_product_id)
      OR EXISTS (SELECT 1 FROM directory_products dp WHERE dp.id = stockists.directory_product_id)
    )
  );

DROP POLICY IF EXISTS "stockists_owner_read" ON stockists;
CREATE POLICY "stockists_owner_read"
  ON stockists FOR SELECT
  TO authenticated
  USING (stockist_product_owned(marketplace_product_id, directory_product_id));

DROP POLICY IF EXISTS "stockists_owner_insert" ON stockists;
CREATE POLICY "stockists_owner_insert"
  ON stockists FOR INSERT
  TO authenticated
  WITH CHECK (
    stockist_product_owned(marketplace_product_id, directory_product_id)
    AND status = 'pending'
    AND source = 'owner'
    AND submitted_by = auth.uid()
    AND reviewed_by IS NULL
    AND reviewed_at IS NULL
    AND brand_updated_at IS NULL
    AND reported_missing_at IS NULL
  );

DROP POLICY IF EXISTS "stockists_owner_delete" ON stockists;
CREATE POLICY "stockists_owner_delete"
  ON stockists FOR DELETE
  TO authenticated
  USING (stockist_product_owned(marketplace_product_id, directory_product_id));

REVOKE ALL ON stockists FROM anon;
REVOKE UPDATE, TRUNCATE ON stockists FROM authenticated;
GRANT SELECT ON stockists TO anon;
GRANT SELECT, INSERT, DELETE ON stockists TO authenticated;
