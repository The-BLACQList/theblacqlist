-- =============================================================================
-- Ticket 212: a brand claims its directory entry and attests.
-- =============================================================================
-- Ticket 211 added claimed_by, attested_at and attest_version to
-- directory_brands. This adds the claim that waits for the founder before any
-- of them is written.
--
-- Why a new table and not `claims`: claims.listing_id is NOT NULL and points at
-- listings, and approving a claim there makes the person a page owner
-- (user_roles, trust_tier). A directory brand is not a listing, and claiming it
-- grants no page. Bending `claims` would mean a nullable listing_id and a
-- second meaning for every query that reads it, so brand claims get their own
-- small table (GATE-DATA: staging first, down plan below).
--
--   * directory_brand_claims: who asked, their role at the brand, the contact
--     email they gave, the attest version and time, and the founder's answer.
--     One open claim per person per brand.
--   * directory_brands.brand_updated_at: when the claimed brand last changed
--     its own entry, so 217 can say "Reported by the brand · updated {date}"
--     from the brand's edits, not from admin edits.
--   * approve_directory_brand_claim(): approval in one transaction. It refuses
--     to overwrite a different claimed_by (the ticket 159 rule), and a refused
--     approval leaves the claim pending and the brand untouched.
--
-- RLS: the claimant reads their own claims. No write policies: claims are
-- written by server actions with the service role, after their checks.
--
-- Idempotent: safe to run twice.
--
-- DOWN (tested in tests/migrations/directory-brand-claims.test.ts):
--   DROP FUNCTION IF EXISTS approve_directory_brand_claim(uuid, uuid);
--   DROP TABLE IF EXISTS directory_brand_claims;
--   ALTER TABLE directory_brands DROP COLUMN IF EXISTS brand_updated_at;
-- =============================================================================

ALTER TABLE directory_brands ADD COLUMN IF NOT EXISTS brand_updated_at timestamptz;

CREATE TABLE IF NOT EXISTS directory_brand_claims (
  id               uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  brand_id         uuid NOT NULL REFERENCES directory_brands(id) ON DELETE CASCADE,
  claimant_id      uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  role_at_brand    text NOT NULL,
  contact_email    text NOT NULL,
  attest_version   text NOT NULL,
  attested_at      timestamptz NOT NULL DEFAULT now(),
  status           text NOT NULL DEFAULT 'pending',
  decline_reason   text,
  reviewed_by      uuid REFERENCES profiles(id) ON DELETE SET NULL,
  reviewed_at      timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT dbc_status CHECK (status IN ('pending', 'approved', 'declined', 'withdrawn')),
  CONSTRAINT dbc_role CHECK (role_at_brand IN ('owner', 'manager', 'authorized_agent')),
  CONSTRAINT dbc_email CHECK (contact_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  -- A declined claim says why; nothing else carries a reason.
  CONSTRAINT dbc_decline_reason CHECK ((status = 'declined') = (decline_reason IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS directory_brand_claims_brand_idx    ON directory_brand_claims (brand_id);
CREATE INDEX IF NOT EXISTS directory_brand_claims_claimant_idx ON directory_brand_claims (claimant_id);
CREATE INDEX IF NOT EXISTS directory_brand_claims_pending_idx
  ON directory_brand_claims (created_at) WHERE status = 'pending';

-- One open claim per person per brand. Two people may each have one open on
-- the same brand; approval settles it (the second is refused).
CREATE UNIQUE INDEX IF NOT EXISTS directory_brand_claims_one_open
  ON directory_brand_claims (brand_id, claimant_id) WHERE status = 'pending';

DROP TRIGGER IF EXISTS directory_brand_claims_updated_at ON directory_brand_claims;
CREATE TRIGGER directory_brand_claims_updated_at
  BEFORE UPDATE ON directory_brand_claims
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE directory_brand_claims ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "directory_brand_claims_own_read" ON directory_brand_claims;
CREATE POLICY "directory_brand_claims_own_read"
  ON directory_brand_claims FOR SELECT
  TO authenticated
  USING (claimant_id = auth.uid());

REVOKE ALL ON directory_brand_claims FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON directory_brand_claims FROM authenticated;
GRANT SELECT ON directory_brand_claims TO authenticated;

-- ─── Approval ────────────────────────────────────────────────────────────────
-- Returns 'approved', or why not: 'not_found', 'not_pending', 'self_review',
-- 'owner_conflict'. Only 'approved' writes anything.
CREATE OR REPLACE FUNCTION approve_directory_brand_claim(p_claim_id uuid, p_admin_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  c directory_brand_claims%ROWTYPE;
  owner uuid;
BEGIN
  SELECT * INTO c FROM directory_brand_claims WHERE id = p_claim_id FOR UPDATE;
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  IF c.status <> 'pending' THEN RETURN 'not_pending'; END IF;
  IF c.claimant_id = p_admin_id THEN RETURN 'self_review'; END IF;

  SELECT claimed_by INTO owner FROM directory_brands WHERE id = c.brand_id FOR UPDATE;
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  IF owner IS NOT NULL AND owner <> c.claimant_id THEN RETURN 'owner_conflict'; END IF;

  UPDATE directory_brands
     SET claimed_by = c.claimant_id,
         attested_at = c.attested_at,
         attest_version = c.attest_version,
         updated_by = p_admin_id
   WHERE id = c.brand_id;

  UPDATE directory_brand_claims
     SET status = 'approved', reviewed_by = p_admin_id, reviewed_at = now()
   WHERE id = c.id;

  RETURN 'approved';
END $$;

REVOKE ALL ON FUNCTION approve_directory_brand_claim(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION approve_directory_brand_claim(uuid, uuid) TO service_role;
