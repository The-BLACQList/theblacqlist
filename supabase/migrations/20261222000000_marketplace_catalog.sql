-- =============================================================================
-- Ticket 221: sell-ready catalog. Variants, stock, images, files, shipping,
-- seller trust, reservations and the one "can this be bought now" view.
-- =============================================================================
-- Founder 2026-11-13: one cart on The BLACQList, sold-out items hidden
-- everywhere and back on restock, physical and digital products, real photos
-- for physical items. Founder 2026-12-11: room for the Shopify import (360).
--
-- What this adds:
--
--   * marketplace_products: product_kind, review_status (+ approved_at/by),
--     return_policy_days, restricted_category (+ attested_at),
--     shipping_profile_id, ships_to_override, and the import columns source,
--     external_id, external_handle, source_url, imported_at with a unique
--     (listing_id, source, external_id) so a re-import updates in place.
--   * product_variants, product_images, product_files, shipping_profiles,
--     seller_status, stock_reservations.
--   * seller_accounts, only the columns the view needs (listing_id,
--     stripe_account_id, charges_enabled, payouts_enabled, details_submitted).
--     Ticket 224 adds the rest of its columns to this same table.
--   * moderation_queue.queue_type gains product_review and listing_report.
--   * marketplace_product_is_purchasable(id), SECURITY DEFINER, the single rule
--     for "can be bought now". The view and the public read policies on
--     products, variants and images all call it, so they can never disagree,
--     and no policy has to read another RLS-protected table to decide.
--   * marketplace_purchasable_products, a security_invoker view with
--     in_stock_variant_count and min_price_cents. The flag check
--     (FEATURE_CART and FEATURE_MARKETPLACE_OPEN) stays in code, in
--     lib/marketplace/purchasable.ts, because SQL can't see env.
--   * A private product-files storage bucket.
--
-- Purchasable means all of:
--   status = active, review_status = approved; the page is published, not
--   deleted, and on growth or premium (the 20261028000000 predicate); the
--   seller isn't suspended; seller_accounts has charges and payouts enabled;
--   a physical product has a shipping profile; a restricted product has its
--   attestation; and at least one active, priced variant is unlimited or has
--   quantity above what open reservations hold.
--
-- Sellers can't approve themselves: a trigger keeps review_status, approved_at
-- and approved_by at their review values for anon and authenticated writers.
-- Reviews (223) write through the service role.
--
-- Backfill: every product without a variant gets one default variant from its
-- price_cents (null stays null: "contact for pricing" rows can't be sold until
-- the seller prices them), stock_mode unlimited, and an active product that got
-- a variant here goes to draft until the seller confirms stock. Products with
-- shipping_options = 'digital' become product_kind = 'digital'. Only rows the
-- backfill itself touched change, so a second run changes nothing.
--
-- RLS: anon and signed-in readers see products, variants and images only when
-- the product is purchasable. Owners read and write their own, matched by
-- listings.owner_user_id as in 20260511000002. product_files is never public.
-- seller_status, seller_accounts: owner reads own, service role writes.
-- stock_reservations: service role only.
--
-- Release: GATE-DATA. Staging (fmbohsloskqbmlwbzpjm) only, from the
-- staging/shop branch. Production waits for the founder.
--
-- Idempotent: safe to run twice.
--
-- DOWN (tested in tests/migrations/marketplace-catalog.test.ts). Products the
-- backfill moved to draft stay draft. The product-files bucket is left in place
-- (drop it by hand once it is empty). Each line below starts "--   ":
--   DROP VIEW IF EXISTS marketplace_purchasable_products;
--   DROP POLICY IF EXISTS "marketplace_products_read" ON marketplace_products;
--   CREATE POLICY "marketplace_products_read" ON marketplace_products FOR SELECT USING (
--     (status = 'active' AND EXISTS (SELECT 1 FROM listings WHERE listings.id = marketplace_products.listing_id
--       AND listings.status = 'published' AND listings.deleted_at IS NULL AND listings.tier IN ('growth', 'premium')))
--     OR (auth.uid() IS NOT NULL AND EXISTS (SELECT 1 FROM listings WHERE listings.id = marketplace_products.listing_id
--       AND listings.owner_user_id = auth.uid() AND listings.deleted_at IS NULL)));
--   DROP TRIGGER IF EXISTS marketplace_products_review_guard ON marketplace_products;
--   DROP FUNCTION IF EXISTS marketplace_products_review_guard();
--   DROP TABLE IF EXISTS stock_reservations, product_files, product_images, product_variants,
--     seller_status, seller_accounts;
--   DROP FUNCTION IF EXISTS marketplace_product_is_purchasable(uuid);
--   DROP FUNCTION IF EXISTS marketplace_variant_in_stock(uuid);
--   ALTER TABLE marketplace_products DROP CONSTRAINT IF EXISTS mp_shipping_profile_fk;
--   DROP TABLE IF EXISTS shipping_profiles;
--   DROP INDEX IF EXISTS marketplace_products_external_idx;
--   DROP INDEX IF EXISTS marketplace_products_review_idx;
--   ALTER TABLE marketplace_products DROP CONSTRAINT IF EXISTS mp_product_kind,
--     DROP CONSTRAINT IF EXISTS mp_review_status, DROP CONSTRAINT IF EXISTS mp_approved_has_time,
--     DROP CONSTRAINT IF EXISTS mp_return_days, DROP CONSTRAINT IF EXISTS mp_restricted,
--     DROP CONSTRAINT IF EXISTS mp_source, DROP CONSTRAINT IF EXISTS mp_physical_ships;
--   ALTER TABLE marketplace_products DROP COLUMN IF EXISTS product_kind,
--     DROP COLUMN IF EXISTS review_status, DROP COLUMN IF EXISTS approved_at,
--     DROP COLUMN IF EXISTS approved_by, DROP COLUMN IF EXISTS return_policy_days,
--     DROP COLUMN IF EXISTS restricted_category, DROP COLUMN IF EXISTS restricted_attested_at,
--     DROP COLUMN IF EXISTS shipping_profile_id, DROP COLUMN IF EXISTS ships_to_override,
--     DROP COLUMN IF EXISTS source, DROP COLUMN IF EXISTS external_id,
--     DROP COLUMN IF EXISTS external_handle, DROP COLUMN IF EXISTS source_url,
--     DROP COLUMN IF EXISTS imported_at;
--   ALTER TABLE public.moderation_queue DROP CONSTRAINT IF EXISTS moderation_queue_queue_type_check;
--   ALTER TABLE public.moderation_queue ADD CONSTRAINT moderation_queue_queue_type_check CHECK (queue_type IN (
--     'claim', 'correction', 'review', 'flagged_listing', 'verification', 'new_submission',
--     'message_report', 'photo_report', 'review_report'));
-- =============================================================================

