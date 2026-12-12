-- =============================================================================
-- Ticket 219: Saved Lists, a signed-in shopper's lists to shop again.
-- =============================================================================
-- A shopper saves the list they just checked with Shop My List (218) and
-- shops it again next week from /account/lists (S7 A, a list of lists). Only
-- a signed-in shopper saves a list (Q5 A).
--
--   * items: the lines as typed, each with the item the shopper picked, if
--     any: [{ "text", "chosen_kind": "seller" | "directory" | null,
--     "chosen_id", "chosen_variant_id" }]. Ids only, never a price or a store.
--     1 to 30 lines, as the working list (215).
--   * repeat_label / repeat_day: "Weekly · Sun" is a label in v1. Nothing
--     sends a reminder (GATE-COMMS). Both set or both null.
--   * last_snapshot: the item keys ("seller:<id>", "directory:<id>") the
--     lines matched and the store ids that stocked them when the list was
--     last shopped. The "Since" line compares it with today's catalog, with no
--     Cue call.
--   * ON DELETE CASCADE on the profile, so deleting the account removes the
--     lists with no trigger involved (the 245 gotcha). updated_at is set by
--     the app for the same reason: there is no trigger on this table.
--
-- RLS: a shopper reads, adds, changes and deletes their own lists. Signed out
-- reads and writes nothing.
--
-- GATE-DATA: staging with ticket 219; production at the Shop go-live.
-- Idempotent: safe to run twice.
--
-- DOWN (tested in tests/migrations/shopping-lists.test.ts):
--   DROP TABLE IF EXISTS shopping_lists;
-- =============================================================================

CREATE TABLE IF NOT EXISTS shopping_lists (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id      uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name            text        NOT NULL,
  items           jsonb       NOT NULL,
  repeat_label    text,
  repeat_day      smallint,
  last_shopped_at timestamptz,
  last_snapshot   jsonb,
  source          text        NOT NULL DEFAULT 'shop_my_list',
  status          text        NOT NULL DEFAULT 'active',
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT shopping_lists_name CHECK (char_length(btrim(name)) BETWEEN 1 AND 60),
  CONSTRAINT shopping_lists_items CHECK (
    jsonb_typeof(items) = 'array' AND jsonb_array_length(items) BETWEEN 1 AND 30
  ),
  -- Each part is NULL-safe: a CHECK that comes out NULL would pass.
  CONSTRAINT shopping_lists_repeat CHECK (
    (repeat_label IS NULL) = (repeat_day IS NULL)
    AND (repeat_label IS NULL OR repeat_label = 'weekly')
    AND (repeat_day IS NULL OR repeat_day BETWEEN 0 AND 6)
  ),
  CONSTRAINT shopping_lists_snapshot CHECK (last_snapshot IS NULL OR jsonb_typeof(last_snapshot) = 'object'),
  CONSTRAINT shopping_lists_source CHECK (source IN ('shop_my_list')),
  CONSTRAINT shopping_lists_status CHECK (status IN ('active'))
);

-- The account page lists a shopper's lists, newest first; the CASCADE from
-- profiles looks rows up by profile.
CREATE INDEX IF NOT EXISTS shopping_lists_profile_idx ON shopping_lists (profile_id, created_at DESC);

ALTER TABLE shopping_lists ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "shopping_lists_own_read" ON shopping_lists;
CREATE POLICY "shopping_lists_own_read"
  ON shopping_lists FOR SELECT
  TO authenticated
  USING (profile_id = auth.uid());

DROP POLICY IF EXISTS "shopping_lists_own_insert" ON shopping_lists;
CREATE POLICY "shopping_lists_own_insert"
  ON shopping_lists FOR INSERT
  TO authenticated
  WITH CHECK (profile_id = auth.uid());

DROP POLICY IF EXISTS "shopping_lists_own_update" ON shopping_lists;
CREATE POLICY "shopping_lists_own_update"
  ON shopping_lists FOR UPDATE
  TO authenticated
  USING (profile_id = auth.uid())
  WITH CHECK (profile_id = auth.uid());

DROP POLICY IF EXISTS "shopping_lists_own_delete" ON shopping_lists;
CREATE POLICY "shopping_lists_own_delete"
  ON shopping_lists FOR DELETE
  TO authenticated
  USING (profile_id = auth.uid());

REVOKE ALL ON shopping_lists FROM anon;
REVOKE TRUNCATE ON shopping_lists FROM authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON shopping_lists TO authenticated;
