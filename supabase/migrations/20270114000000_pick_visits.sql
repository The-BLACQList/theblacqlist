-- =============================================================================
-- Ticket 413 (My Account round 3, G1): pick_visits and profiles.hide_progress,
-- for Your {Month} and its Been There stamps.
-- =============================================================================
-- pick_visits: a member's weekly picks and whether they went. Picks are worked
-- out fresh on each visit (385), so the week's pick (Your Pick This Week) is
-- kept here when My Account shows it, and Your {Month} lists those rows.
--
--   user_id     the member
--   listing_id  the place picked for them
--   pick_week   the pick week, "2026-W51" (pickWeekOf, Thursday to Wednesday)
--   picked_at   when the pick was first shown
--   tapped_at   when they tapped Been There; null until then. Tapping the
--               stamp again sets it back to null.
--
-- One row per place per pick week (the primary key).
--
-- Private to the member: never shown to businesses, never on a public page,
-- never used in analytics. RLS: a member reads and adds only their own rows,
-- and changes only tapped_at on them. Nobody deletes a row but the CASCADE:
-- ON DELETE CASCADE on the profile and the listing, so deleting either removes
-- the rows with no trigger involved.
--
-- profiles.hide_progress: the "Progress and Stamps" switch in Settings,
-- Privacy. false (the default) shows them; true hides the record and the
-- stamps everywhere. "profiles: authenticated update own" (20260510000001)
-- already lets a member save it.
--
-- GATE-DATA: staging with ticket 413; production on the founder's OK. The app
-- works without either (a failed read shows no record and no stamps).
-- Idempotent: safe to run twice.
--
-- DOWN (tested in tests/migrations/pick-visits.test.ts):
--   DROP TABLE IF EXISTS pick_visits;
--   ALTER TABLE public.profiles DROP COLUMN IF EXISTS hide_progress;
-- =============================================================================

CREATE TABLE IF NOT EXISTS pick_visits (
  user_id    uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  listing_id uuid        NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  pick_week  text        NOT NULL,
  picked_at  timestamptz NOT NULL DEFAULT now(),
  tapped_at  timestamptz,
  PRIMARY KEY (user_id, listing_id, pick_week),
  CONSTRAINT pick_visits_week_shape CHECK (pick_week ~ '^\d{4}-W\d{2}$')
);

-- Your {Month} reads a member's rows from the last few weeks.
CREATE INDEX IF NOT EXISTS pick_visits_user_picked ON pick_visits (user_id, picked_at DESC);

ALTER TABLE pick_visits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "pick_visits_own_read" ON pick_visits;
CREATE POLICY "pick_visits_own_read"
  ON pick_visits FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "pick_visits_own_insert" ON pick_visits;
CREATE POLICY "pick_visits_own_insert"
  ON pick_visits FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "pick_visits_own_update" ON pick_visits;
CREATE POLICY "pick_visits_own_update"
  ON pick_visits FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

REVOKE ALL ON pick_visits FROM anon, authenticated;
GRANT SELECT, INSERT ON pick_visits TO authenticated;
-- Been There changes the stamp and nothing else.
GRANT UPDATE (tapped_at) ON pick_visits TO authenticated;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS hide_progress boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.profiles.hide_progress IS
  'Ticket 413: true hides Your {Month} and the Been There stamps everywhere, and stops anything being sent about them.';
