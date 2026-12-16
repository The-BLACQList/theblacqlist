-- =============================================================================
-- Shop Settings (Shop round 2, track 2e; founder 2026-12-15)
-- =============================================================================
-- "Shop should be as easy to manage as a Shopify or an Etsy." One page for
-- what a seller sets once and changes now and then:
--
--   1. seller_accounts gets the shop's About text, a return note under the
--      return policy, and Vacation Mode with a note for shoppers.
--   2. shipping_profiles gets one default per page. New products start on it.
--      Each page's oldest profile becomes its default.
--   3. marketplace_product_is_purchasable leaves out a shop on vacation, so
--      its items leave the Shop, the storefront, the cart and checkout at
--      once, and come back when Vacation Mode is off. The rest of the
--      function is unchanged from 20270109000000_fresh_food_closed.sql.
--
-- Sellers read seller_accounts under RLS and never write it: the settings
-- actions write with the service role after sellerListing().
--
-- Down: re-run section 2 of 20270109000000_fresh_food_closed.sql; DROP INDEX
-- IF EXISTS shipping_profiles_one_default; ALTER TABLE shipping_profiles DROP
-- COLUMN IF EXISTS is_default; ALTER TABLE seller_accounts DROP COLUMN IF
-- EXISTS shop_about, DROP COLUMN IF EXISTS return_note, DROP COLUMN IF EXISTS
-- vacation_mode, DROP COLUMN IF EXISTS vacation_note, DROP COLUMN IF EXISTS
-- vacation_started_at.
-- =============================================================================

-- ─── 1. Shop text and Vacation Mode ─────────────────────────────────────────

ALTER TABLE seller_accounts
  ADD COLUMN IF NOT EXISTS shop_about          text,
  ADD COLUMN IF NOT EXISTS return_note         text,
  ADD COLUMN IF NOT EXISTS vacation_mode       boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS vacation_note       text,
  ADD COLUMN IF NOT EXISTS vacation_started_at timestamptz;

ALTER TABLE seller_accounts DROP CONSTRAINT IF EXISTS seller_accounts_shop_about_len;
ALTER TABLE seller_accounts ADD CONSTRAINT seller_accounts_shop_about_len
  CHECK (shop_about IS NULL OR char_length(shop_about) <= 600);
ALTER TABLE seller_accounts DROP CONSTRAINT IF EXISTS seller_accounts_return_note_len;
ALTER TABLE seller_accounts ADD CONSTRAINT seller_accounts_return_note_len
  CHECK (return_note IS NULL OR char_length(return_note) <= 300);
ALTER TABLE seller_accounts DROP CONSTRAINT IF EXISTS seller_accounts_vacation_note_len;
ALTER TABLE seller_accounts ADD CONSTRAINT seller_accounts_vacation_note_len
  CHECK (vacation_note IS NULL OR char_length(vacation_note) <= 200);

-- ─── 2. One default shipping profile per page ───────────────────────────────

ALTER TABLE shipping_profiles
  ADD COLUMN IF NOT EXISTS is_default boolean NOT NULL DEFAULT false;

CREATE UNIQUE INDEX IF NOT EXISTS shipping_profiles_one_default
  ON shipping_profiles (listing_id) WHERE is_default;

UPDATE shipping_profiles sp
SET is_default = true
WHERE sp.id IN (
  SELECT DISTINCT ON (listing_id) id
  FROM shipping_profiles
  ORDER BY listing_id, created_at, id
)
AND NOT EXISTS (
  SELECT 1 FROM shipping_profiles d WHERE d.listing_id = sp.listing_id AND d.is_default
);

-- ─── 3. Purchasable leaves out a shop on vacation ───────────────────────────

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
      AND NOT sa.vacation_mode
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
