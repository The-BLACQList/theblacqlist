-- =============================================================================
-- Ticket 486: three Seller Agreement rules the code did not keep yet.
-- =============================================================================
-- 21.1  "Each strike drops off 6 months after it was given."
--   seller_status.strikes was a counter that only went up. seller_strikes now
--   holds one row per strike with its date; a strike counts while it is under
--   6 months old and was not removed. The counter stays as a copy of the live
--   count at the last change; readers use seller_live_strikes.
--   A suspension is not lifted when a strike drops off: the founder clears it.
--
-- 6.x   "New seller" is the first 90 days of selling or the first 10 shipped
--   orders, whichever ends later. ship_seller_order used the product-review
--   trust (3 approved products) instead. seller_status.selling_since is the
--   first approval, set once; seller_is_new answers the question.
--
-- 6.4   One open buyer case or chargeback holds back that order's amount plus
--   the dispute fee from the seller's other payouts; two or more freeze them
--   all. Both are worked out from what is open now, so they lift by themselves
--   when it closes:
--     seller_open_problems   how many are open, and how much to hold
--     apply_seller_holdback  takes the hold off one payout (once per part)
--     seller_holdbacks       the money held, one row per payout it came from
--     seller_holdbacks_due   what may be released now
--     settle_seller_holdback pays the seller's owed refunds from it first
--     release_seller_holdback marks it sent
--   The admin's own freeze (transfers_frozen_at) is separate and unchanged.
--
-- GATE-DATA: staging with ticket 486; production at the Shop go-live, after
-- 20270104000000_shop_sweep_money.sql.
-- Idempotent: safe to run twice.
--
-- DOWN (tested in tests/migrations/seller-rules.test.ts):
--   First check nothing is held: SELECT count(*) FROM seller_holdbacks WHERE
--   status = 'held' must be 0, or the seller loses the record of it.
--   Re-run the bodies of seller_record_approval, seller_add_strike and
--   seller_clear_strikes from 20261224000000_product_review.sql and of
--   ship_seller_order from 20261228000000_fulfilment.sql, then:
--   DROP FUNCTION IF EXISTS release_seller_holdback(uuid, text, timestamptz);
--   DROP FUNCTION IF EXISTS settle_seller_holdback(uuid);
--   DROP FUNCTION IF EXISTS seller_holdbacks_due(timestamptz);
--   DROP FUNCTION IF EXISTS apply_seller_holdback(uuid);
--   DROP FUNCTION IF EXISTS seller_open_problems(uuid[]);
--   DROP FUNCTION IF EXISTS seller_is_new(uuid, uuid);
--   DROP FUNCTION IF EXISTS sellers_new(uuid[]);
--   DROP FUNCTION IF EXISTS seller_live_strikes(uuid[]);
--   DROP TABLE IF EXISTS seller_holdbacks;
--   DROP TABLE IF EXISTS seller_strikes;
--   ALTER TABLE seller_status DROP COLUMN IF EXISTS selling_since;
-- =============================================================================

-- ─── 1. Strikes that drop off ────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS seller_strikes (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid        NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  reason     text,
  created_at timestamptz NOT NULL DEFAULT now(),
  -- Set when the founder clears it (a reversed decision, or a reset).
  removed_at timestamptz,

  CONSTRAINT sst_reason CHECK (reason IS NULL OR char_length(reason) <= 500)
);
CREATE INDEX IF NOT EXISTS seller_strikes_live_idx ON seller_strikes (listing_id, created_at) WHERE removed_at IS NULL;

-- Admins only, through the service role. No policy is the whole rule.
ALTER TABLE seller_strikes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON seller_strikes FROM anon, authenticated;
GRANT ALL ON seller_strikes TO service_role;

-- Strikes from before this table: their dates were never kept, so they count
-- from today. Only for a seller with no rows yet, so a second run adds none.
INSERT INTO seller_strikes (listing_id, reason)
SELECT ss.listing_id, 'before ticket 486'
FROM seller_status ss
CROSS JOIN LATERAL generate_series(1, ss.strikes)
WHERE ss.strikes > 0
  AND NOT EXISTS (SELECT 1 FROM seller_strikes x WHERE x.listing_id = ss.listing_id);

