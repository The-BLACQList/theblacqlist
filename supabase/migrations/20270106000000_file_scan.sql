-- =============================================================================
-- Digital files are scanned before buyers get them (Shop sweep, founder call
-- 2026-12-12; vendor Scanii, picked 2026-12-14)
-- =============================================================================
-- A new file starts not_scanned. lib/marketplace/fileScan.ts asks Scanii to
-- fetch it through a signed link, and the answer marks it clean or flagged.
-- From here on a digital product needs a clean file to be bought, and an
-- order's download grant lists clean files and no others. Until now both
-- rules let a not_scanned file through.
--
-- Staging only via sq.sh; on the go-live prod migration list. Files already
-- uploaded are picked up by the scan sweep in the marketplace-transfers cron
-- once SCANII_KEY and SCANII_SECRET are set; until then digital products
-- can't be bought.
-- =============================================================================

-- ─── 1. Scan bookkeeping ─────────────────────────────────────────────────────

ALTER TABLE product_files
  ADD COLUMN IF NOT EXISTS scan_id           text,
  ADD COLUMN IF NOT EXISTS scan_requested_at timestamptz,
  ADD COLUMN IF NOT EXISTS scan_attempts     integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS scanned_at        timestamptz,
  ADD COLUMN IF NOT EXISTS scan_findings     text[],
  ADD COLUMN IF NOT EXISTS scan_error        text;

-- The sweep's work list: files still waiting on a scan.
CREATE INDEX IF NOT EXISTS product_files_scan_pending_idx
  ON product_files (scan_requested_at NULLS FIRST)
  WHERE scan_status = 'not_scanned';

-- ─── 2. Media ready: a clean file ────────────────────────────────────────────

-- Same as 20261223 with one change: a digital product needs a clean file, not
-- just one that isn't flagged.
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
      WHERE f.product_id = p.id AND f.scan_status = 'clean'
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

-- ─── 3. Download grants: clean files ─────────────────────────────────────────

-- Same as 20261229 with one change: the grant lists clean files.
CREATE OR REPLACE FUNCTION grant_downloads(p_order_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM orders WHERE id = p_order_id AND status IN ('paid', 'partially_refunded', 'refunded')) THEN
    RETURN 0;
  END IF;
  WITH added AS (
    INSERT INTO download_grants (order_item_id, order_id, seller_order_id, files)
    SELECT oi.id, oi.order_id, oi.seller_order_id, coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', f.id, 'storage_path', f.storage_path, 'filename', f.filename,
                                          'mime', f.mime, 'bytes', f.bytes) ORDER BY f.created_at, f.id)
      FROM product_files f
      WHERE f.product_id = oi.product_id AND f.scan_status = 'clean'
    ), '[]'::jsonb)
    FROM order_items oi
    WHERE oi.order_id = p_order_id AND oi.product_kind = 'digital'
    ON CONFLICT (order_item_id) DO NOTHING
    RETURNING 1
  )
  SELECT count(*) INTO v_count FROM added;
  RETURN v_count;
END
$$;

REVOKE ALL ON FUNCTION grant_downloads(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION grant_downloads(uuid) TO service_role;
