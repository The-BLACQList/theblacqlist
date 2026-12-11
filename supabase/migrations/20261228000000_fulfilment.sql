-- =============================================================================
-- Ticket 227: shipping, the Mail Order Rule clock, and seller transfers
-- =============================================================================
-- No new table (ticket gate). 226's seller_orders gains the columns the
-- ship-by clock and the transfer job need; seller_status gains a late count
-- and an admin freeze on a seller's transfers.
--
--   * seller_orders:
--       revised_ship_by       the seller's one new date, set on or before
--                             ship_by, at most ship_by + 7 (the auto-cancel
--                             day, shipping-and-delivery-policy.md §5).
--       reminder_sent_at      the seller's "ship tomorrow" note went out.
--       delay_notice_sent_at  the shopper's delay notice went out (with
--                             "Cancel for a Full Refund").
--       delivered_at          marked delivered (shopper, or ship + 14 days).
--       canceled_at, cancel_reason ('auto_late' | 'buyer_delay' | 'admin'),
--       refund_id, refunded_cents   the part's cancel and its Stripe refund.
--       transfer_attempts, transfer_retry_at, transfer_error, transferred_at
--                             the transfer job's retry state and result.
--     transfer_status gains 'canceled' (the part was refunded before any
--     transfer, so nothing will ever pay out). carrier is one of five.
--   * seller_status: late_count (parts auto-canceled for not shipping),
--     transfers_frozen_at + transfers_frozen_reason (admin freeze; the job
--     skips the seller while it is set).
--
-- Functions (SECURITY DEFINER, search_path fixed, service_role only). The
-- app checks who is asking (seller owns the page, buyer owns the order,
-- admin session) before calling them.
--   * ship_seller_order(part, carrier, tracking, new_hold_days): to_ship →
--     shipped. A 'held' transfer becomes 'eligible' from now, or from now +
--     new_hold_days for a 'new' seller. 'frozen' stays frozen. False when the
--     part is not waiting to ship (a double click does nothing twice).
--   * set_revised_ship_by(part, date, today): the one revision. False unless
--     the part is to_ship, unrevised, today <= ship_by, and ship_by < date
--     <= ship_by + 7.
--   * cancel_seller_order(part, reason, refund_id, refunded_cents): to_ship →
--     canceled once the refund is made at Stripe. Puts tracked stock back,
--     ends the transfer ('canceled'), counts a late cancel on the seller, and
--     moves the order to partially_refunded or refunded.
--   * set_order_hold(order, hold, reason): the admin's hold on one order.
--     Hold freezes every part not yet paid out; release puts each part back
--     where its fulfilment says (shipped/delivered → eligible, the rest →
--     held) and clears needs_review.
--
-- Release: GATE-DATA. Staging (fmbohsloskqbmlwbzpjm) only, from the
-- staging/shop branch. Production waits for the founder.
--
-- Idempotent: safe to run twice.
--
-- DOWN (tested in tests/migrations/fulfilment.test.ts). Run the lines below,
-- each starting "--   ":
--   DROP FUNCTION IF EXISTS set_order_hold(uuid, boolean, text);
--   DROP FUNCTION IF EXISTS cancel_seller_order(uuid, text, text, integer);
--   DROP FUNCTION IF EXISTS set_revised_ship_by(uuid, date, date);
--   DROP FUNCTION IF EXISTS ship_seller_order(uuid, text, text, integer);
--   DROP INDEX IF EXISTS seller_orders_to_ship_idx;
--   DROP INDEX IF EXISTS seller_orders_shipped_idx;
--   UPDATE seller_orders SET transfer_status = 'held' WHERE transfer_status = 'canceled';
--   ALTER TABLE seller_orders DROP CONSTRAINT IF EXISTS so_transfer, DROP CONSTRAINT IF EXISTS so_carrier, DROP CONSTRAINT IF EXISTS so_tracking, DROP CONSTRAINT IF EXISTS so_cancel_reason, DROP CONSTRAINT IF EXISTS so_revised, DROP CONSTRAINT IF EXISTS so_refund_attempts;
--   ALTER TABLE seller_orders ADD CONSTRAINT so_transfer CHECK (transfer_status IN ('held', 'eligible', 'paid', 'reversed', 'frozen'));
--   ALTER TABLE seller_orders DROP COLUMN IF EXISTS revised_ship_by, DROP COLUMN IF EXISTS reminder_sent_at, DROP COLUMN IF EXISTS delay_notice_sent_at, DROP COLUMN IF EXISTS delivered_at, DROP COLUMN IF EXISTS canceled_at, DROP COLUMN IF EXISTS cancel_reason, DROP COLUMN IF EXISTS refund_id, DROP COLUMN IF EXISTS refunded_cents, DROP COLUMN IF EXISTS transfer_attempts, DROP COLUMN IF EXISTS transfer_retry_at, DROP COLUMN IF EXISTS transfer_error, DROP COLUMN IF EXISTS transferred_at;
--   ALTER TABLE seller_status DROP CONSTRAINT IF EXISTS ss_late, DROP CONSTRAINT IF EXISTS ss_frozen_reason;
--   ALTER TABLE seller_status DROP COLUMN IF EXISTS late_count, DROP COLUMN IF EXISTS transfers_frozen_at, DROP COLUMN IF EXISTS transfers_frozen_reason;
-- =============================================================================