-- Live strikes per seller. NULL asks for every seller who has one.
CREATE OR REPLACE FUNCTION seller_live_strikes(p_listing_ids uuid[] DEFAULT NULL)
RETURNS TABLE (listing_id uuid, strikes integer)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT x.listing_id, count(*)::integer
  FROM seller_strikes x
  WHERE x.removed_at IS NULL
    AND x.created_at > now() - interval '6 months'
    AND (p_listing_ids IS NULL OR x.listing_id = ANY (p_listing_ids))
  GROUP BY x.listing_id
$$;

-- One strike. The 3rd live one suspends the seller; suspended_now says this
-- call did.
CREATE OR REPLACE FUNCTION seller_add_strike(p_listing_id uuid, p_reason text)
RETURNS TABLE (strikes integer, suspended_now boolean)
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_strikes integer;
  v_was     timestamptz;
BEGIN
  INSERT INTO seller_status (listing_id) VALUES (p_listing_id) ON CONFLICT (listing_id) DO NOTHING;
  -- Two strikes at once count one after the other.
  SELECT ss.suspended_at INTO v_was FROM seller_status ss WHERE ss.listing_id = p_listing_id FOR UPDATE;

  INSERT INTO seller_strikes (listing_id, reason) VALUES (p_listing_id, left(p_reason, 500));
  SELECT count(*) INTO v_strikes FROM seller_strikes x
  WHERE x.listing_id = p_listing_id AND x.removed_at IS NULL AND x.created_at > now() - interval '6 months';

  UPDATE seller_status ss SET
    strikes          = v_strikes,
    suspended_at     = CASE WHEN v_strikes >= 3 AND v_was IS NULL THEN now() ELSE ss.suspended_at END,
    suspended_reason = CASE WHEN v_strikes >= 3 AND v_was IS NULL THEN coalesce(p_reason, 'strikes') ELSE ss.suspended_reason END
  WHERE ss.listing_id = p_listing_id;

  RETURN QUERY SELECT v_strikes, v_strikes >= 3 AND v_was IS NULL;
END
$$;

-- The founder's reset: live strikes removed and the suspension lifted. Returns
-- how many were live, for the audit log.
CREATE OR REPLACE FUNCTION seller_clear_strikes(p_listing_id uuid)
RETURNS TABLE (strikes integer, was_suspended boolean)
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_was  timestamptz;
  v_live integer;
BEGIN
  SELECT ss.suspended_at INTO v_was FROM seller_status ss WHERE ss.listing_id = p_listing_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN;
  END IF;
  SELECT count(*) INTO v_live FROM seller_strikes x
  WHERE x.listing_id = p_listing_id AND x.removed_at IS NULL AND x.created_at > now() - interval '6 months';

  UPDATE seller_strikes x SET removed_at = now() WHERE x.listing_id = p_listing_id AND x.removed_at IS NULL;
  UPDATE seller_status ss SET strikes = 0, suspended_at = NULL, suspended_reason = NULL
  WHERE ss.listing_id = p_listing_id;
  RETURN QUERY SELECT v_live, v_was IS NOT NULL;
END
$$;

-- ─── 2. New seller ───────────────────────────────────────────────────────────

-- When the seller could first sell: their first approved product. Set once.
ALTER TABLE seller_status ADD COLUMN IF NOT EXISTS selling_since timestamptz;

UPDATE seller_status ss SET selling_since = p.first_at
FROM (
  SELECT listing_id, min(approved_at) AS first_at
  FROM marketplace_products WHERE approved_at IS NOT NULL GROUP BY listing_id
) p
WHERE p.listing_id = ss.listing_id AND ss.selling_since IS NULL;

CREATE OR REPLACE FUNCTION seller_record_approval(p_listing_id uuid)
RETURNS TABLE (approved_count integer, trust text)
LANGUAGE sql
SET search_path = public
AS $$
  INSERT INTO seller_status AS ss (listing_id, approved_count, trust, selling_since)
  VALUES (p_listing_id, 1, 'new', now())
  ON CONFLICT (listing_id) DO UPDATE
    SET approved_count = ss.approved_count + 1,
        trust = CASE WHEN ss.approved_count + 1 >= 3 THEN 'trusted' ELSE ss.trust END,
        selling_since = coalesce(ss.selling_since, now())
  RETURNING ss.approved_count, ss.trust
$$;

