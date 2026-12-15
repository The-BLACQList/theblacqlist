-- =============================================================================
-- Ticket 364: New Since You Last Looked, Remind Me, and back-in-stock events.
-- =============================================================================
-- Habit plan B4 (founder 2026-12-15). Behind FEATURE_HABITS in the app.
--
-- shopping_lists gets:
--   * seen_snapshot / seen_at: the list's matches when the shopper last
--     opened Your Saved Lists. "New Since You Last Looked" compares today's
--     catalog with it. Same shape as last_snapshot (ticket 219).
--   * alert_snapshot: the matches the last "New on Your Lists" email told
--     them about, so one new item is never emailed twice. Kept apart from
--     seen_snapshot so an email doesn't empty the strip it links to.
--   * remind: the Remind Me switch. A reorder email on the list's repeat day.
--     Only with a repeat day: clearing the day clears the switch (the app
--     does both; the CHECK holds it).
--
-- stock_events: one row when a seller variant can be bought again (it was
-- off, unpriced or at 0, and now it isn't). Written by a trigger on
-- product_variants, so every path that restocks (the editor, a cancelled
-- order, an import) is caught. One open row per variant at a time. The
-- notify cron reads open rows, emails shoppers who picked that item on a
-- saved list, and stamps processed_at. Service role only: it says nothing a
-- member needs, and the trigger function is SECURITY DEFINER so a seller's
-- own stock edit never trips on RLS.
--
-- GATE-DATA: staging with ticket 364; production at the Shop go-live.
-- Idempotent: safe to run twice.
--
-- DOWN (tested in tests/migrations/list-alerts.test.ts):
--   DROP TRIGGER IF EXISTS product_variants_back_in_stock ON product_variants;
--   DROP FUNCTION IF EXISTS record_back_in_stock();
--   DROP TABLE IF EXISTS stock_events;
--   ALTER TABLE shopping_lists DROP CONSTRAINT IF EXISTS shopping_lists_remind,
--     DROP CONSTRAINT IF EXISTS shopping_lists_seen_snapshot,
--     DROP CONSTRAINT IF EXISTS shopping_lists_alert_snapshot,
--     DROP COLUMN IF EXISTS remind, DROP COLUMN IF EXISTS seen_snapshot,
--     DROP COLUMN IF EXISTS seen_at, DROP COLUMN IF EXISTS alert_snapshot;
-- =============================================================================

-- ─── 1. shopping_lists ───────────────────────────────────────────────────────

ALTER TABLE shopping_lists
  ADD COLUMN IF NOT EXISTS remind         boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS seen_snapshot  jsonb,
  ADD COLUMN IF NOT EXISTS seen_at        timestamptz,
  ADD COLUMN IF NOT EXISTS alert_snapshot jsonb;

ALTER TABLE shopping_lists DROP CONSTRAINT IF EXISTS shopping_lists_remind;
ALTER TABLE shopping_lists
  ADD CONSTRAINT shopping_lists_remind CHECK (NOT remind OR repeat_day IS NOT NULL);

ALTER TABLE shopping_lists DROP CONSTRAINT IF EXISTS shopping_lists_seen_snapshot;
ALTER TABLE shopping_lists
  ADD CONSTRAINT shopping_lists_seen_snapshot CHECK (seen_snapshot IS NULL OR jsonb_typeof(seen_snapshot) = 'object');

ALTER TABLE shopping_lists DROP CONSTRAINT IF EXISTS shopping_lists_alert_snapshot;
ALTER TABLE shopping_lists
  ADD CONSTRAINT shopping_lists_alert_snapshot CHECK (alert_snapshot IS NULL OR jsonb_typeof(alert_snapshot) = 'object');

-- The reorder sender looks for lists with the switch on.
CREATE INDEX IF NOT EXISTS shopping_lists_remind_idx ON shopping_lists (repeat_day) WHERE remind;

-- The back-in-stock sender finds lists that picked a product.
CREATE INDEX IF NOT EXISTS shopping_lists_items_idx ON shopping_lists USING gin (items jsonb_path_ops);

-- ─── 2. stock_events ─────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS stock_events (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  variant_id   uuid        NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
  product_id   uuid        NOT NULL REFERENCES marketplace_products(id) ON DELETE CASCADE,
  created_at   timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);

-- One open event per variant: a seller nudging stock up and down twice in an
-- hour makes one email, not two.
CREATE UNIQUE INDEX IF NOT EXISTS stock_events_open_idx ON stock_events (variant_id) WHERE processed_at IS NULL;
CREATE INDEX IF NOT EXISTS stock_events_created_idx ON stock_events (created_at);

ALTER TABLE stock_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON stock_events FROM anon, authenticated;

-- ─── 3. The trigger ──────────────────────────────────────────────────────────

-- "Can be bought" here leaves out checkout holds (marketplace_variant_in_stock
-- counts them): a hold that lapses isn't a restock, and a trigger reading
-- stock_reservations on every variant write would cost more than it tells.
CREATE OR REPLACE FUNCTION record_back_in_stock()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  was_on boolean := OLD.is_active AND OLD.price_cents IS NOT NULL
                    AND (OLD.stock_mode = 'unlimited' OR OLD.quantity > 0);
  is_on  boolean := NEW.is_active AND NEW.price_cents IS NOT NULL
                    AND (NEW.stock_mode = 'unlimited' OR NEW.quantity > 0);
BEGIN
  IF is_on AND NOT was_on THEN
    INSERT INTO stock_events (variant_id, product_id)
    VALUES (NEW.id, NEW.product_id)
    ON CONFLICT (variant_id) WHERE processed_at IS NULL DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION record_back_in_stock() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS product_variants_back_in_stock ON product_variants;
CREATE TRIGGER product_variants_back_in_stock
  AFTER UPDATE OF quantity, is_active, price_cents, stock_mode ON product_variants
  FOR EACH ROW EXECUTE FUNCTION record_back_in_stock();