-- ─── 1. seller_orders ────────────────────────────────────────────────────────

ALTER TABLE seller_orders ADD COLUMN IF NOT EXISTS revised_ship_by      date;
ALTER TABLE seller_orders ADD COLUMN IF NOT EXISTS reminder_sent_at     timestamptz;
ALTER TABLE seller_orders ADD COLUMN IF NOT EXISTS delay_notice_sent_at timestamptz;
ALTER TABLE seller_orders ADD COLUMN IF NOT EXISTS delivered_at         timestamptz;
ALTER TABLE seller_orders ADD COLUMN IF NOT EXISTS canceled_at          timestamptz;
ALTER TABLE seller_orders ADD COLUMN IF NOT EXISTS cancel_reason        text;
ALTER TABLE seller_orders ADD COLUMN IF NOT EXISTS refund_id            text;
ALTER TABLE seller_orders ADD COLUMN IF NOT EXISTS refunded_cents       integer NOT NULL DEFAULT 0;
ALTER TABLE seller_orders ADD COLUMN IF NOT EXISTS transfer_attempts    integer NOT NULL DEFAULT 0;
ALTER TABLE seller_orders ADD COLUMN IF NOT EXISTS transfer_retry_at    timestamptz;
ALTER TABLE seller_orders ADD COLUMN IF NOT EXISTS transfer_error       text;
ALTER TABLE seller_orders ADD COLUMN IF NOT EXISTS transferred_at       timestamptz;

ALTER TABLE seller_orders DROP CONSTRAINT IF EXISTS so_transfer;
ALTER TABLE seller_orders ADD CONSTRAINT so_transfer
  CHECK (transfer_status IN ('held', 'eligible', 'paid', 'reversed', 'frozen', 'canceled'));

ALTER TABLE seller_orders DROP CONSTRAINT IF EXISTS so_carrier;
ALTER TABLE seller_orders ADD CONSTRAINT so_carrier
  CHECK (carrier IS NULL OR carrier IN ('usps', 'ups', 'fedex', 'dhl', 'other'));

ALTER TABLE seller_orders DROP CONSTRAINT IF EXISTS so_tracking;
ALTER TABLE seller_orders ADD CONSTRAINT so_tracking
  CHECK (tracking_number IS NULL OR tracking_number ~ '^[A-Z0-9]{8,40}$');

ALTER TABLE seller_orders DROP CONSTRAINT IF EXISTS so_cancel_reason;
ALTER TABLE seller_orders ADD CONSTRAINT so_cancel_reason
  CHECK (cancel_reason IS NULL OR cancel_reason IN ('auto_late', 'buyer_delay', 'admin'));

ALTER TABLE seller_orders DROP CONSTRAINT IF EXISTS so_revised;
ALTER TABLE seller_orders ADD CONSTRAINT so_revised
  CHECK (revised_ship_by IS NULL OR (ship_by IS NOT NULL AND revised_ship_by > ship_by AND revised_ship_by <= ship_by + 7));

ALTER TABLE seller_orders DROP CONSTRAINT IF EXISTS so_refund_attempts;
ALTER TABLE seller_orders ADD CONSTRAINT so_refund_attempts
  CHECK (refunded_cents >= 0 AND transfer_attempts >= 0);

-- The clock's two sweeps.
CREATE INDEX IF NOT EXISTS seller_orders_to_ship_idx ON seller_orders (ship_by) WHERE fulfillment_status = 'to_ship';
CREATE INDEX IF NOT EXISTS seller_orders_shipped_idx ON seller_orders (shipped_at) WHERE fulfillment_status = 'shipped';

