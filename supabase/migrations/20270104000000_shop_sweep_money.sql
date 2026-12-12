-- =============================================================================
-- Shop sweep, money safety (H1 + M4).
-- =============================================================================
-- H1. A payout that lands after the part moved on.
--   The transfer job reads a part, then Stripe pays the seller. If a full
--   refund canceled the part (or an admin froze it) in between, the old
--   mark_part_transferred returned 'moved' and the job only logged it: the
--   seller kept the money, the buyer had it back, and nothing was owed.
--   Now, when money went out (p_sent_cents > 0) to a canceled or frozen part,
--   the part is marked paid with its transfer id, the extra over what the
--   part was due moves from the refunds' reduced_cents to owed_cents (so
--   apply_seller_offset recovers it from later payouts), a 'paid_late' event
--   is written, and the function returns 'paid_late'. The job alerts admins.
--   A part that is already paid still returns 'moved' and changes nothing.
--
-- M4. Stock back on cancel.
--   commit_reservation clamps stock at 0 when a seller lowered it mid
--   checkout, and an order paid after its session was released never took
--   stock at all. cancel_seller_order still put the full quantity back.
--   stock_reservations.taken now records what commit took; commit also takes
--   released holds of a session that was paid; cancel puts back what was
--   taken, falling back to the line quantity for rows from before this.
--
-- GATE-DATA: staging with the sweep; production at the Shop go-live.
-- Idempotent: safe to run twice.
--
-- DOWN (the column step is tested in tests/migrations/shop-sweep-money.test.ts):
--   Re-run the function bodies from 20261229000000_buyer_protection.sql
--   (mark_part_transferred), 20261227000000_orders.sql (commit_reservation)
--   and 20261228000000_fulfilment.sql (cancel_seller_order), then:
--   ALTER TABLE stock_reservations DROP COLUMN IF EXISTS taken;
-- =============================================================================

ALTER TABLE stock_reservations ADD COLUMN IF NOT EXISTS taken integer;

-- ─── H1. The transfer job's paid mark ────────────────────────────────────────

