-- =============================================================================
-- Ticket 224: seller payments onboarding (Stripe Connect, agreement, INFORM)
-- =============================================================================
-- 221 made seller_accounts with only what the purchasable view needs. This
-- adds the rest of the seller's setup:
--
--   * Stripe Connect state the Connect webhook keeps in sync: requirements
--     (Stripe's requirements hash), disabled_reason, deauthorized_at, and
--     payouts_ready_at (the first time payouts were on, so "Payouts Are Set
--     Up" is sent once).
--   * The Seller Agreement: the version accepted, when, and by whom.
--   * return_policy: the step 4 default (no returns, 14 days, 30 days).
--   * INFORM Act (inform-act-compliance.md): inform_status, its dates, the
--     seller's contact details and inform_details (legal name, address, and
--     the two disclosure exceptions), and the trailing 12-month sales the
--     nightly job writes.
--
-- The purchasable rule also leaves out a seller whose INFORM status is
-- suspended (10 days without the details). Not a strike.
--
-- marketplace_seller_disclosure(listing_id): the "Seller Details" block for
-- a seller with $20,000 or more in the last 12 months, with the allowed
-- exceptions applied here so the page never gets the hidden parts.
--
-- RLS is unchanged from 221: the owner reads their own row, and only the
-- service role writes.
--
-- Release: GATE-DATA. Staging (fmbohsloskqbmlwbzpjm) only, from the
-- staging/shop branch. Production waits for the founder.
--
-- Idempotent: safe to run twice.
--
-- DOWN (tested in tests/migrations/seller-payments.test.ts). First re-run
-- marketplace_product_is_purchasable from 20261224000000_product_review.sql
-- (section 2), then run the lines below, each starting "--   ":
--   DROP FUNCTION IF EXISTS marketplace_seller_disclosure(uuid);
--   DROP INDEX IF EXISTS seller_accounts_inform_status_idx;
--   ALTER TABLE seller_accounts DROP CONSTRAINT IF EXISTS sa_inform_status,
--     DROP CONSTRAINT IF EXISTS sa_return_policy,
--     DROP CONSTRAINT IF EXISTS sa_agreement_pair,
--     DROP CONSTRAINT IF EXISTS sa_counts;
--   ALTER TABLE seller_accounts DROP COLUMN IF EXISTS requirements,
--     DROP COLUMN IF EXISTS disabled_reason,
--     DROP COLUMN IF EXISTS deauthorized_at,
--     DROP COLUMN IF EXISTS payouts_ready_at,
--     DROP COLUMN IF EXISTS agreement_version,
--     DROP COLUMN IF EXISTS agreement_accepted_at,
--     DROP COLUMN IF EXISTS agreement_accepted_by,
--     DROP COLUMN IF EXISTS return_policy,
--     DROP COLUMN IF EXISTS contact_email,
--     DROP COLUMN IF EXISTS contact_phone,
--     DROP COLUMN IF EXISTS inform_status,
--     DROP COLUMN IF EXISTS inform_required_at,
--     DROP COLUMN IF EXISTS inform_verified_at,
--     DROP COLUMN IF EXISTS inform_certified_at,
--     DROP COLUMN IF EXISTS inform_details,
--     DROP COLUMN IF EXISTS inform_checked_at,
--     DROP COLUMN IF EXISTS sales_12m_count,
--     DROP COLUMN IF EXISTS revenue_12m_cents;
-- =============================================================================

-- ─── 1. seller_accounts: the rest of the columns ─────────────────────────────

ALTER TABLE seller_accounts ADD COLUMN IF NOT EXISTS requirements jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE seller_accounts ADD COLUMN IF NOT EXISTS disabled_reason text;
ALTER TABLE seller_accounts ADD COLUMN IF NOT EXISTS deauthorized_at timestamptz;
ALTER TABLE seller_accounts ADD COLUMN IF NOT EXISTS payouts_ready_at timestamptz;

ALTER TABLE seller_accounts ADD COLUMN IF NOT EXISTS agreement_version text;
ALTER TABLE seller_accounts ADD COLUMN IF NOT EXISTS agreement_accepted_at timestamptz;
ALTER TABLE seller_accounts ADD COLUMN IF NOT EXISTS agreement_accepted_by uuid;

ALTER TABLE seller_accounts ADD COLUMN IF NOT EXISTS return_policy text;

ALTER TABLE seller_accounts ADD COLUMN IF NOT EXISTS contact_email text;
ALTER TABLE seller_accounts ADD COLUMN IF NOT EXISTS contact_phone text;

ALTER TABLE seller_accounts ADD COLUMN IF NOT EXISTS inform_status text NOT NULL DEFAULT 'not_required';
ALTER TABLE seller_accounts ADD COLUMN IF NOT EXISTS inform_required_at timestamptz;
ALTER TABLE seller_accounts ADD COLUMN IF NOT EXISTS inform_verified_at timestamptz;
ALTER TABLE seller_accounts ADD COLUMN IF NOT EXISTS inform_certified_at timestamptz;
-- inform_details: { legal_name, address: { line1, line2, city, state,
-- postal_code, country }, home_address_only, personal_phone_only }
ALTER TABLE seller_accounts ADD COLUMN IF NOT EXISTS inform_details jsonb;
ALTER TABLE seller_accounts ADD COLUMN IF NOT EXISTS inform_checked_at timestamptz;
ALTER TABLE seller_accounts ADD COLUMN IF NOT EXISTS sales_12m_count integer NOT NULL DEFAULT 0;
ALTER TABLE seller_accounts ADD COLUMN IF NOT EXISTS revenue_12m_cents bigint NOT NULL DEFAULT 0;

ALTER TABLE seller_accounts DROP CONSTRAINT IF EXISTS sa_inform_status;
ALTER TABLE seller_accounts ADD CONSTRAINT sa_inform_status
  CHECK (inform_status IN ('not_required', 'required', 'verified', 'suspended'));
ALTER TABLE seller_accounts DROP CONSTRAINT IF EXISTS sa_return_policy;
ALTER TABLE seller_accounts ADD CONSTRAINT sa_return_policy
  CHECK (return_policy IS NULL OR return_policy IN ('none', '14_days', '30_days'));
ALTER TABLE seller_accounts DROP CONSTRAINT IF EXISTS sa_agreement_pair;
ALTER TABLE seller_accounts ADD CONSTRAINT sa_agreement_pair
  CHECK ((agreement_version IS NULL) = (agreement_accepted_at IS NULL));
ALTER TABLE seller_accounts DROP CONSTRAINT IF EXISTS sa_counts;
ALTER TABLE seller_accounts ADD CONSTRAINT sa_counts
  CHECK (sales_12m_count >= 0 AND revenue_12m_cents >= 0);

-- The nightly job reads the sellers it has to act on.
CREATE INDEX IF NOT EXISTS seller_accounts_inform_status_idx
  ON seller_accounts (inform_status)
  WHERE inform_status <> 'not_required';

-- ─── 2. The purchasable rule ─────────────────────────────────────────────────

-- 223's rule plus "INFORM not suspended". Same signature, so the view and the
-- policies that call it pick this up without being recreated.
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

-- ─── 3. Seller details for $20,000 sellers ───────────────────────────────────

-- INFORM §6: a seller with $20,000 or more a year shows its full name,
-- address and contact on product pages. The exceptions a seller certifies:
-- home address only shows state and country; personal phone only shows
-- email, not the phone. NULL when the seller is under $20,000, has not given
-- its details, or they are not checked yet.
CREATE OR REPLACE FUNCTION marketplace_seller_disclosure(p_listing_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_strip_nulls(jsonb_build_object(
    'name',        d->>'legal_name',
    'line1',       CASE WHEN home_only THEN NULL ELSE d->'address'->>'line1' END,
    'line2',       CASE WHEN home_only THEN NULL ELSE d->'address'->>'line2' END,
    'city',        CASE WHEN home_only THEN NULL ELSE d->'address'->>'city' END,
    'postal_code', CASE WHEN home_only THEN NULL ELSE d->'address'->>'postal_code' END,
    'state',       d->'address'->>'state',
    'country',     d->'address'->>'country',
    'phone',       CASE WHEN phone_personal THEN NULL ELSE contact_phone END,
    'email',       contact_email
  ))
  FROM (
    SELECT sa.inform_details AS d,
           coalesce((sa.inform_details->>'home_address_only')::boolean, false) AS home_only,
           coalesce((sa.inform_details->>'personal_phone_only')::boolean, false) AS phone_personal,
           sa.contact_phone,
           sa.contact_email
    FROM seller_accounts sa
    WHERE sa.listing_id = p_listing_id
      AND sa.revenue_12m_cents >= 2000000
      AND sa.inform_status = 'verified'
      AND sa.inform_details ? 'legal_name'
  ) s
$$;

REVOKE ALL ON FUNCTION marketplace_seller_disclosure(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION marketplace_seller_disclosure(uuid) TO anon, authenticated;
