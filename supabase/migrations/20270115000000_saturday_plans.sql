-- =============================================================================
-- Ticket 414 (My Account round 3, G0): Plan Your Saturday.
-- saturday_plans, plus the Friday reminder's switch and send kind.
-- =============================================================================
-- saturday_plans: one row per member per Saturday, and only when they acted on
-- the card. No row means the card shows its three places.
--
--   user_id     the member
--   saturday    the Saturday the plan is for (a date that is a Saturday)
--   status      'planned': they picked a place (Add to Saturday)
--               'skipped': Not This Week; the card stays hidden until the
--               next Saturday's week
--   listing_id  the place, when planned; null when skipped
--
-- Private to the member: never shown to businesses, never on a public page,
-- never in analytics. RLS: a member reads, adds, changes and removes only
-- their own rows (Change and Undo remove the row). ON DELETE CASCADE on the
-- profile and the listing, so deleting either removes the rows with no
-- trigger involved.
--
-- notification_prefs.saturday_plan: the Friday reminder's switch, off until
-- the member turns it on (habit emails are opt-in, founder 2026-12-15).
-- notification_sends gains the 'saturday_plan' kind. It is one of the capped
-- alerts (2 a week, habit plan D5). Both are skipped where the 361 tables
-- aren't there yet; the reminder can't send there anyway.
--
-- GATE-DATA: staging with ticket 414; production on the founder's OK. The app
-- works without it (a failed read shows no card). GATE-COMMS: the reminder's
-- copy waits for the founder before FEATURE_HABITS goes on.
-- Idempotent: safe to run twice.
--
-- DOWN (tested in tests/migrations/saturday-plans.test.ts):
--   DROP TABLE IF EXISTS saturday_plans;
--   DELETE FROM notification_sends WHERE kind = 'saturday_plan';
--   ALTER TABLE IF EXISTS notification_sends DROP CONSTRAINT IF EXISTS notification_sends_kind;
--   ALTER TABLE IF EXISTS notification_sends ADD CONSTRAINT notification_sends_kind CHECK (kind IN ('weekly_edit', 'owner_weekly', 'new_match', 'new_post', 'back_in_stock', 'business_replied', 'reorder'));
--   ALTER TABLE IF EXISTS notification_prefs DROP COLUMN IF EXISTS saturday_plan;
-- =============================================================================

CREATE TABLE IF NOT EXISTS saturday_plans (
  user_id    uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  saturday   date        NOT NULL,
  status     text        NOT NULL,
  listing_id uuid        REFERENCES listings(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, saturday),
  CONSTRAINT saturday_plans_is_saturday CHECK (extract(isodow FROM saturday) = 6),
  CONSTRAINT saturday_plans_status CHECK (status IN ('planned', 'skipped')),
  -- A plan names its place; Not This Week names none.
  CONSTRAINT saturday_plans_place CHECK ((status = 'planned') = (listing_id IS NOT NULL))
);

-- The Friday reminder finds the plans for one Saturday.
CREATE INDEX IF NOT EXISTS saturday_plans_saturday ON saturday_plans (saturday) WHERE status = 'planned';

ALTER TABLE saturday_plans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "saturday_plans_own_read" ON saturday_plans;
CREATE POLICY "saturday_plans_own_read"
  ON saturday_plans FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "saturday_plans_own_insert" ON saturday_plans;
CREATE POLICY "saturday_plans_own_insert"
  ON saturday_plans FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "saturday_plans_own_update" ON saturday_plans;
CREATE POLICY "saturday_plans_own_update"
  ON saturday_plans FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "saturday_plans_own_delete" ON saturday_plans;
CREATE POLICY "saturday_plans_own_delete"
  ON saturday_plans FOR DELETE
  TO authenticated
  USING (user_id = auth.uid());

REVOKE ALL ON saturday_plans FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON saturday_plans TO authenticated;
-- A plan changes its place or status; never its member or its Saturday.
GRANT UPDATE (status, listing_id, updated_at) ON saturday_plans TO authenticated;

DO $$
BEGIN
  IF to_regclass('public.notification_prefs') IS NOT NULL THEN
    ALTER TABLE public.notification_prefs ADD COLUMN IF NOT EXISTS saturday_plan boolean NOT NULL DEFAULT false;
    COMMENT ON COLUMN public.notification_prefs.saturday_plan IS
      'Ticket 414: one email Friday at 6 PM local when the member planned Saturday. Off until turned on.';
  END IF;
  IF to_regclass('public.notification_sends') IS NOT NULL THEN
    ALTER TABLE public.notification_sends DROP CONSTRAINT IF EXISTS notification_sends_kind;
    ALTER TABLE public.notification_sends ADD CONSTRAINT notification_sends_kind CHECK (
      kind IN ('weekly_edit', 'owner_weekly', 'new_match', 'new_post', 'back_in_stock', 'business_replied', 'reorder', 'saturday_plan')
    );
  END IF;
END $$;
