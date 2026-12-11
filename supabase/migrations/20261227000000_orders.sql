-- =============================================================================
-- Ticket 226: orders, the per-shop split, and the stock hold
-- =============================================================================
-- One Stripe Checkout payment to BLACQList, LLC becomes one order. Each shop in
-- it gets a seller_orders row with its part, its fee and (later, 227) its
-- transfer. order_items keep a snapshot of what was bought, so later edits to
-- a product never change an order. order_events is the append-only log.
--
--   * orders: public_ref is the short, unguessable "BQ-XXXXXXXX" the buyer
--     sees. profile_id goes null when the buyer deletes their account; the
--     order stays (tax and payout records). needs_review + review_reason are
--     the fail-closed flag: a flagged order's seller_orders are 'frozen' and
--     nothing pays out until an admin looks.
--   * seller_orders: one per (order, shop). fee_bps is kept per row so a later
--     fee change never rewrites old orders. Tax is never transferred.
--   * order_items: title, variant label, unit price, quantity, kind and image
--     path as they were at checkout. variant_id/product_id go null if the
--     product is later deleted.
--   * order_events: insert only. UPDATE always raises; DELETE only runs when
--     the order itself is gone.
--
-- Functions (SECURITY DEFINER, search_path fixed, service_role only):
--   * reserve_stock(session, lines, expires): locks the variants in id order,
--     checks quantity minus open holds for tracked variants, and inserts the
--     holds. Any short variant raises 'insufficient_stock' (DETAIL lists the
--     variant ids) and nothing is held.
--   * commit_reservation(session): takes the held quantity off stock. Clamped
--     at 0 so the quantity CHECK can never fail a paid order; a clamp is
--     logged as an 'oversold' event. Committed holds are skipped (re-run safe).
--   * release_reservation(session): ends the open holds.
--   * mark_order_paid(order, payload): the one paid transition. Locks the
--     order; false unless it is pending (or canceled, which is flagged), so a
--     repeated webhook does nothing twice.
--   * cancel_pending_order(session): the expired-session path. Releases the
--     holds and cancels a pending order; false otherwise.
--
-- RLS: the buyer reads their own orders, shop parts and items. A seller reads
-- their own seller_orders and those rows' items, and the ship-to of their own
-- physical parts through seller_order_ship_to() (not the whole order row, so
-- the buyer's email and the other shops' parts stay private). Writes go
-- through the service role only. anon gets nothing.
--
-- Release: GATE-DATA. Staging (fmbohsloskqbmlwbzpjm) only, from the
-- staging/shop branch. Production waits for the founder.
--
-- Idempotent: safe to run twice.
--
-- DOWN (tested in tests/migrations/orders.test.ts). Run the lines below, each
-- starting "--   ":
--   DROP FUNCTION IF EXISTS seller_order_ship_to(uuid);
--   DROP FUNCTION IF EXISTS cancel_pending_order(text);
--   DROP FUNCTION IF EXISTS mark_order_paid(uuid, jsonb);
--   DROP FUNCTION IF EXISTS release_reservation(text);
--   DROP FUNCTION IF EXISTS commit_reservation(text);
--   DROP FUNCTION IF EXISTS reserve_stock(text, jsonb, timestamptz);
--   DROP TABLE IF EXISTS order_events;
--   DROP TABLE IF EXISTS order_items;
--   DROP TABLE IF EXISTS seller_orders;
--   DROP TABLE IF EXISTS orders;
--   DROP FUNCTION IF EXISTS order_events_append_only();
-- =============================================================================

