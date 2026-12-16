-- =============================================================================
-- Fresh food is closed to sellers (Shop round 2, founder 2026-12-15)
-- =============================================================================
-- Fresh produce, meat, seafood, eggs and dairy can't be sold online in the
-- Shop. lib/marketplace/prohibited.ts closes the department in the editor and
-- productSaveSchema refuses it; this is the database's half:
--
--   1. A seller product can't be put into produce_meat_seafood. The directory
--      (directory_products) keeps the department: a brand's eggs at a store
--      near you aren't sold online.
--   2. marketplace_product_is_purchasable leaves it out, so a row made before
--      this can't be bought. The rest of the function is unchanged from
--      20261225000000_seller_payments.sql section 2.
--
-- A trigger, not a CHECK: older rows in the department stay readable and an
-- admin can still hide or archive them.
--
-- Down: DROP TRIGGER IF EXISTS marketplace_products_fresh_food_closed ON
-- marketplace_products; DROP FUNCTION IF EXISTS
-- marketplace_products_fresh_food_closed(); then re-run section 2 of
-- 20261225000000_seller_payments.sql.
-- =============================================================================

-- ─── 1. No new seller products in the fresh department ──────────────────────

CREATE OR REPLACE FUNCTION marketplace_products_fresh_food_closed()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.department = 'produce_meat_seafood'
     AND (TG_OP = 'INSERT' OR OLD.department IS DISTINCT FROM NEW.department) THEN
    RAISE EXCEPTION 'Fresh produce, meat, seafood, eggs and dairy can''t be sold in the Shop.'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS marketplace_products_fresh_food_closed ON marketplace_products;
CREATE TRIGGER marketplace_products_fresh_food_closed
  BEFORE INSERT OR UPDATE OF department ON marketplace_products
  FOR EACH ROW EXECUTE FUNCTION marketplace_products_fresh_food_closed();

-- ─── 2. Purchasable leaves the fresh department out ─────────────────────────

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
      AND p.hidden_at IS NULL
      AND p.department IS DISTINCT FROM 'produce_meat_seafood'
      AND l.status = 'published'
      AND l.deleted_at IS NULL
      AND l.tier IN ('growth', 'premium')
      AND sa.charges_enabled
      AND sa.payouts_enabled
      AND sa.inform_status <> 'suspended'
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