-- p_except leaves out the order being shipped, so the 10th shipped order is
-- still one of the first 10.
CREATE OR REPLACE FUNCTION seller_is_new(p_listing_id uuid, p_except uuid DEFAULT NULL)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT NOT EXISTS (
           SELECT 1 FROM seller_status ss
           WHERE ss.listing_id = p_listing_id AND ss.selling_since <= now() - interval '90 days'
         )
      OR (SELECT count(*) FROM seller_orders so
          WHERE so.listing_id = p_listing_id AND so.shipped_at IS NOT NULL
            AND so.id IS DISTINCT FROM p_except) < 10
$$;

-- The ones that are new, for the admin's order list.
CREATE OR REPLACE FUNCTION sellers_new(p_listing_ids uuid[])
RETURNS TABLE (listing_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT x.id FROM (SELECT DISTINCT unnest(p_listing_ids) AS id) x WHERE seller_is_new(x.id)
$$;

-- As in 20261228000000_fulfilment.sql, with the hold from seller_is_new.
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
  v_new     boolean;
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

  v_new := seller_is_new(v_part.listing_id, p_seller_order_id);
  v_release := now() + CASE WHEN v_new THEN make_interval(days => greatest(p_new_hold_days, 0))
                            ELSE interval '0' END;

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
    'release_after', v_release, 'new_seller', v_new));
  RETURN true;
END
$$;

-- ─── 3. Open cases and chargebacks ───────────────────────────────────────────