-- ─── 1. orders ───────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS orders (
  id                         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  public_ref                 text        NOT NULL UNIQUE,
  profile_id                 uuid        REFERENCES profiles(id) ON DELETE SET NULL,
  email                      text        NOT NULL,
  stripe_checkout_session_id text        UNIQUE,
  stripe_payment_intent_id   text,
  transfer_group             text        NOT NULL,
  currency                   text        NOT NULL DEFAULT 'usd',
  items_cents                integer     NOT NULL,
  shipping_cents             integer     NOT NULL DEFAULT 0,
  tax_cents                  integer     NOT NULL DEFAULT 0,
  total_cents                integer     NOT NULL,
  shipping_name              text,
  shipping_address           jsonb,
  digital_consent_at         timestamptz,
  terms_version              text        NOT NULL,
  status                     text        NOT NULL DEFAULT 'pending',
  needs_review               boolean     NOT NULL DEFAULT false,
  review_reason              text,
  paid_at                    timestamptz,
  canceled_at                timestamptz,
  created_at                 timestamptz NOT NULL DEFAULT now(),
  updated_at                 timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT orders_public_ref CHECK (public_ref ~ '^BQ-[0-9A-HJKMNP-TV-Z]{8}$'),
  CONSTRAINT orders_status     CHECK (status IN ('pending', 'paid', 'partially_refunded', 'refunded', 'canceled')),
  CONSTRAINT orders_currency   CHECK (currency = 'usd'),
  CONSTRAINT orders_amounts    CHECK (
    items_cents >= 0 AND shipping_cents >= 0 AND tax_cents >= 0 AND total_cents >= 0
  ),
  CONSTRAINT orders_review     CHECK (needs_review OR review_reason IS NULL)
);

CREATE INDEX IF NOT EXISTS orders_profile_idx ON orders (profile_id, created_at DESC);
CREATE INDEX IF NOT EXISTS orders_needs_review_idx ON orders (created_at) WHERE needs_review;

DROP TRIGGER IF EXISTS orders_updated_at ON orders;
CREATE TRIGGER orders_updated_at
  BEFORE UPDATE ON orders
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ─── 2. seller_orders ────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS seller_orders (
  id                     uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id               uuid        NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  -- RESTRICT: a shop's sales are payout and tax records. Pages are soft
  -- deleted (deleted_at), so this only stops a hard delete.
  listing_id             uuid        NOT NULL REFERENCES listings(id) ON DELETE RESTRICT,
  items_cents            integer     NOT NULL,
  shipping_cents         integer     NOT NULL DEFAULT 0,
  tax_cents              integer     NOT NULL DEFAULT 0,
  fee_bps                integer     NOT NULL,
  fee_cents              integer     NOT NULL,
  stripe_fee_share_cents integer     NOT NULL DEFAULT 0,
  transfer_amount_cents  integer     NOT NULL DEFAULT 0,
  transfer_status        text        NOT NULL DEFAULT 'held',
  transfer_id            text,
  release_after          timestamptz,
  fulfillment_status     text        NOT NULL DEFAULT 'to_ship',
  ship_by                date,
  carrier                text,
  tracking_number        text,
  shipped_at             timestamptz,
  created_at             timestamptz NOT NULL DEFAULT now(),
  updated_at             timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT so_one_part    UNIQUE (order_id, listing_id),
  CONSTRAINT so_amounts     CHECK (
    items_cents >= 0 AND shipping_cents >= 0 AND tax_cents >= 0
    AND fee_cents >= 0 AND stripe_fee_share_cents >= 0 AND transfer_amount_cents >= 0
  ),
  CONSTRAINT so_fee_bps     CHECK (fee_bps BETWEEN 0 AND 10000),
  CONSTRAINT so_transfer    CHECK (transfer_status IN ('held', 'eligible', 'paid', 'reversed', 'frozen')),
  CONSTRAINT so_fulfillment CHECK (fulfillment_status IN ('to_ship', 'shipped', 'delivered', 'canceled', 'digital_ready'))
);

CREATE INDEX IF NOT EXISTS seller_orders_listing_idx ON seller_orders (listing_id, created_at DESC);
CREATE INDEX IF NOT EXISTS seller_orders_transfer_idx ON seller_orders (transfer_status, release_after);

DROP TRIGGER IF EXISTS seller_orders_updated_at ON seller_orders;
CREATE TRIGGER seller_orders_updated_at
  BEFORE UPDATE ON seller_orders
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ─── 3. order_items ──────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS order_items (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id         uuid        NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  seller_order_id  uuid        NOT NULL REFERENCES seller_orders(id) ON DELETE CASCADE,
  variant_id       uuid        REFERENCES product_variants(id) ON DELETE SET NULL,
  product_id       uuid        REFERENCES marketplace_products(id) ON DELETE SET NULL,
  title            text        NOT NULL,
  variant_label    text,
  unit_price_cents integer     NOT NULL,
  quantity         integer     NOT NULL,
  tax_cents        integer     NOT NULL DEFAULT 0,
  product_kind     text        NOT NULL,
  image_path       text,
  created_at       timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT oi_price    CHECK (unit_price_cents > 0),
  CONSTRAINT oi_quantity CHECK (quantity BETWEEN 1 AND 20),
  CONSTRAINT oi_tax      CHECK (tax_cents >= 0),
  CONSTRAINT oi_kind     CHECK (product_kind IN ('physical', 'digital'))
);

