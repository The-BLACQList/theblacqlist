-- =============================================================================
-- Ticket 414 (My Account round 3, G0): Plan Your Day, the planner.
-- day_plans, plus the evening-before reminder's switch and send kind.
-- =============================================================================
-- day_plans: one row per member per date they saved a plan for. No row means
-- the card offers to plan a day. Founder 12-20: a real schedule, from one stop
-- to a whole day with travel, on any date in the next 30 days, inside a
-- From-Until window and around Busy times.
--
--   user_id      the member
--   plan_date    the date the plan is for (the app keeps it to Today..+30 in
--                the member's time zone; no weekday rule)
--   start_time   From: the window opens (the first stop may start later)
--   end_time     Until: the window closes, up to 24:00 (Midnight)
--   busy         up to 4 Busy times inside the window, each
--                  {starts 'HH:MM', ends 'HH:MM'}, starts before ends.
--                Founder pick 3: Busy is only ever "Busy". There is no label
--                field, and any other key is refused.
--   travel_mode  'drive' or 'walk': how travel times between stops are estimated
--   stops        the day in order, 1 to 8, each
--                  {listing_id uuid, starts 'HH:MM', minutes 15-240, kind 'place'|'event'}
--
-- The stops name listings without a foreign key (jsonb); the app drops a stop
-- whose listing is gone or unpublished when it reads the plan.
--
-- Private to the member: never shown to businesses, never on a public page,
-- never in analytics. RLS: a member reads, adds, changes and removes only
-- their own rows. ON DELETE CASCADE on the profile, so deleting it removes
-- the rows with no trigger involved.
--
-- notification_prefs.day_plan: the reminder's switch ("Remind Me the Evening
-- Before My Next Plan"), off until the member turns it on (habit emails are
-- opt-in, founder 2026-12-15). notification_sends gains the 'day_plan' kind.
-- It is one of the capped alerts (2 a week, habit plan D5). Both are skipped
-- where the 361 tables aren't there yet; the reminder can't send there anyway.
--
-- Rewritten in place 12-20 from saturday_plans (never on prod; staging had 0
-- rows and was taken DOWN and re-applied).
--
-- GATE-DATA: staging with ticket 414; production on the founder's OK. The app
-- works without it (a failed read shows no card). GATE-COMMS: the reminder's
-- copy waits for the founder before FEATURE_HABITS goes on.
-- Idempotent: safe to run twice.
--
-- DOWN (tested in tests/migrations/day-plans.test.ts):
--   DROP TABLE IF EXISTS day_plans;
--   DROP FUNCTION IF EXISTS day_stops_ok(jsonb);
--   DROP FUNCTION IF EXISTS day_busy_ok(jsonb);
--   DELETE FROM notification_sends WHERE kind = 'day_plan';
--   ALTER TABLE IF EXISTS notification_sends DROP CONSTRAINT IF EXISTS notification_sends_kind;
--   ALTER TABLE IF EXISTS notification_sends ADD CONSTRAINT notification_sends_kind CHECK (kind IN ('weekly_edit', 'owner_weekly', 'new_match', 'new_post', 'back_in_stock', 'business_replied', 'reorder'));
--   ALTER TABLE IF EXISTS notification_prefs DROP COLUMN IF EXISTS day_plan;
-- =============================================================================

-- The shape of the stops: an array of 1 to 8 well-formed stops. CASE, not
-- AND, so a non-array never reaches jsonb_array_length.
CREATE OR REPLACE FUNCTION day_stops_ok(stops jsonb)
RETURNS boolean
LANGUAGE sql IMMUTABLE
SET search_path = pg_catalog
AS $$
  SELECT CASE
    WHEN stops IS NULL OR jsonb_typeof(stops) <> 'array' THEN false
    WHEN jsonb_array_length(stops) NOT BETWEEN 1 AND 8 THEN false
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