-- Returns 'paid'; 'paid_late' when Stripe paid a part that was canceled or
-- frozen meanwhile (recorded, a person looks); 'moved' when nothing changed.
CREATE OR REPLACE FUNCTION mark_part_transferred(
  p_seller_order_id uuid, p_transfer_id text, p_sent_cents integer, p_at timestamptz
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_part   seller_orders%ROWTYPE;
  v_sent   integer := greatest(coalesce(p_sent_cents, 0), 0);
  v_extra  integer;
  v_moved  integer := 0;
  v_move   integer;
  v_late   boolean;
  v_r      record;
BEGIN
  SELECT * INTO v_part FROM seller_orders WHERE id = p_seller_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN 'moved';
  END IF;
  v_late := v_part.transfer_status IN ('canceled', 'frozen');
  IF v_part.transfer_status NOT IN ('held', 'eligible') AND NOT (v_late AND v_sent > 0) THEN
    RETURN 'moved';
  END IF;

  -- Stripe sent the amount the job read. Anything over what the part is due
  -- now was cut by a refund after the read: it is owed back.
  v_extra := greatest(v_sent - v_part.transfer_amount_cents, 0);
  IF v_extra > 0 THEN
    FOR v_r IN
      SELECT id, reduced_cents FROM refunds
      WHERE seller_order_id = p_seller_order_id AND status = 'succeeded' AND reduced_cents > 0
      ORDER BY created_at DESC, id DESC
      FOR UPDATE
    LOOP
      EXIT WHEN v_extra <= 0;
      v_move := least(v_r.reduced_cents, v_extra);
      UPDATE refunds SET reduced_cents = reduced_cents - v_move, owed_cents = owed_cents + v_move WHERE id = v_r.id;
      v_extra := v_extra - v_move;
      v_moved := v_moved + v_move;
    END LOOP;
  END IF;

  UPDATE seller_orders SET
    transfer_status       = 'paid',
    transfer_id           = NULLIF(p_transfer_id, ''),
    transfer_amount_cents = greatest(v_sent, transfer_amount_cents),
    transferred_at        = coalesce(p_at, now()),
    transfer_error        = NULL,
    transfer_retry_at     = NULL
  WHERE id = p_seller_order_id;

  IF v_late THEN
    INSERT INTO order_events (order_id, seller_order_id, kind, detail)
    VALUES (v_part.order_id, p_seller_order_id, 'paid_late', jsonb_build_object(
      'was', v_part.transfer_status, 'transfer_id', NULLIF(p_transfer_id, ''),
      'sent_cents', v_sent, 'owed_cents', v_moved,
      -- Sent with no refund row to hold the debt: a person decides.
      'unmatched_cents', v_extra));
    RETURN 'paid_late';
  END IF;
  RETURN 'paid';
END
$$;

-- ─── M4. Taking stock at payment ─────────────────────────────────────────────

CREATE OR REPLACE FUNCTION commit_reservation(p_session text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row   record;
  v_order uuid;
  v_mode  text;
  v_qty   integer;
  v_count integer := 0;
BEGIN
  SELECT id INTO v_order FROM orders WHERE stripe_checkout_session_id = p_session;

  -- Released holds count too: the session was paid after it expired, so the
  -- buyer has the goods and the stock has to come off.
  FOR v_row IN
    SELECT r.id, r.variant_id, r.quantity
    FROM stock_reservations r
    WHERE r.checkout_session_id = p_session
      AND r.committed_at IS NULL
    ORDER BY r.variant_id
  LOOP
    SELECT stock_mode, quantity INTO v_mode, v_qty
    FROM product_variants WHERE id = v_row.variant_id FOR UPDATE;

    IF v_mode = 'tracked' THEN
      UPDATE product_variants
      SET quantity = GREATEST(v_qty - v_row.quantity, 0)
      WHERE id = v_row.variant_id;
      -- Paid for more than was left (the seller lowered stock mid-checkout).
      -- The buyer still has an order; 227's cancel and refund sort it out.
      IF v_qty < v_row.quantity AND v_order IS NOT NULL THEN
        INSERT INTO order_events (order_id, kind, detail)
        VALUES (v_order, 'oversold', jsonb_build_object(
          'variant_id', v_row.variant_id, 'held', v_row.quantity, 'had', v_qty));
      END IF;
    END IF;

    UPDATE stock_reservations SET
      committed_at = now(),
      released_at  = NULL,
      taken        = CASE WHEN v_mode = 'tracked' THEN least(greatest(v_qty, 0), v_row.quantity) END
    WHERE id = v_row.id;
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END
$$;

-- ─── M4. Cancel a shop's part (after Stripe refunded it) ─────────────────────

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
  v_session  text;
  v_part     seller_orders%ROWTYPE;
  v_open     integer;
BEGIN
  -- Lock the order first, then the part, so two parts of one order canceling
  -- at once queue up instead of deadlocking on the order's status.
  SELECT order_id INTO v_order_id FROM seller_orders WHERE id = p_seller_order_id;
  IF NOT FOUND THEN RETURN false; END IF;
  SELECT stripe_checkout_session_id INTO v_session FROM orders WHERE id = v_order_id FOR UPDATE;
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

  -- Stock back, for variants that count it: what payment took (lines summed
  -- per variant), or the line quantity for holds from before 'taken'.
  UPDATE product_variants v SET quantity = v.quantity + back.qty
  FROM (
    SELECT l.variant_id, coalesce(t.taken, l.qty) AS qty
    FROM (
      SELECT oi.variant_id, sum(oi.quantity)::integer AS qty
      FROM order_items oi
      WHERE oi.seller_order_id = p_seller_order_id AND oi.variant_id IS NOT NULL
      GROUP BY oi.variant_id
    ) l
    LEFT JOIN (
      SELECT r.variant_id, sum(r.taken)::integer AS taken
      FROM stock_reservations r
      WHERE v_session IS NOT NULL
        AND r.checkout_session_id = v_session
        AND r.committed_at IS NOT NULL
      GROUP BY r.variant_id
    ) t ON t.variant_id = l.variant_id
  ) back
  WHERE v.id = back.variant_id AND v.stock_mode = 'tracked' AND back.qty > 0;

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

REVOKE ALL ON FUNCTION mark_part_transferred(uuid, text, integer, timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION commit_reservation(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION cancel_seller_order(uuid, text, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION mark_part_transferred(uuid, text, integer, timestamptz) TO service_role;
GRANT EXECUTE ON FUNCTION commit_reservation(text) TO service_role;
GRANT EXECUTE ON FUNCTION cancel_seller_order(uuid, text, text, integer) TO service_role;
