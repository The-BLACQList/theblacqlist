-- =============================================================================
-- Ticket 485: acquisition_sources, where each claim and each new page came from.
-- =============================================================================
-- One row per claim or per new business or creator page, written by the claim
-- and new-page actions from the bl_ft cookie (first visit in 30 days wins).
--
--   claim_id / listing_id  what it belongs to: exactly one of the two
--   utm_source             the link's tag, or 'none' when there was no tag
--   utm_medium, utm_campaign, utm_content   the other tags, when present
--   referrer_host          the site that sent them, host only, when known
--
-- A claim or page with no row was made before this shipped, or its save
-- failed: the weekly report calls it 'unknown'. Nothing is backfilled.
--
-- Admin only: RLS is on with no policies and no grants, so only the service
-- role reads or writes it. It holds no name, email or user id. Deleting the
-- claim or the page removes the row (CASCADE).
--
-- GATE-DATA: staging first; production on the founder's OK. The app works
-- without it (a failed save is logged and the claim or page still goes through).
-- Idempotent: safe to run twice.
--
-- DOWN (tested in tests/migrations/acquisition-sources.test.ts):
--   DROP TABLE IF EXISTS acquisition_sources;
-- =============================================================================

CREATE TABLE IF NOT EXISTS acquisition_sources (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_id      uuid        UNIQUE REFERENCES claims(id) ON DELETE CASCADE,
  listing_id    uuid        UNIQUE REFERENCES listings(id) ON DELETE CASCADE,
  utm_source    text        NOT NULL DEFAULT 'none',
  utm_medium    text,
  utm_campaign  text,
  utm_content   text,
  referrer_host text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT acquisition_sources_one_target CHECK (num_nonnulls(claim_id, listing_id) = 1),
  -- lib/analytics/first-touch.ts already keeps tags to 64 and hosts to 100.
  CONSTRAINT acquisition_sources_short CHECK (
    char_length(utm_source) BETWEEN 1 AND 64
    AND char_length(utm_medium) <= 64
    AND char_length(utm_campaign) <= 64
    AND char_length(utm_content) <= 64
    AND char_length(referrer_host) <= 100
  )
);

ALTER TABLE acquisition_sources ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON acquisition_sources FROM anon, authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT ALL ON acquisition_sources TO service_role;
  END IF;
END
$$;

COMMENT ON TABLE acquisition_sources IS
  'Ticket 485: the first outside visit behind each claim or new page. Service role only; reported as weekly counts.';
