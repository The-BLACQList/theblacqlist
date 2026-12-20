-- =============================================================================
-- Ticket 414 (My Account round 3, G0): Plan Your Saturday, the planner.
-- saturday_plans, plus the Friday reminder's switch and send kind.
-- =============================================================================
-- saturday_plans: one row per member per Saturday, and only when they saved a
-- plan or said Not This Week. No row means the card offers to build a day.
-- Founder 12-20: a real schedule, from one stop to a whole day with travel.
--
--   user_id      the member
--   saturday     the Saturday the plan is for (a date that is a Saturday)
--   status       'planned': they saved a day of stops
--                'skipped': Not This Week; the card stays hidden until the
--                next Saturday's week
--   start_time   when the day starts (the first stop may start later)
--   travel_mode  'drive' or 'walk': how travel times between stops are estimated
--   stops        the day in order, up to 8, each
--                  {listing_id uuid, starts 'HH:MM', minutes 15-240, kind 'place'|'event'}
--                a planned day has at least one; a skip has none
--
-- The stops name listings without a foreign key (jsonb); the app drops a stop
-- whose listing is gone or unpublished when it reads the plan.
--
-- Private to the member: never shown to businesses, never on a public page,
-- never in analytics. RLS: a member reads, adds, changes and removes only
-- their own rows. ON DELETE CASCADE on the profile, so deleting it removes
-- the rows with no trigger involved.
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
--   DROP FUNCTION IF EXISTS saturday_stops_ok(jsonb);
--   DELETE FROM notification_sends WHERE kind = 'saturday_plan';
--   ALTER TABLE IF EXISTS notification_sends DROP CONSTRAINT IF EXISTS notification_sends_kind;
--   ALTER TABLE IF EXISTS notification_sends ADD CONSTRAINT notification_sends_kind CHECK (kind IN ('weekly_edit', 'owner_weekly', 'new_match', 'new_post', 'back_in_stock', 'business_replied', 'reorder'));
--   ALTER TABLE IF EXISTS notification_prefs DROP COLUMN IF EXISTS saturday_plan;
-- =============================================================================

-- The shape of the stops: an array of up to 8 well-formed stops. CASE, not
-- AND, so a non-array never reaches jsonb_array_length.
CREATE OR REPLACE FUNCTION saturday_stops_ok(stops jsonb)
RETURNS boolean
LANGUAGE sql IMMUTABLE
SET search_path = pg_catalog
AS $$
  SELECT CASE
    WHEN stops IS NULL OR jsonb_typeof(stops) <> 'array' THEN false
    WHEN jsonb_array_length(stops) > 8 THEN false
    ELSE NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(stops) AS s(v)
      WHERE CASE
        WHEN jsonb_typeof(v) IS DISTINCT FROM 'object' THEN true
        WHEN jsonb_typeof(v -> 'listing_id') IS DISTINCT FROM 'string'
          OR jsonb_typeof(v -> 'starts') IS DISTINCT FROM 'string'
          OR jsonb_typeof(v -> 'minutes') IS DISTINCT FROM 'number'
          OR jsonb_typeof(v -> 'kind') IS DISTINCT FROM 'string' THEN true
        WHEN (v ->> 'listing_id') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN true
        WHEN (v ->> 'starts') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' THEN true
        WHEN (v ->> 'minutes')::numeric NOT BETWEEN 15 AND 240 THEN true
        WHEN (v ->> 'kind') NOT IN ('place', 'event') THEN true
        ELSE false
      END
    )
  END;
$$;
-- The CHECK runs as the member who writes the row.
GRANT EXECUTE ON FUNCTION saturday_stops_ok(jsonb) TO authenticated;

CREATE TABLE IF NOT EXISTS saturday_plans (
  user_id     uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  saturday    date        NOT NULL,
  status      text        NOT NULL,
  start_time  time,
  travel_mode text        NOT NULL DEFAULT 'drive',
  stops       jsonb       NOT NULL DEFAULT '[]'::jsonb,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, saturday),
  CONSTRAINT saturday_plans_is_saturday CHECK (extract(isodow FROM saturday) = 6),
  CONSTRAINT saturday_plans_status CHECK (status IN ('planned', 'skipped')),
  CONSTRAINT saturday_plans_travel_mode CHECK (travel_mode IN ('drive', 'walk')),
  CONSTRAINT saturday_plans_stops_shape CHECK (saturday_stops_ok(stops)),
  -- A plan has at least one stop; Not This Week has none.
  CONSTRAINT saturday_plans_stops_count CHECK (
    (status = 'planned') = (jsonb_typeof(stops) = 'array' AND jsonb_array_length(stops) >= 1)
  )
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
-- A plan changes its day; never its member or its Saturday.
GRANT UPDATE (status, start_time, travel_mode, stops, updated_at) ON saturday_plans TO authenticated;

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
