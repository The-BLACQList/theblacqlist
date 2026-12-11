-- =============================================================================
-- Ticket 223 (as amended by 355): product review, reports, strikes, proof.
-- =============================================================================
-- Founder 2026-11-13 (pick 4): a person looks at each new seller's first
-- products, then spot checks; shoppers can report a product; 3 strikes
-- suspend a seller. Founder 2026-12-10 (355): the admin can ask for a private
-- Proof Photo, and a product whose proof is late is hidden until one is
-- approved.
--
-- The 223 doc said "no new migration". 221 did add the queue types
-- (product_review, listing_report), but the 355 pieces need storage:
--
--   * marketplace_products.hidden_at / hidden_reason. Set by the service role
--     when 3 shopper reports are open (reports) or a Proof Photo is late
--     (proof_overdue). marketplace_product_is_purchasable needs it null, so a
--     hidden product leaves the view, the public image reads and the cart.
--     The review guard keeps sellers from clearing it.
--   * product_proof_requests: one row per request, service role only (RLS on,
--     no policies, no grants). Admin pages read it with the service role.
--   * The product-proofs bucket, private, with no storage policies: only the
--     service role reads it, and admins see a photo through a short signed URL.
--   * seller_record_approval / seller_add_strike / seller_clear_strikes: the
--     seller_status counters, each one atomic statement, service role only.
--
-- Release: GATE-DATA. Staging (fmbohsloskqbmlwbzpjm) only, from the
-- staging/shop branch. Production waits for the founder.
--
-- Idempotent: safe to run twice.
--
-- DOWN (tested in tests/migrations/product-review.test.ts). First re-run
-- marketplace_product_is_purchasable and marketplace_products_review_guard
-- from 20261223000000_product_editor.sql (section 3) and
-- 20261222000000_marketplace_catalog.sql (section 11), then run the lines
-- below, each starting "--   ". Hidden products come back into the view:
--   DROP FUNCTION IF EXISTS seller_record_approval(uuid);
--   DROP FUNCTION IF EXISTS seller_add_strike(uuid, text);
--   DROP FUNCTION IF EXISTS seller_clear_strikes(uuid);
--   DROP TABLE IF EXISTS product_proof_requests;
--   ALTER TABLE marketplace_products DROP CONSTRAINT IF EXISTS mp_hidden_reason,
--     DROP CONSTRAINT IF EXISTS mp_hidden_pair;
--   ALTER TABLE marketplace_products DROP COLUMN IF EXISTS hidden_at,
--     DROP COLUMN IF EXISTS hidden_reason;
--   DELETE FROM storage.buckets WHERE id = 'product-proofs';  -- once empty
-- =============================================================================

-- ─── 1. marketplace_products: hidden ─────────────────────────────────────────

ALTER TABLE marketplace_products ADD COLUMN IF NOT EXISTS hidden_at timestamptz;
ALTER TABLE marketplace_products ADD COLUMN IF NOT EXISTS hidden_reason text;

ALTER TABLE marketplace_products DROP CONSTRAINT IF EXISTS mp_hidden_reason;
ALTER TABLE marketplace_products ADD CONSTRAINT mp_hidden_reason
  CHECK (hidden_reason IS NULL OR hidden_reason IN ('reports', 'proof_overdue'));
ALTER TABLE marketplace_products DROP CONSTRAINT IF EXISTS mp_hidden_pair;
ALTER TABLE marketplace_products ADD CONSTRAINT mp_hidden_pair
  CHECK ((hidden_at IS NULL) = (hidden_reason IS NULL));

-- 221's guard plus the hidden pair: a seller can't set or clear either.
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
      NEW.hidden_at := NULL;
      NEW.hidden_reason := NULL;
    ELSIF NEW.review_status IS DISTINCT FROM OLD.review_status
       OR NEW.approved_at IS DISTINCT FROM OLD.approved_at
       OR NEW.approved_by IS DISTINCT FROM OLD.approved_by
       OR NEW.hidden_at IS DISTINCT FROM OLD.hidden_at
       OR NEW.hidden_reason IS DISTINCT FROM OLD.hidden_reason THEN
      RAISE EXCEPTION 'review fields are set by review only'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END
$$;

-- ─── 2. The purchasable rule ─────────────────────────────────────────────────

-- 222's rule plus "not hidden". Same signature, so the view and the policies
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
      AND p.hidden_at IS NULL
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

-- ─── 3. product_proof_requests ───────────────────────────────────────────────