-- ─── 1. marketplace_products: new columns ────────────────────────────────────

ALTER TABLE marketplace_products ADD COLUMN IF NOT EXISTS product_kind text NOT NULL DEFAULT 'physical';
ALTER TABLE marketplace_products ADD COLUMN IF NOT EXISTS review_status text NOT NULL DEFAULT 'pending';
ALTER TABLE marketplace_products ADD COLUMN IF NOT EXISTS approved_at timestamptz;
ALTER TABLE marketplace_products ADD COLUMN IF NOT EXISTS approved_by uuid REFERENCES profiles(id) ON DELETE SET NULL;
ALTER TABLE marketplace_products ADD COLUMN IF NOT EXISTS return_policy_days integer;
ALTER TABLE marketplace_products ADD COLUMN IF NOT EXISTS restricted_category text;
ALTER TABLE marketplace_products ADD COLUMN IF NOT EXISTS restricted_attested_at timestamptz;
ALTER TABLE marketplace_products ADD COLUMN IF NOT EXISTS shipping_profile_id uuid;
ALTER TABLE marketplace_products ADD COLUMN IF NOT EXISTS ships_to_override text[];
-- Import (ticket 360)
ALTER TABLE marketplace_products ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'native';
ALTER TABLE marketplace_products ADD COLUMN IF NOT EXISTS external_id text;
ALTER TABLE marketplace_products ADD COLUMN IF NOT EXISTS external_handle text;
ALTER TABLE marketplace_products ADD COLUMN IF NOT EXISTS source_url text;
ALTER TABLE marketplace_products ADD COLUMN IF NOT EXISTS imported_at timestamptz;