CREATE INDEX IF NOT EXISTS order_items_order_idx ON order_items (order_id);
CREATE INDEX IF NOT EXISTS order_items_seller_order_idx ON order_items (seller_order_id);

-- ─── 4. order_events (append only) ───────────────────────────────────────────

CREATE TABLE IF NOT EXISTS order_events (
  id              bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id        uuid        NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  seller_order_id uuid        REFERENCES seller_orders(id) ON DELETE CASCADE,
  kind            text        NOT NULL,
  detail          jsonb       NOT NULL DEFAULT '{}'::jsonb,
  stripe_event_id text,
  created_at      timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT oe_kind CHECK (kind ~ '^[a-z_]{1,40}$')
);

CREATE INDEX IF NOT EXISTS order_events_order_idx ON order_events (order_id, id);

CREATE OR REPLACE FUNCTION order_events_append_only()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'DELETE' AND NOT EXISTS (SELECT 1 FROM orders WHERE id = OLD.order_id) THEN
    RETURN OLD; -- the order itself is being deleted (cascade)
  END IF;
  RAISE EXCEPTION 'order_events is append only' USING ERRCODE = '42501';
END
$$;

DROP TRIGGER IF EXISTS order_events_append_only ON order_events;
CREATE TRIGGER order_events_append_only
  BEFORE UPDATE OR DELETE ON order_events
  FOR EACH ROW EXECUTE FUNCTION order_events_append_only();

-- ─── 5. RLS ──────────────────────────────────────────────────────────────────

ALTER TABLE orders        ENABLE ROW LEVEL SECURITY;
ALTER TABLE seller_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items   ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_events  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON orders, seller_orders, order_items, order_events FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON orders, seller_orders, order_items, order_events FROM authenticated;
REVOKE ALL ON order_events FROM authenticated;

DROP POLICY IF EXISTS "orders_buyer_read" ON orders;
CREATE POLICY "orders_buyer_read" ON orders FOR SELECT TO authenticated
  USING (profile_id = auth.uid());

DROP POLICY IF EXISTS "seller_orders_party_read" ON seller_orders;
CREATE POLICY "seller_orders_party_read" ON seller_orders FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM listings l WHERE l.id = seller_orders.listing_id AND l.owner_user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM orders o WHERE o.id = seller_orders.order_id AND o.profile_id = auth.uid())
  );

DROP POLICY IF EXISTS "order_items_party_read" ON order_items;
CREATE POLICY "order_items_party_read" ON order_items FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM orders o WHERE o.id = order_items.order_id AND o.profile_id = auth.uid())
    OR EXISTS (
      SELECT 1 FROM seller_orders so JOIN listings l ON l.id = so.listing_id
      WHERE so.id = order_items.seller_order_id AND l.owner_user_id = auth.uid()
    )
  );

-- A seller's ship-to for one of their own parts with something to ship.
CREATE OR REPLACE FUNCTION seller_order_ship_to(p_seller_order_id uuid)
RETURNS TABLE (shipping_name text, shipping_address jsonb)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT o.shipping_name, o.shipping_address
  FROM seller_orders so
  JOIN orders o   ON o.id = so.order_id
  JOIN listings l ON l.id = so.listing_id
  WHERE so.id = p_seller_order_id
    AND l.owner_user_id = auth.uid()
    AND o.status <> 'pending'
    AND EXISTS (
      SELECT 1 FROM order_items oi
      WHERE oi.seller_order_id = so.id AND oi.product_kind = 'physical'
    )
$$;