-- ─── 2. seller_status ────────────────────────────────────────────────────────

ALTER TABLE seller_status ADD COLUMN IF NOT EXISTS late_count              integer NOT NULL DEFAULT 0;
ALTER TABLE seller_status ADD COLUMN IF NOT EXISTS transfers_frozen_at     timestamptz;
ALTER TABLE seller_status ADD COLUMN IF NOT EXISTS transfers_frozen_reason text;

ALTER TABLE seller_status DROP CONSTRAINT IF EXISTS ss_late;
ALTER TABLE seller_status ADD CONSTRAINT ss_late CHECK (late_count >= 0);

ALTER TABLE seller_status DROP CONSTRAINT IF EXISTS ss_frozen_reason;
ALTER TABLE seller_status ADD CONSTRAINT ss_frozen_reason
  CHECK (transfers_frozen_reason IS NULL OR transfers_frozen_at IS NOT NULL);

-- ─── 3. Ship ─────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION ship_seller_order(
  p_seller_order_id uuid, p_carrier text, p_tracking text, p_new_hold_days integer
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_part    seller_orders%ROWTYPE;
  v_status  text;
  v_trust   text;
  v_release timestamptz;
BEGIN
  SELECT * INTO v_part FROM seller_orders WHERE id = p_seller_order_id FOR UPDATE;
  IF NOT FOUND OR v_part.fulfillment_status <> 'to_ship' OR v_part.ship_by IS NULL THEN
    RETURN false;
  END IF;
  SELECT status INTO v_status FROM orders WHERE id = v_part.order_id;
  IF v_status NOT IN ('paid', 'partially_refunded') THEN
    RETURN false;
  END IF;

  SELECT trust INTO v_trust FROM seller_status WHERE listing_id = v_part.listing_id;
  v_release := now() + CASE WHEN coalesce(v_trust, 'new') = 'trusted' THEN interval '0'
                            ELSE make_interval(days => greatest(p_new_hold_days, 0)) END;

  UPDATE seller_orders SET
    fulfillment_status = 'shipped',
    carrier            = p_carrier,
    tracking_number    = p_tracking,
    shipped_at         = now(),
    release_after      = v_release,
    transfer_status    = CASE WHEN transfer_status = 'held' THEN 'eligible' ELSE transfer_status END
  WHERE id = p_seller_order_id;

  INSERT INTO order_events (order_id, seller_order_id, kind, detail)
  VALUES (v_part.order_id, p_seller_order_id, 'shipped', jsonb_build_object(
    'carrier', p_carrier, 'tracking_number', p_tracking,
    'release_after', v_release, 'trust', coalesce(v_trust, 'new')));
  RETURN true;
END
$$;

-- ─── 4. The one revised date ─────────────────────────────────────────────────

-- p_today is the shop's calendar date (Eastern), passed in so tests and the
-- app agree on "today".
CREATE OR REPLACE FUNCTION set_revised_ship_by(p_seller_order_id uuid, p_date date, p_today date)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_part seller_orders%ROWTYPE;
BEGIN
  SELECT * INTO v_part FROM seller_orders WHERE id = p_seller_order_id FOR UPDATE;
  IF NOT FOUND
     OR v_part.fulfillment_status <> 'to_ship'
     OR v_part.ship_by IS NULL
     OR v_part.revised_ship_by IS NOT NULL
     OR p_today > v_part.ship_by
     OR p_date <= v_part.ship_by
     OR p_date > v_part.ship_by + 7 THEN
    RETURN false;
  END IF;

  UPDATE seller_orders SET revised_ship_by = p_date WHERE id = p_seller_order_id;
  INSERT INTO order_events (order_id, seller_order_id, kind, detail)
  VALUES (v_part.order_id, p_seller_order_id, 'ship_by_revised',
          jsonb_build_object('ship_by', v_part.ship_by, 'revised_ship_by', p_date));
  RETURN true;
END
$$;

-- ─── 5. Cancel a shop's part (after Stripe refunded it) ──────────────────────

CREATE OR REPLACE FUNCTION cancel_seller_order(
  p_seller_order_id uuid, p_reason text, p_refund_id text, p_refunded_cents integer
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order_id uuid;
  v_part     seller_orders%ROWTYPE;
  v_open     integer;
BEGIN
  -- Lock the order first, then the part, so two parts of one order canceling
  -- at once queue up instead of deadlocking on the order's status.
  SELECT order_id INTO v_order_id FROM seller_orders WHERE id = p_seller_order_id;
  IF NOT FOUND THEN RETURN false; END IF;
  PERFORM 1 FROM orders WHERE id = v_order_id FOR UPDATE;
  SELECT * INTO v_part FROM seller_orders WHERE id = p_seller_order_id FOR UPDATE;
  IF v_part.fulfillment_status <> 'to_ship' OR v_part.transfer_status = 'paid' THEN
    RETURN false;
  END IF;

  UPDATE seller_orders SET
    fulfillment_status = 'canceled',
    canceled_at        = now(),
    cancel_reason      = p_reason,
    refund_id          = NULLIF(p_refund_id, ''),
    refunded_cents     = p_refunded_cents,
    transfer_status    = 'canceled',
    transfer_retry_at  = NULL
  WHERE id = p_seller_order_id;

  -- Stock back, for variants that count it (lines summed per variant).
  UPDATE product_variants v SET quantity = v.quantity + back.qty
  FROM (
    SELECT oi.variant_id, sum(oi.quantity)::integer AS qty
    FROM order_items oi
    WHERE oi.seller_order_id = p_seller_order_id AND oi.variant_id IS NOT NULL
    GROUP BY oi.variant_id
  ) back
  WHERE v.id = back.variant_id AND v.stock_mode = 'tracked';

  IF p_reason = 'auto_late' THEN
    INSERT INTO seller_status AS ss (listing_id, late_count)
    VALUES (v_part.listing_id, 1)
    ON CONFLICT (listing_id) DO UPDATE SET late_count = ss.late_count + 1;
  END IF;

  SELECT count(*) INTO v_open FROM seller_orders
  WHERE order_id = v_order_id AND fulfillment_status <> 'canceled';
  UPDATE orders SET status = CASE WHEN v_open = 0 THEN 'refunded' ELSE 'partially_refunded' END
  WHERE id = v_order_id AND status IN ('paid', 'partially_refunded');

  INSERT INTO order_events (order_id, seller_order_id, kind, detail)
  VALUES (v_order_id, p_seller_order_id, 'part_canceled', jsonb_build_object(
    'reason', p_reason, 'refund_id', p_refund_id, 'refunded_cents', p_refunded_cents,
    -- What the seller still owes under fees-and-payouts §7 (the fee is kept
    -- on refunds). Recovered from later transfers by ticket 228.
    'fee_cents', v_part.fee_cents, 'stripe_fee_share_cents', v_part.stripe_fee_share_cents));
  RETURN true;
END
$$;

-- ─── 6. The admin's hold on one order ────────────────────────────────────────

CREATE OR REPLACE FUNCTION set_order_hold(p_order_id uuid, p_hold boolean, p_reason text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
BEGIN
  PERFORM 1 FROM orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RETURN 0; END IF;

  IF p_hold THEN
    UPDATE orders SET needs_review = true, review_reason = coalesce(nullif(p_reason, ''), review_reason, 'held by an admin')
    WHERE id = p_order_id;
    UPDATE seller_orders SET transfer_status = 'frozen'
    WHERE order_id = p_order_id AND transfer_status IN ('held', 'eligible');
  ELSE
    UPDATE orders SET needs_review = false, review_reason = NULL WHERE id = p_order_id;
    UPDATE seller_orders SET
      transfer_status   = CASE WHEN fulfillment_status IN ('shipped', 'delivered') THEN 'eligible' ELSE 'held' END,
      transfer_retry_at = NULL
    WHERE order_id = p_order_id AND transfer_status = 'frozen';
  END IF;
  GET DIAGNOSTICS v_count = ROW_COUNT;

  INSERT INTO order_events (order_id, kind, detail)
  VALUES (p_order_id, CASE WHEN p_hold THEN 'held' ELSE 'released' END,
          jsonb_build_object('reason', p_reason, 'parts', v_count));
  RETURN v_count;
END
$$;

REVOKE ALL ON FUNCTION ship_seller_order(uuid, text, text, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION set_revised_ship_by(uuid, date, date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION cancel_seller_order(uuid, text, text, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION set_order_hold(uuid, boolean, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION ship_seller_order(uuid, text, text, integer) TO service_role;
GRANT EXECUTE ON FUNCTION set_revised_ship_by(uuid, date, date) TO service_role;
GRANT EXECUTE ON FUNCTION cancel_seller_order(uuid, text, text, integer) TO service_role;
GRANT EXECUTE ON FUNCTION set_order_hold(uuid, boolean, text) TO service_role;