ALTER TABLE marketplace_products DROP CONSTRAINT IF EXISTS mp_product_kind;
ALTER TABLE marketplace_products ADD CONSTRAINT mp_product_kind
  CHECK (product_kind IN ('physical', 'digital'));

ALTER TABLE marketplace_products DROP CONSTRAINT IF EXISTS mp_review_status;
ALTER TABLE marketplace_products ADD CONSTRAINT mp_review_status
  CHECK (review_status IN ('pending', 'approved', 'rejected'));

ALTER TABLE marketplace_products DROP CONSTRAINT IF EXISTS mp_approved_has_time;
ALTER TABLE marketplace_products ADD CONSTRAINT mp_approved_has_time
  CHECK (review_status <> 'approved' OR approved_at IS NOT NULL);

ALTER TABLE marketplace_products DROP CONSTRAINT IF EXISTS mp_return_days;
ALTER TABLE marketplace_products ADD CONSTRAINT mp_return_days
  CHECK (return_policy_days IS NULL OR return_policy_days BETWEEN 0 AND 90);

ALTER TABLE marketplace_products DROP CONSTRAINT IF EXISTS mp_restricted;
ALTER TABLE marketplace_products ADD CONSTRAINT mp_restricted
  CHECK (restricted_category IS NULL
         OR restricted_category IN ('food', 'cosmetics', 'childrens', 'supplements'));

ALTER TABLE marketplace_products DROP CONSTRAINT IF EXISTS mp_source;
ALTER TABLE marketplace_products ADD CONSTRAINT mp_source
  CHECK (source IN ('native', 'shopify'));

CREATE UNIQUE INDEX IF NOT EXISTS marketplace_products_external_idx
  ON marketplace_products (listing_id, source, external_id)
  WHERE external_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS marketplace_products_review_idx
  ON marketplace_products (review_status);

-- ─── 2. shipping_profiles ────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS shipping_profiles (
  id                    uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  listing_id            uuid NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  name                  text NOT NULL,
  base_cents            integer NOT NULL DEFAULT 0,
  additional_item_cents integer NOT NULL DEFAULT 0,
  free_over_cents       integer,
  processing_days_min   integer NOT NULL DEFAULT 1,
  processing_days_max   integer NOT NULL DEFAULT 3,
  ships_to              text[] NOT NULL DEFAULT ARRAY[
    'AL','AK','AZ','AR','CA','CO','CT','DE','DC','FL','GA','HI','ID','IL','IN',
    'IA','KS','KY','LA','ME','MD','MA','MI','MN','MS','MO','MT','NE','NV','NH',
    'NJ','NM','NY','NC','ND','OH','OK','OR','PA','RI','SC','SD','TN','TX','UT',
    'VT','VA','WA','WV','WI','WY'
  ]::text[],
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT sp_name_length  CHECK (char_length(btrim(name)) BETWEEN 1 AND 80),
  CONSTRAINT sp_base         CHECK (base_cents >= 0),
  CONSTRAINT sp_additional   CHECK (additional_item_cents >= 0),
  CONSTRAINT sp_free_over    CHECK (free_over_cents IS NULL OR free_over_cents > 0),
  CONSTRAINT sp_processing   CHECK (
    processing_days_min BETWEEN 1 AND 10
    AND processing_days_max BETWEEN 1 AND 10
    AND processing_days_min <= processing_days_max
  ),
  CONSTRAINT sp_ships_somewhere CHECK (cardinality(ships_to) > 0),
  -- Target of the composite FK below: a product's profile is from its own page.
  CONSTRAINT sp_id_listing UNIQUE (id, listing_id)
);

CREATE INDEX IF NOT EXISTS shipping_profiles_listing_idx ON shipping_profiles (listing_id);

DROP TRIGGER IF EXISTS shipping_profiles_updated_at ON shipping_profiles;
CREATE TRIGGER shipping_profiles_updated_at
  BEFORE UPDATE ON shipping_profiles
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE marketplace_products DROP CONSTRAINT IF EXISTS mp_shipping_profile_fk;
ALTER TABLE marketplace_products ADD CONSTRAINT mp_shipping_profile_fk
  FOREIGN KEY (shipping_profile_id, listing_id)
  REFERENCES shipping_profiles (id, listing_id);

