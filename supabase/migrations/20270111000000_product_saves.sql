-- =============================================================================
-- Track 3d: Save Products, a signed-in shopper's saved Shop items.
-- =============================================================================
-- Founder pick "mix of b and c" (2026-12-15), shared cut "Save Products". A
-- shopper taps the bookmark on a Shop card or product page and finds the item
-- again under Saved → Items. Businesses keep their own `saves` table; this
-- one holds items only.
--
--   * One row per item: either a seller item (marketplace_products) or a
--     directory item sold at local stores (directory_products), never both.
--   * ON DELETE CASCADE on the profile and on the item, so deleting the
--     account or the item removes the save with no trigger involved (the 245
--     gotcha). No counts are kept, so there is no trigger at all.
--   * No UPDATE: a save is added or removed, never changed.
--
-- RLS: a shopper reads, adds and removes their own saves. Signed out reads and
-- writes nothing.
--
-- GATE-DATA: staging with Track 3d; production at the Shop go-live.
-- Idempotent: safe to run twice.
--
-- DOWN (tested in tests/migrations/product-saves.test.ts):
--   DROP TABLE IF EXISTS product_saves;
-- =============================================================================

CREATE TABLE IF NOT EXISTS product_saves (
  id                   uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id           uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  product_id           uuid        REFERENCES marketplace_products(id) ON DELETE CASCADE,
  directory_product_id uuid        REFERENCES directory_products(id) ON DELETE CASCADE,
  created_at           timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT product_saves_one_item CHECK (num_nonnulls(product_id, directory_product_id) = 1)
);

-- One save per item per shopper.
CREATE UNIQUE INDEX IF NOT EXISTS product_saves_seller_once
  ON product_saves (profile_id, product_id) WHERE product_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS product_saves_directory_once
  ON product_saves (profile_id, directory_product_id) WHERE directory_product_id IS NOT NULL;

-- Saved Items lists a shopper's saves newest first; the item CASCADEs look
-- rows up by item.
CREATE INDEX IF NOT EXISTS product_saves_profile_idx ON product_saves (profile_id, created_at DESC);
CREATE INDEX IF NOT EXISTS product_saves_product_idx ON product_saves (product_id) WHERE product_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS product_saves_directory_idx ON product_saves (directory_product_id) WHERE directory_product_id IS NOT NULL;

ALTER TABLE product_saves ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "product_saves_own_read" ON product_saves;
CREATE POLICY "product_saves_own_read"
  ON product_saves FOR SELECT
  TO authenticated
  USING (profile_id = auth.uid());

DROP POLICY IF EXISTS "product_saves_own_insert" ON product_saves;
CREATE POLICY "product_saves_own_insert"
  ON product_saves FOR INSERT
  TO authenticated
  WITH CHECK (profile_id = auth.uid());

DROP POLICY IF EXISTS "product_saves_own_delete" ON product_saves;
CREATE POLICY "product_saves_own_delete"
  ON product_saves FOR DELETE
  TO authenticated
  USING (profile_id = auth.uid());

REVOKE ALL ON product_saves FROM anon;
REVOKE UPDATE, TRUNCATE ON product_saves FROM authenticated;
GRANT SELECT, INSERT, DELETE ON product_saves TO authenticated;