REVOKE ALL ON FUNCTION seller_order_ship_to(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION seller_order_ship_to(uuid) TO authenticated, service_role;

-- ─── 6. The stock hold ───────────────────────────────────────────────────────

-- p_lines: [{"variant_id": "...", "quantity": 2}, ...]. Lines for the same
-- variant are summed.
CREATE OR REPLACE FUNCTION reserve_stock(p_session text, p_lines jsonb, p_expires timestamptz)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_short text[] := '{}';
  v_row   record;
  v_held  integer;
  v_count integer := 0;
BEGIN
  IF p_session IS NULL OR btrim(p_session) = '' THEN
    RAISE EXCEPTION 'reserve_stock: session is required';
  END IF;
  IF p_expires <= now() THEN
    RAISE EXCEPTION 'reserve_stock: expiry is in the past';
  END IF;
  IF EXISTS (SELECT 1 FROM stock_reservations WHERE checkout_session_id = p_session) THEN
    RAISE EXCEPTION 'reserve_stock: session % already has holds', p_session;
  END IF;

  FOR v_row IN
    WITH wanted AS (
      SELECT (l->>'variant_id')::uuid AS variant_id, sum((l->>'quantity')::integer) AS n
      FROM jsonb_array_elements(p_lines) l
      GROUP BY 1
    )
    SELECT w.variant_id, w.n, v.id AS found, v.stock_mode, v.quantity, v.is_active, v.price_cents
    FROM wanted w
    LEFT JOIN product_variants v ON v.id = w.variant_id
    ORDER BY w.variant_id
  LOOP
    IF v_row.n IS NULL OR v_row.n < 1 THEN
      RAISE EXCEPTION 'reserve_stock: bad quantity for %', v_row.variant_id;
    END IF;
    -- Lock in id order (the loop's order) so two checkouts can't deadlock.
    PERFORM 1 FROM product_variants WHERE id = v_row.variant_id FOR UPDATE;

    IF v_row.found IS NULL OR NOT v_row.is_active OR v_row.price_cents IS NULL THEN
      v_short := v_short || v_row.variant_id::text;
      CONTINUE;
    END IF;
    IF v_row.stock_mode = 'tracked' THEN
      SELECT coalesce(sum(r.quantity), 0) INTO v_held
      FROM stock_reservations r
      WHERE r.variant_id = v_row.variant_id
        AND r.committed_at IS NULL
        AND r.released_at IS NULL
        AND r.expires_at > now();
      -- Re-read quantity under the lock; the loop's copy predates it.
      IF (SELECT quantity FROM product_variants WHERE id = v_row.variant_id) - v_held < v_row.n THEN
        v_short := v_short || v_row.variant_id::text;
        CONTINUE;
      END IF;
    END IF;

    INSERT INTO stock_reservations (variant_id, quantity, checkout_session_id, expires_at)
    VALUES (v_row.variant_id, v_row.n, p_session, p_expires);
    v_count := v_count + 1;
  END LOOP;

  IF cardinality(v_short) > 0 THEN
    RAISE EXCEPTION 'insufficient_stock'
      USING ERRCODE = 'P0001', DETAIL = array_to_string(v_short, ',');
  END IF;
  RETURN v_count;
END
$$;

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

  FOR v_row IN
    SELECT r.id, r.variant_id, r.quantity
    FROM stock_reservations r
    WHERE r.checkout_session_id = p_session
      AND r.committed_at IS NULL
      AND r.released_at IS NULL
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

    UPDATE stock_reservations SET committed_at = now() WHERE id = v_row.id;
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END
$$;

CREATE OR REPLACE FUNCTION release_reservation(p_session text)
RETURNS integer
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  WITH done AS (
    UPDATE stock_reservations
    SET released_at = now()
    WHERE checkout_session_id = p_session
      AND committed_at IS NULL
      AND released_at IS NULL
    RETURNING 1
  )
  SELECT count(*)::integer FROM done
$$;

-- ─── 7. The paid and canceled transitions ────────────────────────────────────

-- p_payload (built by lib/marketplace/orders/webhook.ts after every Stripe
-- read has succeeded):
--   { payment_intent_id, email, shipping_name, shipping_address, tax_cents,
--     total_cents, needs_review, review_reason, stripe_event_id,
--     sellers: [{ id, tax_cents, stripe_fee_share_cents, transfer_amount_cents,
--                 fulfillment_status, ship_by, release_after }],
--     items:   [{ id, tax_cents }] }
-- Returns true when this call made the order paid; false when it already was.
CREATE OR REPLACE FUNCTION mark_order_paid(p_order_id uuid, p_payload jsonb)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order  orders%ROWTYPE;
  v_review boolean := coalesce((p_payload->>'needs_review')::boolean, false);
  v_reason text := p_payload->>'review_reason';
BEGIN
  SELECT * INTO v_order FROM orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'mark_order_paid: no order %', p_order_id;
  END IF;
  IF v_order.status NOT IN ('pending', 'canceled') THEN
    RETURN false;
  END IF;
  IF v_order.status = 'canceled' THEN
    -- Stripe took the money after we gave up on the session. Keep the order,
    -- hold everything, and let an admin decide.
    v_review := true;
    v_reason := concat_ws('; ', v_reason, 'paid after the order was canceled');
  END IF;

  UPDATE orders SET
    status                   = 'paid',
    paid_at                  = now(),
    canceled_at              = NULL,
    stripe_payment_intent_id = p_payload->>'payment_intent_id',
    email                    = coalesce(nullif(p_payload->>'email', ''), email),
    shipping_name            = p_payload->>'shipping_name',
    shipping_address         = p_payload->'shipping_address',
    tax_cents                = (p_payload->>'tax_cents')::integer,
    total_cents              = (p_payload->>'total_cents')::integer,
    needs_review             = v_review,
    review_reason            = CASE WHEN v_review THEN v_reason END
  WHERE id = p_order_id;

  UPDATE seller_orders so SET
    tax_cents              = s.tax_cents,
    stripe_fee_share_cents = s.stripe_fee_share_cents,
    transfer_amount_cents  = s.transfer_amount_cents,
    fulfillment_status     = s.fulfillment_status,
    ship_by                = s.ship_by,
    release_after          = s.release_after,
    transfer_status        = CASE WHEN v_review THEN 'frozen' ELSE 'held' END
  FROM jsonb_to_recordset(p_payload->'sellers') AS s(
    id uuid, tax_cents integer, stripe_fee_share_cents integer, transfer_amount_cents integer,
    fulfillment_status text, ship_by date, release_after timestamptz
  )
  WHERE so.id = s.id AND so.order_id = p_order_id;

  UPDATE order_items oi SET tax_cents = i.tax_cents
  FROM jsonb_to_recordset(coalesce(p_payload->'items', '[]'::jsonb)) AS i(id uuid, tax_cents integer)
  WHERE oi.id = i.id AND oi.order_id = p_order_id;

  IF v_order.stripe_checkout_session_id IS NOT NULL THEN
    PERFORM commit_reservation(v_order.stripe_checkout_session_id);
  END IF;

  INSERT INTO order_events (order_id, kind, detail, stripe_event_id)
  VALUES (p_order_id, 'paid',
          jsonb_build_object('total_cents', (p_payload->>'total_cents')::integer, 'tax_cents', (p_payload->>'tax_cents')::integer),
          p_payload->>'stripe_event_id');
  IF v_review THEN
    INSERT INTO order_events (order_id, kind, detail, stripe_event_id)
    VALUES (p_order_id, 'flagged', jsonb_build_object('reason', v_reason), p_payload->>'stripe_event_id');
  END IF;
  RETURN true;
END
$$;

-- The session expired (or checkout gave up on it): end the holds and cancel
-- the order if it is still pending. True when this call canceled it.
CREATE OR REPLACE FUNCTION cancel_pending_order(p_session text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order orders%ROWTYPE;
BEGIN
  PERFORM release_reservation(p_session);
  SELECT * INTO v_order FROM orders WHERE stripe_checkout_session_id = p_session FOR UPDATE;
  IF NOT FOUND OR v_order.status <> 'pending' THEN
    RETURN false;
  END IF;
  UPDATE orders SET status = 'canceled', canceled_at = now() WHERE id = v_order.id;
  UPDATE seller_orders SET fulfillment_status = 'canceled' WHERE order_id = v_order.id;
  INSERT INTO order_events (order_id, kind) VALUES (v_order.id, 'canceled');
  RETURN true;
END
$$;

REVOKE ALL ON FUNCTION reserve_stock(text, jsonb, timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION commit_reservation(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION release_reservation(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION mark_order_paid(uuid, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION cancel_pending_order(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION order_events_append_only() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION reserve_stock(text, jsonb, timestamptz) TO service_role;
GRANT EXECUTE ON FUNCTION commit_reservation(text) TO service_role;
GRANT EXECUTE ON FUNCTION release_reservation(text) TO service_role;
GRANT EXECUTE ON FUNCTION mark_order_paid(uuid, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION cancel_pending_order(text) TO service_role;