-- ─── 3. product_variants ─────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS product_variants (
  id                  uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  product_id          uuid NOT NULL REFERENCES marketplace_products(id) ON DELETE CASCADE,
  option1_name        text,
  option1_value       text,
  option2_name        text,
  option2_value       text,
  sku                 text,
  -- Null only on rows backfilled from a "contact for pricing" product. A
  -- variant without a price is never in stock (marketplace_variant_in_stock).
  price_cents         integer,
  stock_mode          text NOT NULL DEFAULT 'tracked',
  quantity            integer NOT NULL DEFAULT 0,
  low_stock_threshold integer,
  position            integer NOT NULL DEFAULT 0,
  is_active           boolean NOT NULL DEFAULT true,
  external_id         text,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT pv_price      CHECK (price_cents IS NULL OR price_cents > 0),
  CONSTRAINT pv_stock_mode CHECK (stock_mode IN ('tracked', 'unlimited')),
  CONSTRAINT pv_quantity   CHECK (quantity >= 0),
  CONSTRAINT pv_low_stock  CHECK (low_stock_threshold IS NULL OR low_stock_threshold >= 0),
  CONSTRAINT pv_options    CHECK (
    (option1_name IS NULL) = (option1_value IS NULL)
    AND (option2_name IS NULL) = (option2_value IS NULL)
    AND (option2_name IS NULL OR option1_name IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS product_variants_product_idx ON product_variants (product_id);

DROP TRIGGER IF EXISTS product_variants_updated_at ON product_variants;
CREATE TRIGGER product_variants_updated_at
  BEFORE UPDATE ON product_variants
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ─── 4. product_images ───────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS product_images (
  id             uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  product_id     uuid NOT NULL REFERENCES marketplace_products(id) ON DELETE CASCADE,
  storage_path   text NOT NULL,
  position       integer NOT NULL DEFAULT 0,
  alt            text,
  -- { checked_at, c2pa, iptc_source_type, exif_software, verdict }
  provenance     jsonb NOT NULL DEFAULT '{}'::jsonb,
  -- Where an imported photo came from before we stored our own copy (360).
  source_url     text,
  attested_by    uuid REFERENCES profiles(id) ON DELETE SET NULL,
  attested_at    timestamptz,
  attest_version text,
  created_at     timestamptz NOT NULL DEFAULT now(),

  -- Every image carries the seller's "these are real photos" attestation.
  -- attested_by may go null when the account is deleted; the time and the
  -- wording version stay.
  CONSTRAINT pi_attested CHECK (attested_at IS NOT NULL AND attest_version IS NOT NULL),
  CONSTRAINT pi_verdict  CHECK (
    provenance->>'verdict' IS NULL
    OR provenance->>'verdict' IN ('clean', 'ai_tagged', 'unknown')
  )
);

CREATE INDEX IF NOT EXISTS product_images_product_idx ON product_images (product_id, position);

-- ─── 5. product_files ────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS product_files (
  id           uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  product_id   uuid NOT NULL REFERENCES marketplace_products(id) ON DELETE CASCADE,
  storage_path text NOT NULL,           -- in the private product-files bucket
  filename     text NOT NULL,
  mime         text NOT NULL,
  bytes        bigint NOT NULL,
  sha256       text NOT NULL,
  scan_status  text NOT NULL DEFAULT 'not_scanned',
  created_at   timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT pf_bytes  CHECK (bytes > 0),
  CONSTRAINT pf_sha256 CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  CONSTRAINT pf_scan   CHECK (scan_status IN ('not_scanned', 'clean', 'flagged'))
);

CREATE INDEX IF NOT EXISTS product_files_product_idx ON product_files (product_id);

-- ─── 6. seller_status ────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS seller_status (
  listing_id       uuid PRIMARY KEY REFERENCES listings(id) ON DELETE CASCADE,
  trust            text NOT NULL DEFAULT 'new',
  approved_count   integer NOT NULL DEFAULT 0,
  strikes          integer NOT NULL DEFAULT 0,
  suspended_at     timestamptz,
  suspended_reason text,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT ss_trust    CHECK (trust IN ('new', 'trusted')),
  CONSTRAINT ss_approved CHECK (approved_count >= 0),
  CONSTRAINT ss_strikes  CHECK (strikes >= 0)
);

DROP TRIGGER IF EXISTS seller_status_updated_at ON seller_status;
CREATE TRIGGER seller_status_updated_at
  BEFORE UPDATE ON seller_status
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ─── 7. seller_accounts (the part the view needs; 224 adds the rest) ─────────

CREATE TABLE IF NOT EXISTS seller_accounts (
  id                uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  listing_id        uuid NOT NULL UNIQUE REFERENCES listings(id) ON DELETE CASCADE,
  stripe_account_id text UNIQUE,
  charges_enabled   boolean NOT NULL DEFAULT false,
  payouts_enabled   boolean NOT NULL DEFAULT false,
  details_submitted boolean NOT NULL DEFAULT false,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS seller_accounts_updated_at ON seller_accounts;
CREATE TRIGGER seller_accounts_updated_at
  BEFORE UPDATE ON seller_accounts
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ─── 8. stock_reservations (226 uses it) ─────────────────────────────────────

CREATE TABLE IF NOT EXISTS stock_reservations (
  id                  uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  variant_id          uuid NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
  quantity            integer NOT NULL,
  checkout_session_id text,
  expires_at          timestamptz NOT NULL,
  committed_at        timestamptz,
  released_at         timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT sr_quantity CHECK (quantity > 0),
  CONSTRAINT sr_one_end  CHECK (committed_at IS NULL OR released_at IS NULL)
);

CREATE INDEX IF NOT EXISTS stock_reservations_open_idx
  ON stock_reservations (variant_id)
  WHERE committed_at IS NULL AND released_at IS NULL;
CREATE INDEX IF NOT EXISTS stock_reservations_session_idx
  ON stock_reservations (checkout_session_id);

-- ─── 9. Backfill ─────────────────────────────────────────────────────────────

UPDATE marketplace_products
SET product_kind = 'digital'
WHERE shipping_options = 'digital'
  AND product_kind = 'physical'
  AND NOT EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = marketplace_products.id);

WITH added AS (
  INSERT INTO product_variants (product_id, price_cents, stock_mode, quantity, position)
  SELECT p.id, p.price_cents, 'unlimited', 0, 0
  FROM marketplace_products p
  WHERE NOT EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = p.id)
  RETURNING product_id
)
UPDATE marketplace_products mp
SET status = 'draft'
FROM added
WHERE mp.id = added.product_id
  AND mp.status = 'active';

-- After the backfill, so no existing row trips it. A physical product can't be
-- approved and live without a shipping profile. Drafts and pending products
-- may still lack one while the seller works on them.
ALTER TABLE marketplace_products DROP CONSTRAINT IF EXISTS mp_physical_ships;
ALTER TABLE marketplace_products ADD CONSTRAINT mp_physical_ships CHECK (
  product_kind = 'digital'
  OR shipping_profile_id IS NOT NULL
  OR NOT (status = 'active' AND review_status = 'approved')
);

-- ─── 10. Report queue types ──────────────────────────────────────────────────

ALTER TABLE public.moderation_queue DROP CONSTRAINT IF EXISTS moderation_queue_queue_type_check;
ALTER TABLE public.moderation_queue ADD CONSTRAINT moderation_queue_queue_type_check
  CHECK (queue_type IN (
    'claim',
    'correction',
    'review',
    'flagged_listing',
    'verification',
    'new_submission',
    'message_report',
    'photo_report',
    'review_report',
    'product_review',
    'listing_report'
  ));

-- ─── 11. Sellers can't approve themselves ────────────────────────────────────

CREATE OR REPLACE FUNCTION marketplace_products_review_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    IF TG_OP = 'INSERT' THEN
      NEW.review_status := 'pending';
      NEW.approved_at := NULL;
      NEW.approved_by := NULL;
    ELSIF NEW.review_status IS DISTINCT FROM OLD.review_status
       OR NEW.approved_at IS DISTINCT FROM OLD.approved_at
       OR NEW.approved_by IS DISTINCT FROM OLD.approved_by THEN
      RAISE EXCEPTION 'review fields are set by review only'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS marketplace_products_review_guard ON marketplace_products;
CREATE TRIGGER marketplace_products_review_guard
  BEFORE INSERT OR UPDATE ON marketplace_products
  FOR EACH ROW EXECUTE FUNCTION marketplace_products_review_guard();

-- ─── 12. The purchasable rule ────────────────────────────────────────────────

-- In stock: active, priced, and unlimited or holding more than open
-- reservations. Open = not committed, not released, not expired. A committed
-- reservation has already come off quantity (226).
CREATE OR REPLACE FUNCTION marketplace_variant_in_stock(p_variant_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM product_variants v
    WHERE v.id = p_variant_id
      AND v.is_active
      AND v.price_cents IS NOT NULL
      AND (
        v.stock_mode = 'unlimited'
        OR v.quantity > coalesce((
          SELECT sum(r.quantity)
          FROM stock_reservations r
          WHERE r.variant_id = v.id
            AND r.committed_at IS NULL
            AND r.released_at IS NULL
            AND r.expires_at > now()
        ), 0)
      )
  )
$$;

CREATE OR REPLACE FUNCTION marketplace_product_is_purchasable(p_product_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM marketplace_products p
    JOIN listings l         ON l.id = p.listing_id
    JOIN seller_accounts sa ON sa.listing_id = p.listing_id
    LEFT JOIN seller_status ss ON ss.listing_id = p.listing_id
    WHERE p.id = p_product_id
      AND p.status = 'active'
      AND p.review_status = 'approved'
      AND l.status = 'published'
      AND l.deleted_at IS NULL
      AND l.tier IN ('growth', 'premium')
      AND sa.charges_enabled
      AND sa.payouts_enabled
      AND ss.suspended_at IS NULL
      AND (p.product_kind = 'digital' OR p.shipping_profile_id IS NOT NULL)
      AND (p.restricted_category IS NULL OR p.restricted_attested_at IS NOT NULL)
      AND EXISTS (
        SELECT 1 FROM product_variants v
        WHERE v.product_id = p.id
          AND marketplace_variant_in_stock(v.id)
      )
  )
$$;

REVOKE ALL ON FUNCTION marketplace_variant_in_stock(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION marketplace_product_is_purchasable(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION marketplace_variant_in_stock(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION marketplace_product_is_purchasable(uuid) TO anon, authenticated;

-- ─── 13. The view ────────────────────────────────────────────────────────────

-- Columns are listed, not p.*, so external_purchase_url and the review and
-- import bookkeeping stay out of public reads.
CREATE OR REPLACE VIEW marketplace_purchasable_products
WITH (security_invoker = true) AS
SELECT
  p.id,
  p.listing_id,
  p.name,
  p.slug,
  p.global_slug,
  p.description,
  p.compare_at_price_cents,
  p.price_display_text,
  p.cover_image_url,
  p.category_id,
  p.department,
  p.product_type,
  p.tags,
  p.shipping_options,
  p.product_kind,
  p.shipping_profile_id,
  p.ships_to_override,
  p.return_policy_days,
  p.return_policy_note,
  p.restricted_category,
  p.created_at,
  p.updated_at,
  (SELECT count(*)::integer
     FROM product_variants v
    WHERE v.product_id = p.id
      AND marketplace_variant_in_stock(v.id)) AS in_stock_variant_count,
  (SELECT min(v.price_cents)
     FROM product_variants v
    WHERE v.product_id = p.id
      AND marketplace_variant_in_stock(v.id)) AS min_price_cents
FROM marketplace_products p
WHERE marketplace_product_is_purchasable(p.id);

GRANT SELECT ON marketplace_purchasable_products TO anon, authenticated;

-- ─── 14. RLS ─────────────────────────────────────────────────────────────────

-- Products: the public branch is now "purchasable". The owner branch is as
-- 20261028000000 wrote it.
DROP POLICY IF EXISTS "marketplace_products_read" ON marketplace_products;
CREATE POLICY "marketplace_products_read"
  ON marketplace_products FOR SELECT
  USING (
    marketplace_product_is_purchasable(id)
    OR
    (
      auth.uid() IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM listings
        WHERE listings.id = marketplace_products.listing_id
          AND listings.owner_user_id = auth.uid()
          AND listings.deleted_at IS NULL
      )
    )
  );

ALTER TABLE shipping_profiles   ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_variants    ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_images      ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_files       ENABLE ROW LEVEL SECURITY;
ALTER TABLE seller_status       ENABLE ROW LEVEL SECURITY;
ALTER TABLE seller_accounts     ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_reservations  ENABLE ROW LEVEL SECURITY;

-- shipping_profiles: owner only. Checkout reads them with the service role.
DROP POLICY IF EXISTS "shipping_profiles_owner" ON shipping_profiles;
CREATE POLICY "shipping_profiles_owner"
  ON shipping_profiles FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM listings
      WHERE listings.id = shipping_profiles.listing_id
        AND listings.owner_user_id = auth.uid()
        AND listings.deleted_at IS NULL
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM listings
      WHERE listings.id = shipping_profiles.listing_id
        AND listings.owner_user_id = auth.uid()
        AND listings.deleted_at IS NULL
    )
  );

-- Variants and images: public when the product is purchasable; owner always.
DROP POLICY IF EXISTS "product_variants_public_read" ON product_variants;
CREATE POLICY "product_variants_public_read"
  ON product_variants FOR SELECT
  USING (is_active AND marketplace_product_is_purchasable(product_id));

DROP POLICY IF EXISTS "product_variants_owner" ON product_variants;
CREATE POLICY "product_variants_owner"
  ON product_variants FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM marketplace_products p
      JOIN listings l ON l.id = p.listing_id
      WHERE p.id = product_variants.product_id
        AND l.owner_user_id = auth.uid()
        AND l.deleted_at IS NULL
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM marketplace_products p
      JOIN listings l ON l.id = p.listing_id
      WHERE p.id = product_variants.product_id
        AND l.owner_user_id = auth.uid()
        AND l.deleted_at IS NULL
    )
  );

