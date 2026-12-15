-- =============================================================================
-- Ticket 361: notification preferences and the habit email send log.
-- =============================================================================
-- The foundation for the habit emails (habit plan, Shop launch plan
-- 2026-12-15, B1). Nothing sends from this migration; the emails ride on
-- FEATURE_HABITS and the founder's GATE-COMMS copy OK.
--
--   * notification_prefs: one row per member. Every switch is opt-in and off
--     by default (founder, 2026-12-15): no row means every switch off.
--       weekly_edit       the Weekly Edit, Thursday around 8am local
--       owner_weekly      the owner weekly note
--       list_alerts       a new match on a saved list, a new post from a
--                         saved business
--       back_in_stock     an item on a saved list is back
--       business_replied  A Business Replied (in-app messages)
--       reorder           the reminder on a saved list's repeat day
--     timezone is an IANA name ("America/Chicago") taken from the browser on
--     save. Null falls back to the home city, then Eastern.
--     profiles.receipt_counted_emails stays where it is (ticket 165).
--   * notification_sends: one row per habit email sent, claimed BEFORE the
--     send. UNIQUE (user_id, kind, ref) is what stops a double send: the
--     Weekly Edit's ref is the ISO week ("2027-W03"), an alert's is the thing
--     it is about. The 2-a-week alert cap counts these rows.
--
-- RLS: a member reads, adds and changes their own prefs row. The send log is
-- server-only (service role); members and signed-out read and write nothing.
-- ON DELETE CASCADE on the profile for both, so deleting the account removes
-- them with no trigger involved (the 245 gotcha). updated_at is set by the app.
--
-- GATE-DATA: staging with ticket 361; production at the Shop go-live.
-- Idempotent: safe to run twice.
--
-- DOWN (tested in tests/migrations/notification-prefs.test.ts):
--   DROP TABLE IF EXISTS notification_sends;
--   DROP TABLE IF EXISTS notification_prefs;
-- =============================================================================

CREATE TABLE IF NOT EXISTS notification_prefs (
  user_id          uuid        PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  weekly_edit      boolean     NOT NULL DEFAULT false,
  owner_weekly     boolean     NOT NULL DEFAULT false,
  list_alerts      boolean     NOT NULL DEFAULT false,
  back_in_stock    boolean     NOT NULL DEFAULT false,
  business_replied boolean     NOT NULL DEFAULT false,
  reorder          boolean     NOT NULL DEFAULT false,
  timezone         text,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  -- An IANA-shaped name, never free text. The app checks it is a real zone.
  CONSTRAINT notification_prefs_timezone CHECK (
    timezone IS NULL OR (char_length(timezone) BETWEEN 1 AND 64 AND timezone ~ '^[A-Za-z]+(/[A-Za-z0-9_+-]+){0,2}$')
  )
);

ALTER TABLE notification_prefs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "notification_prefs_own_read" ON notification_prefs;
CREATE POLICY "notification_prefs_own_read"
  ON notification_prefs FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "notification_prefs_own_insert" ON notification_prefs;
CREATE POLICY "notification_prefs_own_insert"
  ON notification_prefs FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "notification_prefs_own_update" ON notification_prefs;
CREATE POLICY "notification_prefs_own_update"
  ON notification_prefs FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

REVOKE ALL ON notification_prefs FROM anon;
REVOKE TRUNCATE, DELETE ON notification_prefs FROM authenticated;
GRANT SELECT, INSERT, UPDATE ON notification_prefs TO authenticated;

CREATE TABLE IF NOT EXISTS notification_sends (
  id      bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  kind    text        NOT NULL,
  ref     text        NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT notification_sends_kind CHECK (
    kind IN ('weekly_edit', 'owner_weekly', 'new_match', 'new_post', 'back_in_stock', 'business_replied', 'reorder')
  ),
  CONSTRAINT notification_sends_ref CHECK (char_length(ref) BETWEEN 1 AND 200),
  CONSTRAINT notification_sends_once UNIQUE (user_id, kind, ref)
);

-- The cap reads a member's sends in the last 7 days.
CREATE INDEX IF NOT EXISTS notification_sends_user_idx ON notification_sends (user_id, sent_at DESC);

ALTER TABLE notification_sends ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON notification_sends FROM anon, authenticated;
