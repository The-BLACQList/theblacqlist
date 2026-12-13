-- =============================================================================
-- Shop sweep, abuse and privacy (M8 + the product-files bucket).
-- =============================================================================
-- M8. A seller read the shopper's name and address forever.
--   seller_order_ship_to() answered for any paid part with a physical line:
--   after a cancel, a refund, or years after delivery. The seller now sees it
--   while there is something to ship: a part to ship, or one shipped or
--   delivered in the last 30 days (a lost parcel, a resend). Canceled parts
--   and older ones get no row; the dashboard and packing slip already show
--   nothing then.
--
-- Bucket. product-files had no size limit of its own: a signed upload URL
-- took any size until the server checked it afterwards. It now refuses
-- anything over 200 MB (PRODUCT_FILE_MAX_BYTES) at upload. The file type is
-- still checked by its first bytes after upload (productFiles.ts), since a
-- browser's content type for zip, wav or epub varies.
--
-- GATE-DATA: staging with the sweep; production at the Shop go-live.
-- Idempotent: safe to run twice.
--
-- DOWN:
--   Re-run seller_order_ship_to from 20261227000000_orders.sql, then
--   UPDATE storage.buckets SET file_size_limit = NULL WHERE id = 'product-files';
-- =============================================================================

CREATE OR REPLACE FUNCTION seller_order_ship_to(p_seller_order_id uuid)
RETURNS TABLE (shipping_name text, shipping_address jsonb)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT o.shipping_name, o.shipping_address
  FROM seller_orders so
  JOIN orders o   ON o.id = so.order_id
  JOIN listings l ON l.id = so.listing_id
  WHERE so.id = p_seller_order_id
    AND l.owner_user_id = auth.uid()
    AND o.status <> 'pending'
    AND (
      so.fulfillment_status = 'to_ship'
      OR (
        so.fulfillment_status IN ('shipped', 'delivered')
        AND greatest(so.shipped_at, so.delivered_at) > now() - interval '30 days'
      )
    )
    AND EXISTS (
      SELECT 1 FROM order_items oi
      WHERE oi.seller_order_id = so.id AND oi.product_kind = 'physical'
    )
$$;

REVOKE ALL ON FUNCTION seller_order_ship_to(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION seller_order_ship_to(uuid) TO authenticated, service_role;

DO $$
BEGIN
  IF to_regclass('storage.buckets') IS NOT NULL THEN
    UPDATE storage.buckets SET file_size_limit = 209715200 WHERE id = 'product-files';
  END IF;
END
$$;
