-- =============================================================================
-- Ticket 382 (My Account H5): account_visits, for Since You Last Came.
-- =============================================================================
-- One row per member: when they last opened My Account, and where the current
-- "since" window starts. The page shows what changed at places they saved
-- between window_from and now.
--
--   seen_at      the last time My Account rendered for them
--   window_from  the start of the current window. Visits within 30 minutes
--                of seen_at keep the same window, so a refresh doesn't empty
--                the block. The app never looks back more than 30 days.
--
-- Private to the member: never shown to businesses, never used in analytics.
-- RLS: a member reads their own row; only the server (service role) writes.
-- ON DELETE CASCADE on the profile, so deleting the account removes it with
-- no trigger involved (the 245 gotcha).
--
-- GATE-DATA: staging with ticket 382; production after the founder's merge OK.
-- The app works without the table (no row reads as a first visit), so the
-- order of merge and migration does not matter.
-- Idempotent: safe to run twice.
--
-- DOWN (tested in tests/migrations/account-visits.test.ts):
--   DROP TABLE IF EXISTS account_visits;
-- =============================================================================

CREATE TABLE IF NOT EXISTS account_visits (
  user_id     uuid        PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  seen_at     timestamptz NOT NULL DEFAULT now(),
  window_from timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT account_visits_window CHECK (window_from <= seen_at)
);

ALTER TABLE account_visits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "account_visits_own_read" ON account_visits;
CREATE POLICY "account_visits_own_read"
  ON account_visits FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

REVOKE ALL ON account_visits FROM anon, authenticated;
GRANT SELECT ON account_visits TO authenticated;
