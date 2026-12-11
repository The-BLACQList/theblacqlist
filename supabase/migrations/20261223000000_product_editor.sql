-- =============================================================================
-- Ticket 222 (as amended by 355): the product editor's photo and file rules.
-- =============================================================================
-- Founder 2026-12-10 (355): a physical product needs a real Main photo and at
-- least 1 more real photo, then up to 6 Styled images, 8 in all. Each variant
-- that looks different needs its own real photo. Styled images may use AI for
-- the scene, never the item. An AI-edited photo the seller says is real is held
-- for a person to look at and stays hidden until then.
--
-- What this changes:
--
--   * product_images:
--       - attested_at / attested_by → real_confirmed_at / real_confirmed_by.
--         The tick is per real photo now, and Styled images don't carry one,
--         so pi_attested becomes pi_real_confirmed (a tick needs its wording
--         version). attest_version keeps its name: it is that version.
--       - kind main | real | styled, default real. One Main per product.
--       - review_status ok | held | removed, default ok.
--       - variant_id, the variant a real photo shows (ON DELETE SET NULL).
--       - pi_verdict also allows provenance->>'kind' generated | edited.
--   * product_variants.looks_different: this variant needs its own photo.
--   * marketplace_products.made_with_ai: the digital "Made with AI" disclosure.
--   * marketplace_product_media_ready(id), SECURITY DEFINER: the photo rule
--     above for physical products, a file that isn't flagged for digital ones.
--     marketplace_product_is_purchasable calls it, so a photo removed after
--     approval hides the product too.
--   * Public image reads also need review_status = ok.
--   * Owners read and delete their own images and files, but no longer insert
--     or update them directly: those go through POST /api/upload and the
--     editor's actions, which run the provenance check and then write with the
--     service role. Otherwise a seller could skip the check by writing a row.
--
-- Release: GATE-DATA. Staging (fmbohsloskqbmlwbzpjm) only, from the
-- staging/shop branch. Production waits for the founder.
--
-- Idempotent: safe to run twice.
--
-- DOWN (tested in tests/migrations/product-editor.test.ts). First re-run
-- marketplace_product_is_purchasable from 20261222000000_marketplace_catalog.sql
-- (section 12), which drops the media check. Then run the lines below, each
-- starting "--   ". Held and removed images become public again if the
-- product is purchasable, so delete them first if that matters:
--   DROP POLICY IF EXISTS "product_images_owner_read" ON product_images;
--   DROP POLICY IF EXISTS "product_images_owner_delete" ON product_images;
--   DROP POLICY IF EXISTS "product_files_owner_read" ON product_files;
--   DROP POLICY IF EXISTS "product_files_owner_delete" ON product_files;
--   CREATE POLICY "product_images_owner" ON product_images FOR ALL TO authenticated
--     USING (EXISTS (SELECT 1 FROM marketplace_products p JOIN listings l ON l.id = p.listing_id
--       WHERE p.id = product_images.product_id AND l.owner_user_id = auth.uid() AND l.deleted_at IS NULL))
--     WITH CHECK (EXISTS (SELECT 1 FROM marketplace_products p JOIN listings l ON l.id = p.listing_id
--       WHERE p.id = product_images.product_id AND l.owner_user_id = auth.uid() AND l.deleted_at IS NULL));
--   CREATE POLICY "product_files_owner" ON product_files FOR ALL TO authenticated
--     USING (EXISTS (SELECT 1 FROM marketplace_products p JOIN listings l ON l.id = p.listing_id
--       WHERE p.id = product_files.product_id AND l.owner_user_id = auth.uid() AND l.deleted_at IS NULL))
--     WITH CHECK (EXISTS (SELECT 1 FROM marketplace_products p JOIN listings l ON l.id = p.listing_id
--       WHERE p.id = product_files.product_id AND l.owner_user_id = auth.uid() AND l.deleted_at IS NULL));
--   DROP POLICY IF EXISTS "product_images_public_read" ON product_images;
--   CREATE POLICY "product_images_public_read" ON product_images FOR SELECT
--     USING (marketplace_product_is_purchasable(product_id));
--   DROP FUNCTION IF EXISTS marketplace_product_media_ready(uuid);
--   DROP INDEX IF EXISTS product_images_one_main;
--   DROP INDEX IF EXISTS product_images_variant_idx;
--   ALTER TABLE product_images DROP CONSTRAINT IF EXISTS pi_real_confirmed;
--   ALTER TABLE product_images DROP CONSTRAINT IF EXISTS pi_kind;
--   ALTER TABLE product_images DROP CONSTRAINT IF EXISTS pi_review_status;
--   ALTER TABLE product_images DROP COLUMN IF EXISTS kind, DROP COLUMN IF EXISTS review_status,
--     DROP COLUMN IF EXISTS variant_id;
--   ALTER TABLE product_images RENAME COLUMN real_confirmed_at TO attested_at;
--   ALTER TABLE product_images RENAME COLUMN real_confirmed_by TO attested_by;
--   UPDATE product_images SET attested_at = coalesce(attested_at, created_at),
--     attest_version = coalesce(attest_version, 'pre-222');
--   ALTER TABLE product_images ADD CONSTRAINT pi_attested
--     CHECK (attested_at IS NOT NULL AND attest_version IS NOT NULL);
--   ALTER TABLE product_images DROP CONSTRAINT IF EXISTS pi_verdict;
--   ALTER TABLE product_images ADD CONSTRAINT pi_verdict CHECK (provenance->>'verdict' IS NULL
--     OR provenance->>'verdict' IN ('clean', 'ai_tagged', 'unknown'));
--   ALTER TABLE product_variants DROP COLUMN IF EXISTS looks_different;
--   ALTER TABLE marketplace_products DROP COLUMN IF EXISTS made_with_ai;
-- =============================================================================