-- requested → uploaded → approved | declined, or withdrawn by an admin. Late
-- requests stay "requested" with overdue_at set (the product is hidden then).
-- closed_at starts the 90-day clock after which the cron deletes the row and
-- its photo.
CREATE TABLE IF NOT EXISTS product_proof_requests (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id    uuid NOT NULL REFERENCES marketplace_products(id) ON DELETE CASCADE,
  listing_id    uuid NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  queue_item_id uuid,
  requested_by  uuid NOT NULL,
  requested_at  timestamptz NOT NULL DEFAULT now(),
  due_at        timestamptz NOT NULL,
  reminded_at   timestamptz,
  overdue_at    timestamptz,
  status        text NOT NULL DEFAULT 'requested',
  storage_path  text,
  uploaded_at   timestamptz,
  closed_at     timestamptz,
  closed_by     uuid,
  note          text,

  CONSTRAINT ppr_status   CHECK (status IN ('requested', 'uploaded', 'approved', 'declined', 'withdrawn')),
  CONSTRAINT ppr_due      CHECK (due_at > requested_at),
  CONSTRAINT ppr_uploaded CHECK (status NOT IN ('uploaded', 'approved') OR (storage_path IS NOT NULL AND uploaded_at IS NOT NULL)),
  CONSTRAINT ppr_closed   CHECK ((status IN ('approved', 'declined', 'withdrawn')) = (closed_at IS NOT NULL))
);

-- One open request per product.
CREATE UNIQUE INDEX IF NOT EXISTS product_proof_requests_open
  ON product_proof_requests (product_id)
  WHERE status IN ('requested', 'uploaded');
CREATE INDEX IF NOT EXISTS product_proof_requests_due
  ON product_proof_requests (due_at)
  WHERE status = 'requested';
CREATE INDEX IF NOT EXISTS product_proof_requests_closed
  ON product_proof_requests (closed_at)
  WHERE closed_at IS NOT NULL;

-- Admins only, through the service role. No policy is the whole rule.
ALTER TABLE product_proof_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON product_proof_requests FROM anon, authenticated;

-- ─── 4. seller_status counters ───────────────────────────────────────────────

-- An approved product. The seller is trusted from the 3rd.
CREATE OR REPLACE FUNCTION seller_record_approval(p_listing_id uuid)
RETURNS TABLE (approved_count integer, trust text)
LANGUAGE sql
SET search_path = public
AS $$
  INSERT INTO seller_status AS ss (listing_id, approved_count, trust)
  VALUES (p_listing_id, 1, 'new')
  ON CONFLICT (listing_id) DO UPDATE
    SET approved_count = ss.approved_count + 1,
        trust = CASE WHEN ss.approved_count + 1 >= 3 THEN 'trusted' ELSE ss.trust END
  RETURNING ss.approved_count, ss.trust
$$;

-- One strike. The 3rd suspends the seller; suspended_now says this call did.
CREATE OR REPLACE FUNCTION seller_add_strike(p_listing_id uuid, p_reason text)
RETURNS TABLE (strikes integer, suspended_now boolean)
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_strikes integer;
  v_was     timestamptz;
BEGIN
  INSERT INTO seller_status AS ss (listing_id, strikes)
  VALUES (p_listing_id, 1)
  ON CONFLICT (listing_id) DO UPDATE SET strikes = ss.strikes + 1
  RETURNING ss.strikes, ss.suspended_at INTO v_strikes, v_was;

  IF v_strikes >= 3 AND v_was IS NULL THEN
    UPDATE seller_status
      SET suspended_at = now(), suspended_reason = coalesce(p_reason, 'strikes')
      WHERE listing_id = p_listing_id;
    RETURN QUERY SELECT v_strikes, true;
  ELSE
    RETURN QUERY SELECT v_strikes, false;
  END IF;
END
$$;

-- The founder's reset: strikes to 0 and the suspension lifted.
CREATE OR REPLACE FUNCTION seller_clear_strikes(p_listing_id uuid)
RETURNS TABLE (strikes integer, was_suspended boolean)
LANGUAGE sql
SET search_path = public
AS $$
  WITH before AS (
    SELECT s.strikes, s.suspended_at FROM seller_status s WHERE s.listing_id = p_listing_id FOR UPDATE
  )
  UPDATE seller_status ss
    SET strikes = 0, suspended_at = NULL, suspended_reason = NULL
    FROM before
    WHERE ss.listing_id = p_listing_id
  RETURNING before.strikes, before.suspended_at IS NOT NULL
$$;

REVOKE ALL ON FUNCTION seller_record_approval(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION seller_add_strike(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION seller_clear_strikes(uuid) FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION seller_record_approval(uuid) FROM anon, authenticated;
    REVOKE ALL ON FUNCTION seller_add_strike(uuid, text) FROM anon, authenticated;
    REVOKE ALL ON FUNCTION seller_clear_strikes(uuid) FROM anon, authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION seller_record_approval(uuid) TO service_role;
    GRANT EXECUTE ON FUNCTION seller_add_strike(uuid, text) TO service_role;
    GRANT EXECUTE ON FUNCTION seller_clear_strikes(uuid) TO service_role;
  END IF;
END
$$;

-- ─── 5. Storage ──────────────────────────────────────────────────────────────

-- Private, and no policy on storage.objects names it: anon and signed-in
-- users read nothing, the seller included once it is sent.
DO $$
BEGIN
  IF to_regclass('storage.buckets') IS NOT NULL THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES ('product-proofs', 'product-proofs', false, 10485760,
            ARRAY['image/jpeg', 'image/png', 'image/webp'])
    ON CONFLICT (id) DO UPDATE SET public = false;
  END IF;
END
$$;