-- The shape of Busy: up to 4 {starts, ends} with nothing else in them (no
-- label, founder pick 3). ends may be 24:00. Zero-padded HH:MM strings sort
-- in clock order, so starts < ends is a plain string compare.
CREATE OR REPLACE FUNCTION day_busy_ok(busy jsonb)
RETURNS boolean
LANGUAGE sql IMMUTABLE
SET search_path = pg_catalog
AS $$
  SELECT CASE
    WHEN busy IS NULL OR jsonb_typeof(busy) <> 'array' THEN false
    WHEN jsonb_array_length(busy) > 4 THEN false
    ELSE NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(busy) AS b(v)
      WHERE CASE
        WHEN jsonb_typeof(v) IS DISTINCT FROM 'object' THEN true
        WHEN jsonb_typeof(v -> 'starts') IS DISTINCT FROM 'string'
          OR jsonb_typeof(v -> 'ends') IS DISTINCT FROM 'string' THEN true
        WHEN (v - 'starts' - 'ends') <> '{}'::jsonb THEN true
        WHEN (v ->> 'starts') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' THEN true
        WHEN (v ->> 'ends') !~ '^(([01][0-9]|2[0-3]):[0-5][0-9]|24:00)$' THEN true
        WHEN (v ->> 'starts') COLLATE "C" >= (v ->> 'ends') COLLATE "C" THEN true
        ELSE false
      END
    )
  END;
$$;
-- The CHECKs run as the member who writes the row.
GRANT EXECUTE ON FUNCTION day_stops_ok(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION day_busy_ok(jsonb) TO authenticated;

CREATE TABLE IF NOT EXISTS day_plans (
  user_id     uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  plan_date   date        NOT NULL,
  start_time  time        NOT NULL,
  end_time    time        NOT NULL,
  busy        jsonb       NOT NULL DEFAULT '[]'::jsonb,
  travel_mode text        NOT NULL DEFAULT 'drive',
  stops       jsonb       NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, plan_date),
  -- Until is after From; time takes '24:00' for Midnight.
  CONSTRAINT day_plans_window CHECK (end_time > start_time),
  CONSTRAINT day_plans_travel_mode CHECK (travel_mode IN ('drive', 'walk')),
  CONSTRAINT day_plans_stops_shape CHECK (day_stops_ok(stops)),
  CONSTRAINT day_plans_busy_shape CHECK (day_busy_ok(busy))
);

-- The reminder finds the plans for one date.
CREATE INDEX IF NOT EXISTS day_plans_plan_date ON day_plans (plan_date);

ALTER TABLE day_plans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "day_plans_own_read" ON day_plans;
CREATE POLICY "day_plans_own_read"
  ON day_plans FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "day_plans_own_insert" ON day_plans;
CREATE POLICY "day_plans_own_insert"
  ON day_plans FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "day_plans_own_update" ON day_plans;
CREATE POLICY "day_plans_own_update"
  ON day_plans FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "day_plans_own_delete" ON day_plans;
CREATE POLICY "day_plans_own_delete"
  ON day_plans FOR DELETE
  TO authenticated
  USING (user_id = auth.uid());

REVOKE ALL ON day_plans FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON day_plans TO authenticated;
-- A plan changes its day; never its member or its date.
GRANT UPDATE (start_time, end_time, busy, travel_mode, stops, updated_at) ON day_plans TO authenticated;

DO $$
BEGIN
  IF to_regclass('public.notification_prefs') IS NOT NULL THEN
    ALTER TABLE public.notification_prefs ADD COLUMN IF NOT EXISTS day_plan boolean NOT NULL DEFAULT false;
    COMMENT ON COLUMN public.notification_prefs.day_plan IS
      'Ticket 414: one email from 6 PM local the evening before the first planned day of a week. Off until turned on.';
  END IF;
  IF to_regclass('public.notification_sends') IS NOT NULL THEN
    ALTER TABLE public.notification_sends DROP CONSTRAINT IF EXISTS notification_sends_kind;
    ALTER TABLE public.notification_sends ADD CONSTRAINT notification_sends_kind CHECK (
      kind IN ('weekly_edit', 'owner_weekly', 'new_match', 'new_post', 'back_in_stock', 'business_replied', 'reorder', 'day_plan')
    );
  END IF;
END $$;