-- ─── 1. product_images ───────────────────────────────────────────────────────

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'product_images' AND column_name = 'attested_at'
  ) THEN
    ALTER TABLE product_images RENAME COLUMN attested_at TO real_confirmed_at;
  END IF;
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'product_images' AND column_name = 'attested_by'
  ) THEN
    ALTER TABLE product_images RENAME COLUMN attested_by TO real_confirmed_by;
  END IF;
END
$$;

ALTER TABLE product_images
  ADD COLUMN IF NOT EXISTS kind          text NOT NULL DEFAULT 'real',
  ADD COLUMN IF NOT EXISTS review_status text NOT NULL DEFAULT 'ok',
  ADD COLUMN IF NOT EXISTS variant_id    uuid REFERENCES product_variants(id) ON DELETE SET NULL;

-- A Styled image has no tick. A ticked photo says which words the seller saw.
ALTER TABLE product_images DROP CONSTRAINT IF EXISTS pi_attested;
ALTER TABLE product_images DROP CONSTRAINT IF EXISTS pi_real_confirmed;
ALTER TABLE product_images ADD CONSTRAINT pi_real_confirmed
  CHECK (real_confirmed_at IS NULL OR attest_version IS NOT NULL);

ALTER TABLE product_images DROP CONSTRAINT IF EXISTS pi_kind;
ALTER TABLE product_images ADD CONSTRAINT pi_kind
  CHECK (kind IN ('main', 'real', 'styled'));

ALTER TABLE product_images DROP CONSTRAINT IF EXISTS pi_review_status;
ALTER TABLE product_images ADD CONSTRAINT pi_review_status
  CHECK (review_status IN ('ok', 'held', 'removed'));

-- { checked_at, signal, detail, verdict, kind }: kind is the AI kind (355).
ALTER TABLE product_images DROP CONSTRAINT IF EXISTS pi_verdict;
ALTER TABLE product_images ADD CONSTRAINT pi_verdict CHECK (
  (provenance->>'verdict' IS NULL OR provenance->>'verdict' IN ('clean', 'ai_tagged', 'unknown'))
  AND (provenance->>'kind' IS NULL OR provenance->>'kind' IN ('generated', 'edited'))
);

-- One Main per product. A removed Main doesn't count, so a new one can replace it.
CREATE UNIQUE INDEX IF NOT EXISTS product_images_one_main
  ON product_images (product_id)
  WHERE kind = 'main' AND review_status <> 'removed';

CREATE INDEX IF NOT EXISTS product_images_variant_idx
  ON product_images (variant_id)
  WHERE variant_id IS NOT NULL;

-- ─── 2. Variants and products ───────────────────────────────────────────────

ALTER TABLE product_variants
  ADD COLUMN IF NOT EXISTS looks_different boolean NOT NULL DEFAULT false;