-- The money held back, one row per payout it was taken from. The order in the
-- row is the one whose payout was cut, not the one with the problem.
CREATE TABLE IF NOT EXISTS seller_holdbacks (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  -- RESTRICT, as on seller_orders: this is a payout record.
  listing_id      uuid        NOT NULL REFERENCES listings(id) ON DELETE RESTRICT,
  order_id        uuid        NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  seller_order_id uuid        NOT NULL UNIQUE REFERENCES seller_orders(id) ON DELETE CASCADE,
  held_cents      integer     NOT NULL,
  -- What went to the seller's owed refunds at release; the rest is sent.
  recovered_cents integer     NOT NULL DEFAULT 0,
  settled_at      timestamptz,
  status          text        NOT NULL DEFAULT 'held',
  transfer_id     text,
  released_at     timestamptz,
  attempts        integer     NOT NULL DEFAULT 0,
  retry_at        timestamptz,
  error           text,
  created_at      timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT sh_status   CHECK (status IN ('held', 'released')),
  CONSTRAINT sh_amounts  CHECK (held_cents > 0 AND recovered_cents BETWEEN 0 AND held_cents AND attempts >= 0),
  CONSTRAINT sh_released CHECK ((status = 'released') = (released_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS seller_holdbacks_held_idx ON seller_holdbacks (listing_id, created_at) WHERE status = 'held';

ALTER TABLE seller_holdbacks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON seller_holdbacks FROM anon, authenticated;
GRANT ALL ON seller_holdbacks TO service_role;

-- What is open per seller, and what to hold for it. NULL asks for every seller
-- with something open.
--
--   open_count  open cases on their orders plus open chargebacks on orders
--               where their part still has something to lose. A case and a
--               chargeback on one order are two.
--   hold_cents  for each order concerned, what a full refund would cost the
--               seller less what that order still has unpaid (its own payout
--               waits anyway), plus the dispute fee: $15 for a case, their
--               share of the real fee for a chargeback.
CREATE OR REPLACE FUNCTION seller_open_problems(p_listing_ids uuid[] DEFAULT NULL)
RETURNS TABLE (listing_id uuid, open_count integer, hold_cents integer)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH problems AS (
    SELECT c.seller_order_id AS part_id, 1500 AS fee
    FROM order_cases c
    WHERE c.status IN ('open', 'seller_responded')
    UNION ALL
    SELECT so.id, ceil(coalesce(nullif(d.fee_cents, 0), 1500)::numeric
                       * (so.items_cents + so.shipping_cents + so.tax_cents - so.refunded_cents)
                       / t.left_cents)::integer
    FROM order_disputes d
    JOIN seller_orders so ON so.order_id = d.order_id
    CROSS JOIN LATERAL (
      SELECT sum(greatest(o.items_cents + o.shipping_cents + o.tax_cents - o.refunded_cents, 0)) AS left_cents
      FROM seller_orders o WHERE o.order_id = d.order_id
    ) t
    WHERE d.closed_at IS NULL
      AND so.items_cents + so.shipping_cents + so.tax_cents > so.refunded_cents
  ),
  by_part AS (
    SELECT so.listing_id, count(*) AS n, max(p.fee) AS fee,
           greatest(so.items_cents + so.shipping_cents - (
             SELECT coalesce(sum(r.goods_cents), 0) FROM refunds r
             WHERE r.seller_order_id = so.id AND r.status = 'succeeded'
           ), 0) AS goods_left,
           greatest(so.items_cents + so.shipping_cents + so.tax_cents - so.refunded_cents, 0) AS all_left,
           CASE WHEN so.transfer_status IN ('held', 'eligible', 'frozen') THEN so.transfer_amount_cents ELSE 0 END AS unpaid
    FROM problems p
    JOIN seller_orders so ON so.id = p.part_id
    WHERE p_listing_ids IS NULL OR so.listing_id = ANY (p_listing_ids)
    GROUP BY so.id
  )
  SELECT b.listing_id, sum(b.n)::integer,
         sum(greatest(least(b.goods_left, b.all_left) - b.unpaid, 0) + b.fee)::integer
  FROM by_part b
  GROUP BY b.listing_id
$$;

-- Takes what still has to be held off this part's payout and returns what to
-- send. Once per part: a retry after a failed transfer sends the same amount.
-- The caller has already checked that Stripe sent nothing for the part.
CREATE OR REPLACE FUNCTION apply_seller_holdback(p_seller_order_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_part    seller_orders%ROWTYPE;
  v_listing uuid;
  v_need    integer;
  v_take    integer;
BEGIN
  SELECT so.listing_id INTO v_listing FROM seller_orders so WHERE so.id = p_seller_order_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'apply_seller_holdback: no part %', p_seller_order_id;
  END IF;
  -- Two parts of one seller at once would each take the whole hold.
  PERFORM pg_advisory_xact_lock(hashtextextended('seller_holdback:' || v_listing, 0));
  SELECT * INTO v_part FROM seller_orders WHERE id = p_seller_order_id FOR UPDATE;

  IF v_part.transfer_status NOT IN ('held', 'eligible')
     OR EXISTS (SELECT 1 FROM seller_holdbacks h WHERE h.seller_order_id = p_seller_order_id) THEN
    RETURN v_part.transfer_amount_cents;
  END IF;

  SELECT coalesce((SELECT o.hold_cents FROM seller_open_problems(ARRAY[v_listing]) o), 0)
       - coalesce((SELECT sum(h.held_cents - h.recovered_cents) FROM seller_holdbacks h
                   WHERE h.listing_id = v_listing AND h.status = 'held'), 0)
  INTO v_need;
  v_take := least(v_need, v_part.transfer_amount_cents);
  IF v_take <= 0 THEN
    RETURN v_part.transfer_amount_cents;
  END IF;

  INSERT INTO seller_holdbacks (listing_id, order_id, seller_order_id, held_cents)
  VALUES (v_listing, v_part.order_id, p_seller_order_id, v_take);
  UPDATE seller_orders SET transfer_amount_cents = transfer_amount_cents - v_take WHERE id = p_seller_order_id;
  INSERT INTO order_events (order_id, seller_order_id, kind, detail)
  VALUES (v_part.order_id, p_seller_order_id, 'holdback', jsonb_build_object(
    'held_cents', v_take, 'transfer_cents', v_part.transfer_amount_cents - v_take));
  RETURN v_part.transfer_amount_cents - v_take;
END
$$;

-- Held money that may go now, oldest first: all of it when nothing is open,
-- the part over the hold when one thing is, none when two or more are.
CREATE OR REPLACE FUNCTION seller_holdbacks_due(p_now timestamptz)
RETURNS TABLE (id uuid, listing_id uuid, order_id uuid, seller_order_id uuid, attempts integer)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH held AS (
    SELECT h.*,
           sum(h.held_cents - h.recovered_cents) OVER (PARTITION BY h.listing_id) AS total,
           sum(h.held_cents - h.recovered_cents) OVER (PARTITION BY h.listing_id ORDER BY h.created_at, h.id) AS upto
    FROM seller_holdbacks h WHERE h.status = 'held'
  )
  SELECT h.id, h.listing_id, h.order_id, h.seller_order_id, h.attempts
  FROM held h
  LEFT JOIN seller_open_problems((SELECT array_agg(DISTINCT x.listing_id) FROM held x)) o ON o.listing_id = h.listing_id
  WHERE coalesce(o.open_count, 0) < 2
    AND h.total - h.upto >= coalesce(o.hold_cents, 0)
    AND (h.retry_at IS NULL OR h.retry_at <= p_now)
  ORDER BY h.created_at, h.id
  LIMIT 200
$$;

-- Before the money goes: the seller's owed refunds come out of it, once.
-- Returns what to send, or NULL when it was already released.
CREATE OR REPLACE FUNCTION settle_seller_holdback(p_holdback_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_hold  seller_holdbacks%ROWTYPE;
  v_left  integer;
  v_take  integer;
  v_debt  record;
BEGIN
  SELECT * INTO v_hold FROM seller_holdbacks WHERE id = p_holdback_id FOR UPDATE;
  IF NOT FOUND OR v_hold.status <> 'held' THEN
    RETURN NULL;
  END IF;
  IF v_hold.settled_at IS NOT NULL THEN
    RETURN v_hold.held_cents - v_hold.recovered_cents;
  END IF;

  v_left := v_hold.held_cents;
  FOR v_debt IN
    SELECT r.id, r.owed_cents - r.recovered_cents AS open
    FROM refunds r
    JOIN seller_orders so ON so.id = r.seller_order_id
    WHERE so.listing_id = v_hold.listing_id
      AND r.status = 'succeeded'
      AND r.owed_cents > r.recovered_cents
    ORDER BY r.created_at, r.id
    FOR UPDATE OF r
  LOOP
    EXIT WHEN v_left <= 0;
    v_take := least(v_debt.open, v_left);
    UPDATE refunds SET recovered_cents = recovered_cents + v_take WHERE id = v_debt.id;
    v_left := v_left - v_take;
  END LOOP;

  UPDATE seller_holdbacks SET recovered_cents = held_cents - v_left, settled_at = now() WHERE id = p_holdback_id;
  RETURN v_left;
END
$$;

CREATE OR REPLACE FUNCTION release_seller_holdback(p_holdback_id uuid, p_transfer_id text, p_at timestamptz)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_hold seller_holdbacks%ROWTYPE;
BEGIN
  UPDATE seller_holdbacks SET
    status      = 'released',
    transfer_id = NULLIF(p_transfer_id, ''),
    released_at = coalesce(p_at, now()),
    retry_at    = NULL,
    error       = NULL
  WHERE id = p_holdback_id AND status = 'held' AND settled_at IS NOT NULL
  RETURNING * INTO v_hold;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  INSERT INTO order_events (order_id, seller_order_id, kind, detail)
  VALUES (v_hold.order_id, v_hold.seller_order_id, 'holdback_released', jsonb_build_object(
    'transfer_id', v_hold.transfer_id, 'recovered_cents', v_hold.recovered_cents,
    'sent_cents', v_hold.held_cents - v_hold.recovered_cents));
  RETURN true;
END
$$;

-- ─── 4. Service role only ────────────────────────────────────────────────────

REVOKE ALL ON FUNCTION seller_live_strikes(uuid[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION seller_add_strike(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION seller_clear_strikes(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION seller_record_approval(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION seller_is_new(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION sellers_new(uuid[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION ship_seller_order(uuid, text, text, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION seller_open_problems(uuid[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION apply_seller_holdback(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION seller_holdbacks_due(timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION settle_seller_holdback(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION release_seller_holdback(uuid, text, timestamptz) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION seller_live_strikes(uuid[]) TO service_role;
GRANT EXECUTE ON FUNCTION seller_add_strike(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION seller_clear_strikes(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION seller_record_approval(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION seller_is_new(uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION sellers_new(uuid[]) TO service_role;
GRANT EXECUTE ON FUNCTION ship_seller_order(uuid, text, text, integer) TO service_role;
GRANT EXECUTE ON FUNCTION seller_open_problems(uuid[]) TO service_role;
GRANT EXECUTE ON FUNCTION apply_seller_holdback(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION seller_holdbacks_due(timestamptz) TO service_role;
GRANT EXECUTE ON FUNCTION settle_seller_holdback(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION release_seller_holdback(uuid, text, timestamptz) TO service_role;