DROP POLICY IF EXISTS "product_images_public_read" ON product_images;
CREATE POLICY "product_images_public_read"
  ON product_images FOR SELECT
  USING (marketplace_product_is_purchasable(product_id));

DROP POLICY IF EXISTS "product_images_owner" ON product_images;
CREATE POLICY "product_images_owner"
  ON product_images FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM marketplace_products p
      JOIN listings l ON l.id = p.listing_id
      WHERE p.id = product_images.product_id
        AND l.owner_user_id = auth.uid()
        AND l.deleted_at IS NULL
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM marketplace_products p
      JOIN listings l ON l.id = p.listing_id
      WHERE p.id = product_images.product_id
        AND l.owner_user_id = auth.uid()
        AND l.deleted_at IS NULL
    )
  );

-- Files: never public. Owner manages their own; buyers download through 228.
DROP POLICY IF EXISTS "product_files_owner" ON product_files;
CREATE POLICY "product_files_owner"
  ON product_files FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM marketplace_products p
      JOIN listings l ON l.id = p.listing_id
      WHERE p.id = product_files.product_id
        AND l.owner_user_id = auth.uid()
        AND l.deleted_at IS NULL
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM marketplace_products p
      JOIN listings l ON l.id = p.listing_id
      WHERE p.id = product_files.product_id
        AND l.owner_user_id = auth.uid()
        AND l.deleted_at IS NULL
    )
  );

-- seller_status and seller_accounts: owner reads own; writes are service role.
DROP POLICY IF EXISTS "seller_status_owner_read" ON seller_status;
CREATE POLICY "seller_status_owner_read"
  ON seller_status FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM listings
      WHERE listings.id = seller_status.listing_id
        AND listings.owner_user_id = auth.uid()
        AND listings.deleted_at IS NULL
    )
  );

DROP POLICY IF EXISTS "seller_accounts_owner_read" ON seller_accounts;
CREATE POLICY "seller_accounts_owner_read"
  ON seller_accounts FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM listings
      WHERE listings.id = seller_accounts.listing_id
        AND listings.owner_user_id = auth.uid()
        AND listings.deleted_at IS NULL
    )
  );

-- stock_reservations: no policies. Service role only.

-- ─── 15. Storage ─────────────────────────────────────────────────────────────

DO $$
BEGIN
  IF to_regclass('storage.buckets') IS NOT NULL THEN
    INSERT INTO storage.buckets (id, name, public)
    VALUES ('product-files', 'product-files', false)
    ON CONFLICT (id) DO NOTHING;
  END IF;
END
$$;