ALTER TABLE marketplace_products
  ADD COLUMN IF NOT EXISTS made_with_ai boolean NOT NULL DEFAULT false;

-- ─── 3. Media ready ──────────────────────────────────────────────────────────

-- Physical: a real Main, at least 2 real photos in all, and a real photo of
-- each active variant that looks different. Real = Main or Real slot, ok, and
-- ticked. Digital: at least one file that isn't flagged.
CREATE OR REPLACE FUNCTION marketplace_product_media_ready(p_product_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE p.product_kind
    WHEN 'digital' THEN EXISTS (
      SELECT 1 FROM product_files f
      WHERE f.product_id = p.id AND f.scan_status <> 'flagged'
    )
    ELSE (
      EXISTS (
        SELECT 1 FROM product_images i
        WHERE i.product_id = p.id AND i.kind = 'main'
          AND i.review_status = 'ok' AND i.real_confirmed_at IS NOT NULL
      )
      AND (
        SELECT count(*) FROM product_images i
        WHERE i.product_id = p.id AND i.kind IN ('main', 'real')
          AND i.review_status = 'ok' AND i.real_confirmed_at IS NOT NULL
      ) >= 2
      AND NOT EXISTS (
        SELECT 1 FROM product_variants v
        WHERE v.product_id = p.id AND v.is_active AND v.looks_different
          AND NOT EXISTS (
            SELECT 1 FROM product_images i
            WHERE i.product_id = p.id AND i.variant_id = v.id
              AND i.kind IN ('main', 'real')
              AND i.review_status = 'ok' AND i.real_confirmed_at IS NOT NULL
          )
      )
    )
  END
  FROM marketplace_products p
  WHERE p.id = p_product_id
$$;

REVOKE ALL ON FUNCTION marketplace_product_media_ready(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION marketplace_product_media_ready(uuid) TO anon, authenticated;

-- 221's rule plus media ready. Same signature, so the view and the policies
-- that call it pick this up without being recreated.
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
      AND marketplace_product_media_ready(p.id)
  )
$$;

REVOKE ALL ON FUNCTION marketplace_product_is_purchasable(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION marketplace_product_is_purchasable(uuid) TO anon, authenticated;

-- ─── 4. Policies ─────────────────────────────────────────────────────────────

DROP POLICY IF EXISTS "product_images_public_read" ON product_images;
CREATE POLICY "product_images_public_read"
  ON product_images FOR SELECT
  USING (review_status = 'ok' AND marketplace_product_is_purchasable(product_id));

DROP POLICY IF EXISTS "product_images_owner" ON product_images;

DROP POLICY IF EXISTS "product_images_owner_read" ON product_images;
CREATE POLICY "product_images_owner_read"
  ON product_images FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM marketplace_products p
      JOIN listings l ON l.id = p.listing_id
      WHERE p.id = product_images.product_id
        AND l.owner_user_id = auth.uid()
        AND l.deleted_at IS NULL
    )
  );

-- A removed image is the moderators' record; the seller can't delete it.
DROP POLICY IF EXISTS "product_images_owner_delete" ON product_images;
CREATE POLICY "product_images_owner_delete"
  ON product_images FOR DELETE
  TO authenticated
  USING (
    review_status <> 'removed'
    AND EXISTS (
      SELECT 1 FROM marketplace_products p
      JOIN listings l ON l.id = p.listing_id
      WHERE p.id = product_images.product_id
        AND l.owner_user_id = auth.uid()
        AND l.deleted_at IS NULL
    )
  );

DROP POLICY IF EXISTS "product_files_owner" ON product_files;

DROP POLICY IF EXISTS "product_files_owner_read" ON product_files;
CREATE POLICY "product_files_owner_read"
  ON product_files FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM marketplace_products p
      JOIN listings l ON l.id = p.listing_id
      WHERE p.id = product_files.product_id
        AND l.owner_user_id = auth.uid()
        AND l.deleted_at IS NULL
    )
  );

DROP POLICY IF EXISTS "product_files_owner_delete" ON product_files;
CREATE POLICY "product_files_owner_delete"
  ON product_files FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM marketplace_products p
      JOIN listings l ON l.id = p.listing_id
      WHERE p.id = product_files.product_id
        AND l.owner_user_id = auth.uid()
        AND l.deleted_at IS NULL
    )
  );
