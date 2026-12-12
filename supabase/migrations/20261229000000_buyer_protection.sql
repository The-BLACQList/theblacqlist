-- =============================================================================
-- Ticket 228: refunds and recovery, downloads, buyer cases and disputes
-- =============================================================================
-- Tables:
--   * refunds: every refund of a shop's part, and what the seller repays.
--     One row per refund, keyed by request_key so a retried click, a cron
--     re-run or a redelivered webhook never refunds twice. The money columns
--     follow fees-and-payouts.md §7: the seller repays goods_cents (items and
--     shipping refunded; BLACQList keeps its fee). That repayment is made of
--       reduced_cents   taken off the part's transfer before it went out,
--       reversed_cents  pulled back from a transfer already paid, and
--       owed_cents      still to come, offset against the seller's next
--                       transfers (recovered_cents so far).
--     Tax is refunded from what BLACQList holds and is never the seller's.
--     seller_pays false is "our error": BLACQList bears it, nothing is owed.
--     A dispute loss is a refunds row too (source 'dispute', no Stripe
--     refund), so recovery has one path.
--   * download_grants: one per digital order line. files is the list of the
--     product's files at payment, so a later edit or delete of the product
--     never changes what was bought. 5 downloads, then support resets it.
--   * order_cases: a shopper's case on one shop's part (returns policy §3).
--     One open case per part. respond_by is 3 business days out.
--   * order_disputes: a chargeback on an order (charge.dispute.*).
--   * order_dispute_notes: each seller's evidence for a dispute.
--
-- seller_orders gains offset_cents and offset_applied_at (what earlier debts
-- took from this part's transfer) and cancel_reason gains 'buyer_request'.
-- moderation_queue.queue_type gains 'order_case'.
--
-- Functions (SECURITY DEFINER, search_path fixed, service_role only):
--   * begin_refund: checks what is left to refund on the part (per line for
--     a by-item refund) and inserts the pending row. The same request_key
--     returns the same row; a failed row is reopened.
--   * finish_refund: after Stripe. Marks the row succeeded once, takes the
--     seller's share off an unpaid transfer, records what is still owed,
--     adds to the part's refunded_cents and moves the order's status.
--   * fail_refund: Stripe said no; the amount is free again.
--   * apply_seller_offset: before a transfer, takes the seller's open debts
--     (oldest first) off it, once per part. Returns the amount to send.
--   * mark_part_transferred: the transfer job's "paid". If a refund cut the
--     transfer while Stripe was sending the old amount, the extra sent is
--     moved from reduced to owed, so the seller still repays it.
--   * grant_downloads, use_download, reset_download_grant.
--   * open_order_case.
--
-- RLS: shoppers read their own refunds, grants and cases; sellers read those
-- on their own parts, and their own dispute notes. Writes go through the
-- service role. order_disputes is service role only.
--
-- Release: GATE-DATA. Staging (fmbohsloskqbmlwbzpjm) only, from the
-- staging/shop branch. Production waits for the founder.
--
-- Idempotent: safe to run twice.
--
-- DOWN (tested in tests/migrations/buyer-protection.test.ts). Run the lines
-- below, each starting "--   ":
--   DROP FUNCTION IF EXISTS open_order_case(uuid, text, text, text[], timestamptz);
--   DROP FUNCTION IF EXISTS reset_download_grant(uuid);
--   DROP FUNCTION IF EXISTS use_download(uuid);
--   DROP FUNCTION IF EXISTS grant_downloads(uuid);
--   DROP FUNCTION IF EXISTS mark_part_transferred(uuid, text, integer, timestamptz);
--   DROP FUNCTION IF EXISTS apply_seller_offset(uuid);
--   DROP FUNCTION IF EXISTS fail_refund(uuid, text);
--   DROP FUNCTION IF EXISTS finish_refund(uuid, text, text, integer);
--   DROP FUNCTION IF EXISTS begin_refund(uuid, text, text, text, jsonb, integer, integer, boolean, integer, uuid);
--   DROP TABLE IF EXISTS order_dispute_notes;
--   DROP TABLE IF EXISTS order_disputes;
--   DROP TABLE IF EXISTS order_cases;
--   DROP TABLE IF EXISTS download_grants;
--   DROP TABLE IF EXISTS refunds;
--   DELETE FROM moderation_queue WHERE queue_type = 'order_case';
--   ALTER TABLE moderation_queue DROP CONSTRAINT IF EXISTS moderation_queue_queue_type_check;
--   ALTER TABLE moderation_queue ADD CONSTRAINT moderation_queue_queue_type_check CHECK (queue_type IN ('claim', 'correction', 'review', 'flagged_listing', 'verification', 'new_submission', 'message_report', 'photo_report', 'review_report', 'product_review', 'listing_report'));
--   UPDATE seller_orders SET cancel_reason = 'admin' WHERE cancel_reason = 'buyer_request';
--   ALTER TABLE seller_orders DROP CONSTRAINT IF EXISTS so_cancel_reason;
--   ALTER TABLE seller_orders ADD CONSTRAINT so_cancel_reason CHECK (cancel_reason IS NULL OR cancel_reason IN ('auto_late', 'buyer_delay', 'admin'));
--   ALTER TABLE seller_orders DROP CONSTRAINT IF EXISTS so_offset;
--   ALTER TABLE seller_orders DROP COLUMN IF EXISTS offset_cents, DROP COLUMN IF EXISTS offset_applied_at;
-- =============================================================================

-- ─── 1. seller_orders ────────────────────────────────────────────────────────

ALTER TABLE seller_orders ADD COLUMN IF NOT EXISTS offset_cents      integer NOT NULL DEFAULT 0;
ALTER TABLE seller_orders ADD COLUMN IF NOT EXISTS offset_applied_at timestamptz;

ALTER TABLE seller_orders DROP CONSTRAINT IF EXISTS so_offset;
ALTER TABLE seller_orders ADD CONSTRAINT so_offset CHECK (offset_cents >= 0);

ALTER TABLE seller_orders DROP CONSTRAINT IF EXISTS so_cancel_reason;
ALTER TABLE seller_orders ADD CONSTRAINT so_cancel_reason
  CHECK (cancel_reason IS NULL OR cancel_reason IN ('auto_late', 'buyer_delay', 'admin', 'buyer_request'));

-- ─── 2. refunds ──────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS refunds (
  id                    uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_order_id       uuid        NOT NULL REFERENCES seller_orders(id) ON DELETE CASCADE,
  order_id              uuid        NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  request_key           text        NOT NULL UNIQUE,
  source                text        NOT NULL,
  reason                text,
  -- [{ "order_item_id": "...", "quantity": 1 }] for a by-item refund.
  items                 jsonb       NOT NULL DEFAULT '[]'::jsonb,
  goods_cents           integer     NOT NULL,
  tax_cents             integer     NOT NULL DEFAULT 0,
  amount_cents          integer     NOT NULL,
  seller_pays           boolean     NOT NULL DEFAULT true,
  -- A lost dispute's fee share, owed on top of the goods.
  dispute_fee_cents     integer     NOT NULL DEFAULT 0,
  status                text        NOT NULL DEFAULT 'pending',
  stripe_refund_id      text,
  transfer_reversal_id  text,
  reduced_cents         integer     NOT NULL DEFAULT 0,
  reversed_cents        integer     NOT NULL DEFAULT 0,
  owed_cents            integer     NOT NULL DEFAULT 0,
  recovered_cents       integer     NOT NULL DEFAULT 0,
  recovered_from_seller boolean     GENERATED ALWAYS AS (status = 'succeeded' AND recovered_cents >= owed_cents) STORED,
  error                 text,
  created_by            uuid        REFERENCES profiles(id) ON DELETE SET NULL,
  created_at            timestamptz NOT NULL DEFAULT now(),
  finished_at           timestamptz,

  CONSTRAINT rf_source  CHECK (source IN ('seller', 'admin', 'auto_late', 'buyer_delay', 'buyer_request', 'buyer_digital', 'case', 'dispute')),
  CONSTRAINT rf_status  CHECK (status IN ('pending', 'succeeded', 'failed')),
  CONSTRAINT rf_amounts CHECK (
    goods_cents >= 0 AND tax_cents >= 0 AND amount_cents = goods_cents + tax_cents AND amount_cents > 0
    AND dispute_fee_cents >= 0 AND reduced_cents >= 0 AND reversed_cents >= 0
    AND owed_cents >= 0 AND recovered_cents >= 0 AND recovered_cents <= owed_cents
  ),
  CONSTRAINT rf_items   CHECK (jsonb_typeof(items) = 'array'),
  CONSTRAINT rf_reason  CHECK (reason IS NULL OR char_length(reason) <= 500)
);

CREATE INDEX IF NOT EXISTS refunds_part_idx ON refunds (seller_order_id, created_at);
CREATE INDEX IF NOT EXISTS refunds_order_idx ON refunds (order_id, created_at);
-- The open debts the transfer job offsets.
CREATE INDEX IF NOT EXISTS refunds_owed_idx ON refunds (created_at)
  WHERE status = 'succeeded' AND owed_cents > recovered_cents;

-- ─── 3. download_grants ──────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS download_grants (
  id                uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  order_item_id     uuid        NOT NULL UNIQUE REFERENCES order_items(id) ON DELETE CASCADE,
  order_id          uuid        NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  seller_order_id   uuid        NOT NULL REFERENCES seller_orders(id) ON DELETE CASCADE,
  -- [{ "id", "storage_path", "filename", "mime", "bytes" }] at payment.
  files             jsonb       NOT NULL DEFAULT '[]'::jsonb,
  max_downloads     integer     NOT NULL DEFAULT 5,
  download_count    integer     NOT NULL DEFAULT 0,
  first_download_at timestamptz,
  last_download_at  timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT dg_counts CHECK (max_downloads BETWEEN 1 AND 50 AND download_count >= 0),
  CONSTRAINT dg_files  CHECK (jsonb_typeof(files) = 'array')
);

CREATE INDEX IF NOT EXISTS download_grants_order_idx ON download_grants (order_id);
CREATE INDEX IF NOT EXISTS download_grants_part_idx ON download_grants (seller_order_id);

DROP TRIGGER IF EXISTS download_grants_updated_at ON download_grants;
CREATE TRIGGER download_grants_updated_at
  BEFORE UPDATE ON download_grants
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ─── 4. order_cases ──────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS order_cases (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_order_id uuid        NOT NULL REFERENCES seller_orders(id) ON DELETE CASCADE,
  order_id        uuid        NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  kind            text        NOT NULL,
  status          text        NOT NULL DEFAULT 'open',
  buyer_note      text        NOT NULL,
  buyer_photos    text[]      NOT NULL DEFAULT '{}',
  seller_note     text,
  respond_by      timestamptz NOT NULL,
  responded_at    timestamptz,
  escalated_at    timestamptz,
  decided_by      uuid        REFERENCES profiles(id) ON DELETE SET NULL,
  decision_note   text,
  refund_id       uuid        REFERENCES refunds(id) ON DELETE SET NULL,
  resolved_at     timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT oc_kind     CHECK (kind IN ('not_received', 'not_as_described', 'cancel_request')),
  CONSTRAINT oc_status   CHECK (status IN ('open', 'seller_responded', 'resolved_refund', 'resolved_no_refund')),
  CONSTRAINT oc_notes    CHECK (
    char_length(buyer_note) BETWEEN 1 AND 2000
    AND (seller_note IS NULL OR char_length(seller_note) <= 2000)
    AND (decision_note IS NULL OR char_length(decision_note) <= 2000)
  ),
  CONSTRAINT oc_photos   CHECK (cardinality(buyer_photos) <= 3),
  CONSTRAINT oc_resolved CHECK ((status IN ('resolved_refund', 'resolved_no_refund')) = (resolved_at IS NOT NULL))
);

-- One open case per part.
CREATE UNIQUE INDEX IF NOT EXISTS order_cases_one_open ON order_cases (seller_order_id)
  WHERE status IN ('open', 'seller_responded');
CREATE INDEX IF NOT EXISTS order_cases_order_idx ON order_cases (order_id, created_at);
CREATE INDEX IF NOT EXISTS order_cases_due_idx ON order_cases (respond_by) WHERE status = 'open' AND escalated_at IS NULL;

DROP TRIGGER IF EXISTS order_cases_updated_at ON order_cases;
CREATE TRIGGER order_cases_updated_at
  BEFORE UPDATE ON order_cases
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ─── 5. order_disputes and the sellers' evidence ─────────────────────────────

CREATE TABLE IF NOT EXISTS order_disputes (
  id                    uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  stripe_dispute_id     text        NOT NULL UNIQUE,
  order_id              uuid        NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  charge_id             text,
  amount_cents          integer     NOT NULL,
  fee_cents             integer     NOT NULL DEFAULT 0,
  reason                text,
  -- Stripe's own status: warning_needs_response, needs_response,
  -- under_review, won, lost, and the rest.
  status                text        NOT NULL,
  evidence_due_by       timestamptz,
  evidence_submitted_at timestamptz,
  outcome               text,
  recovered_at          timestamptz,
  opened_at             timestamptz NOT NULL DEFAULT now(),
  closed_at             timestamptz,
  updated_at            timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT od_amounts CHECK (amount_cents >= 0 AND fee_cents >= 0),
  CONSTRAINT od_outcome CHECK (outcome IS NULL OR outcome IN ('won', 'lost')),
  CONSTRAINT od_status  CHECK (status ~ '^[a-z_]{1,40}$')
);

CREATE INDEX IF NOT EXISTS order_disputes_order_idx ON order_disputes (order_id);
CREATE INDEX IF NOT EXISTS order_disputes_open_idx ON order_disputes (opened_at) WHERE closed_at IS NULL;

DROP TRIGGER IF EXISTS order_disputes_updated_at ON order_disputes;
CREATE TRIGGER order_disputes_updated_at
  BEFORE UPDATE ON order_disputes
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TABLE IF NOT EXISTS order_dispute_notes (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  dispute_id  uuid        NOT NULL REFERENCES order_disputes(id) ON DELETE CASCADE,
  listing_id  uuid        NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  note        text        NOT NULL,
  photos      text[]      NOT NULL DEFAULT '{}',
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT odn_one    UNIQUE (dispute_id, listing_id),
  CONSTRAINT odn_note   CHECK (char_length(note) BETWEEN 1 AND 2000),
  CONSTRAINT odn_photos CHECK (cardinality(photos) <= 3)
);

DROP TRIGGER IF EXISTS order_dispute_notes_updated_at ON order_dispute_notes;
CREATE TRIGGER order_dispute_notes_updated_at
  BEFORE UPDATE ON order_dispute_notes
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ─── 6. The admin queue ──────────────────────────────────────────────────────

ALTER TABLE moderation_queue DROP CONSTRAINT IF EXISTS moderation_queue_queue_type_check;
ALTER TABLE moderation_queue ADD CONSTRAINT moderation_queue_queue_type_check
  CHECK (queue_type IN (
    'claim',
    'correction',
    'review',
    'flagged_listing',
    'verification',
    'new_submission',
    'message_report',
    'photo_report',
    'review_report',
    'product_review',
    'listing_report',
    'order_case'
  ));

-- ─── 7. RLS ──────────────────────────────────────────────────────────────────

ALTER TABLE refunds             ENABLE ROW LEVEL SECURITY;
ALTER TABLE download_grants     ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_cases         ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_disputes      ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_dispute_notes ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON refunds, download_grants, order_cases, order_disputes, order_dispute_notes FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON refunds, download_grants, order_cases, order_disputes, order_dispute_notes FROM authenticated;
REVOKE ALL ON order_disputes FROM authenticated;

DROP POLICY IF EXISTS "refunds_party_read" ON refunds;
CREATE POLICY "refunds_party_read" ON refunds FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM orders o WHERE o.id = refunds.order_id AND o.profile_id = auth.uid())
    OR EXISTS (
      SELECT 1 FROM seller_orders so JOIN listings l ON l.id = so.listing_id
      WHERE so.id = refunds.seller_order_id AND l.owner_user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "download_grants_buyer_read" ON download_grants;
CREATE POLICY "download_grants_buyer_read" ON download_grants FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM orders o WHERE o.id = download_grants.order_id AND o.profile_id = auth.uid()));

DROP POLICY IF EXISTS "order_cases_party_read" ON order_cases;
CREATE POLICY "order_cases_party_read" ON order_cases FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM orders o WHERE o.id = order_cases.order_id AND o.profile_id = auth.uid())
    OR EXISTS (
      SELECT 1 FROM seller_orders so JOIN listings l ON l.id = so.listing_id
      WHERE so.id = order_cases.seller_order_id AND l.owner_user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "order_dispute_notes_seller_read" ON order_dispute_notes;
CREATE POLICY "order_dispute_notes_seller_read" ON order_dispute_notes FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM listings l WHERE l.id = order_dispute_notes.listing_id AND l.owner_user_id = auth.uid()));

-- ─── 8. Refunds ──────────────────────────────────────────────────────────────

-- Reserve a refund on one shop's part. Returns the refunds row id. Raises
-- 'refund_exceeds_part' when the part has less left than asked, and
-- 'refund_not_allowed' when the order isn't one whose money we hold.
CREATE OR REPLACE FUNCTION begin_refund(
  p_seller_order_id uuid,
  p_request_key     text,
  p_source          text,
  p_reason          text,
  p_items           jsonb,
  p_goods_cents     integer,
  p_tax_cents       integer,
  p_seller_pays     boolean,
  p_dispute_fee     integer,
  p_created_by      uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order_id uuid;
  v_status   text;
  v_part     seller_orders%ROWTYPE;
  v_existing refunds%ROWTYPE;
  v_goods    integer;
  v_tax      integer;
  v_line     record;
  v_id       uuid;
BEGIN
  IF p_request_key IS NULL OR btrim(p_request_key) = '' THEN
    RAISE EXCEPTION 'begin_refund: request key is required';
  END IF;
  IF coalesce(p_goods_cents, 0) < 0 OR coalesce(p_tax_cents, 0) < 0
     OR coalesce(p_goods_cents, 0) + coalesce(p_tax_cents, 0) <= 0 THEN
    RAISE EXCEPTION 'begin_refund: amount must be positive';
  END IF;

  -- Same lock order as cancel_seller_order: the order, then the part.
  SELECT order_id INTO v_order_id FROM seller_orders WHERE id = p_seller_order_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'refund_not_allowed' USING DETAIL = 'no such part';
  END IF;
  SELECT status INTO v_status FROM orders WHERE id = v_order_id FOR UPDATE;
  SELECT * INTO v_part FROM seller_orders WHERE id = p_seller_order_id FOR UPDATE;

  SELECT * INTO v_existing FROM refunds WHERE request_key = p_request_key FOR UPDATE;
  IF FOUND THEN
    IF v_existing.seller_order_id <> p_seller_order_id THEN
      RAISE EXCEPTION 'begin_refund: request key % belongs to another part', p_request_key;
    END IF;
    IF v_existing.status <> 'failed' THEN
      RETURN v_existing.id;
    END IF;
  END IF;

  IF v_status NOT IN ('paid', 'partially_refunded') THEN
    RAISE EXCEPTION 'refund_not_allowed' USING DETAIL = v_status;
  END IF;

  -- What is already refunded or on its way, not counting a failed try.
  SELECT coalesce(sum(goods_cents), 0), coalesce(sum(tax_cents), 0) INTO v_goods, v_tax
  FROM refunds
  WHERE seller_order_id = p_seller_order_id AND status <> 'failed' AND request_key <> p_request_key;

  -- refunded_cents also counts refunds made before this table (227's cancels).
  IF v_goods + p_goods_cents > v_part.items_cents + v_part.shipping_cents
     OR v_tax + p_tax_cents > v_part.tax_cents
     OR v_part.refunded_cents + p_goods_cents + p_tax_cents > v_part.items_cents + v_part.shipping_cents + v_part.tax_cents THEN
    RAISE EXCEPTION 'refund_exceeds_part'
      USING DETAIL = format('left: goods %s, tax %s', v_part.items_cents + v_part.shipping_cents - v_goods, v_part.tax_cents - v_tax);
  END IF;

  -- A by-item refund: each line on this part, never more than was bought.
  FOR v_line IN
    SELECT (l->>'order_item_id')::uuid AS item_id, sum((l->>'quantity')::integer) AS n
    FROM jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) l
    GROUP BY 1
  LOOP
    IF v_line.n IS NULL OR v_line.n < 1 OR NOT EXISTS (
      SELECT 1 FROM order_items oi
      WHERE oi.id = v_line.item_id AND oi.seller_order_id = p_seller_order_id
        AND oi.quantity >= v_line.n + coalesce((
          SELECT sum((x->>'quantity')::integer)
          FROM refunds r, jsonb_array_elements(r.items) x
          WHERE r.seller_order_id = p_seller_order_id AND r.status <> 'failed'
            AND r.request_key <> p_request_key
            AND (x->>'order_item_id')::uuid = v_line.item_id
        ), 0)
    ) THEN
      RAISE EXCEPTION 'refund_exceeds_part' USING DETAIL = format('item %s', v_line.item_id);
    END IF;
  END LOOP;

  IF v_existing.id IS NOT NULL THEN
    UPDATE refunds SET
      status = 'pending', error = NULL, source = p_source, reason = p_reason,
      items = coalesce(p_items, '[]'::jsonb), goods_cents = p_goods_cents, tax_cents = p_tax_cents,
      amount_cents = p_goods_cents + p_tax_cents, seller_pays = coalesce(p_seller_pays, true),
      dispute_fee_cents = coalesce(p_dispute_fee, 0), created_by = p_created_by
    WHERE id = v_existing.id;
    RETURN v_existing.id;
  END IF;

  INSERT INTO refunds (seller_order_id, order_id, request_key, source, reason, items, goods_cents, tax_cents,
                       amount_cents, seller_pays, dispute_fee_cents, created_by)
  VALUES (p_seller_order_id, v_order_id, p_request_key, p_source, p_reason, coalesce(p_items, '[]'::jsonb),
          p_goods_cents, p_tax_cents, p_goods_cents + p_tax_cents, coalesce(p_seller_pays, true),
          coalesce(p_dispute_fee, 0), p_created_by)
  RETURNING id INTO v_id;
  RETURN v_id;
END
$$;

-- After Stripe refunded (or, for a dispute, after the bank took the money).
-- p_reversed_cents is what a transfer reversal pulled back (0 if none).
-- Returns { changed, reduced_cents, owed_cents, order_status }.
CREATE OR REPLACE FUNCTION finish_refund(
  p_refund_id        uuid,
  p_stripe_refund_id text,
  p_reversal_id      text,
  p_reversed_cents   integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_refund   refunds%ROWTYPE;
  v_part     seller_orders%ROWTYPE;
  v_reversed integer := greatest(coalesce(p_reversed_cents, 0), 0);
  v_reduced  integer := 0;
  v_owed     integer := 0;
  v_full     boolean;
  v_open     integer;
  v_status   text;
BEGIN
  SELECT * INTO v_refund FROM refunds WHERE id = p_refund_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'finish_refund: no refund %', p_refund_id;
  END IF;
  PERFORM 1 FROM orders WHERE id = v_refund.order_id FOR UPDATE;
  SELECT * INTO v_part FROM seller_orders WHERE id = v_refund.seller_order_id FOR UPDATE;
  SELECT * INTO v_refund FROM refunds WHERE id = p_refund_id FOR UPDATE;
  IF v_refund.status = 'succeeded' THEN
    RETURN jsonb_build_object('changed', false, 'reduced_cents', v_refund.reduced_cents,
                              'owed_cents', v_refund.owed_cents);
  END IF;

  IF v_refund.seller_pays THEN
    v_reversed := least(v_reversed, v_refund.goods_cents);
    -- Not paid out yet: the seller's share comes off the transfer.
    IF v_part.transfer_status IN ('held', 'eligible', 'frozen') THEN
      v_reduced := least(v_refund.goods_cents - v_reversed, v_part.transfer_amount_cents);
    END IF;
    v_owed := v_refund.goods_cents - v_reversed - v_reduced + v_refund.dispute_fee_cents;
  ELSE
    v_reversed := 0;
  END IF;

  UPDATE refunds SET
    status               = 'succeeded',
    stripe_refund_id     = NULLIF(p_stripe_refund_id, ''),
    transfer_reversal_id = NULLIF(p_reversal_id, ''),
    reversed_cents       = v_reversed,
    reduced_cents        = v_reduced,
    owed_cents           = v_owed,
    error                = NULL,
    finished_at          = now()
  WHERE id = p_refund_id;

  v_full := v_part.refunded_cents + v_refund.amount_cents >= v_part.items_cents + v_part.shipping_cents + v_part.tax_cents;
  UPDATE seller_orders SET
    refunded_cents        = refunded_cents + v_refund.amount_cents,
    transfer_amount_cents = transfer_amount_cents - v_reduced,
    -- Fully refunded at the seller's cost and never paid: nothing goes out.
    -- On our error (seller_pays false) the seller is still paid.
    transfer_status       = CASE WHEN v_full AND v_refund.seller_pays AND transfer_status IN ('held', 'eligible', 'frozen')
                                 THEN 'canceled' ELSE transfer_status END,
    transfer_retry_at     = CASE WHEN v_full AND v_refund.seller_pays THEN NULL ELSE transfer_retry_at END
  WHERE id = v_part.id;

  -- refunded when every part is canceled or refunded in full.
  SELECT count(*) INTO v_open FROM seller_orders
  WHERE order_id = v_refund.order_id
    AND fulfillment_status <> 'canceled'
    AND refunded_cents < items_cents + shipping_cents + tax_cents;
  UPDATE orders SET status = CASE WHEN v_open = 0 THEN 'refunded' ELSE 'partially_refunded' END
  WHERE id = v_refund.order_id AND status IN ('paid', 'partially_refunded')
  RETURNING status INTO v_status;

  INSERT INTO order_events (order_id, seller_order_id, kind, detail)
  VALUES (v_refund.order_id, v_part.id, 'refunded', jsonb_build_object(
    'refund_id', p_refund_id, 'source', v_refund.source, 'amount_cents', v_refund.amount_cents,
    'goods_cents', v_refund.goods_cents, 'tax_cents', v_refund.tax_cents,
    'stripe_refund_id', NULLIF(p_stripe_refund_id, ''), 'reversal_id', NULLIF(p_reversal_id, ''),
    'reversed_cents', v_reversed, 'reduced_cents', v_reduced, 'owed_cents', v_owed));

  RETURN jsonb_build_object('changed', true, 'reduced_cents', v_reduced, 'owed_cents', v_owed,
                            'order_status', v_status);
END
$$;

CREATE OR REPLACE FUNCTION fail_refund(p_refund_id uuid, p_error text)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  WITH done AS (
    UPDATE refunds SET status = 'failed', error = left(p_error, 300), finished_at = now()
    WHERE id = p_refund_id AND status = 'pending'
    RETURNING 1
  )
  SELECT count(*) > 0 FROM done
$$;

-- ─── 9. Recovery: offsets and the transfer's paid mark ───────────────────────

-- Before a part's transfer goes out: take the seller's open debts off it,
-- oldest first, once per part. Returns the amount to send.
CREATE OR REPLACE FUNCTION apply_seller_offset(p_seller_order_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_part  seller_orders%ROWTYPE;
  v_left  integer;
  v_take  integer;
  v_total integer := 0;
  v_debt  record;
BEGIN
  SELECT * INTO v_part FROM seller_orders WHERE id = p_seller_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'apply_seller_offset: no part %', p_seller_order_id;
  END IF;
  IF v_part.offset_applied_at IS NOT NULL OR v_part.transfer_status NOT IN ('held', 'eligible') THEN
    RETURN v_part.transfer_amount_cents;
  END IF;

  v_left := v_part.transfer_amount_cents;
  FOR v_debt IN
    SELECT r.id, r.owed_cents - r.recovered_cents AS open
    FROM refunds r
    JOIN seller_orders so ON so.id = r.seller_order_id
    WHERE so.listing_id = v_part.listing_id
      AND r.status = 'succeeded'
      AND r.owed_cents > r.recovered_cents
    ORDER BY r.created_at, r.id
    FOR UPDATE OF r
  LOOP
    EXIT WHEN v_left <= 0;
    v_take := least(v_debt.open, v_left);
    UPDATE refunds SET recovered_cents = recovered_cents + v_take WHERE id = v_debt.id;
    v_left  := v_left - v_take;
    v_total := v_total + v_take;
  END LOOP;

  UPDATE seller_orders SET
    offset_cents          = v_total,
    offset_applied_at     = now(),
    transfer_amount_cents = v_left
  WHERE id = p_seller_order_id;

  IF v_total > 0 THEN
    INSERT INTO order_events (order_id, seller_order_id, kind, detail)
    VALUES (v_part.order_id, p_seller_order_id, 'offset', jsonb_build_object(
      'offset_cents', v_total, 'transfer_cents', v_left));
  END IF;
  RETURN v_left;
END
$$;

-- The transfer job's paid mark. Returns 'paid', or 'moved' when the part left
-- held/eligible while Stripe was paying (a person looks). When a refund cut
-- the transfer after the job read it, Stripe sent the old amount: the extra
-- moves from the newest refunds' reduced_cents to owed_cents.
CREATE OR REPLACE FUNCTION mark_part_transferred(
  p_seller_order_id uuid, p_transfer_id text, p_sent_cents integer, p_at timestamptz
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_part  seller_orders%ROWTYPE;
  v_extra integer;
  v_move  integer;
  v_r     record;
BEGIN
  SELECT * INTO v_part FROM seller_orders WHERE id = p_seller_order_id FOR UPDATE;
  IF NOT FOUND OR v_part.transfer_status NOT IN ('held', 'eligible') THEN
    RETURN 'moved';
  END IF;

  v_extra := greatest(coalesce(p_sent_cents, 0) - v_part.transfer_amount_cents, 0);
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
    END LOOP;
  END IF;

  UPDATE seller_orders SET
    transfer_status       = 'paid',
    transfer_id           = NULLIF(p_transfer_id, ''),
    transfer_amount_cents = greatest(coalesce(p_sent_cents, 0), transfer_amount_cents),
    transferred_at        = coalesce(p_at, now()),
    transfer_error        = NULL,
    transfer_retry_at     = NULL
  WHERE id = p_seller_order_id;
  RETURN 'paid';
END
$$;

-- ─── 10. Downloads ───────────────────────────────────────────────────────────

-- One grant per digital line of a paid order, with the product's files as
-- they are now. Safe to run twice. Returns the number of new grants.
CREATE OR REPLACE FUNCTION grant_downloads(p_order_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM orders WHERE id = p_order_id AND status IN ('paid', 'partially_refunded', 'refunded')) THEN
    RETURN 0;
  END IF;
  WITH added AS (
    INSERT INTO download_grants (order_item_id, order_id, seller_order_id, files)
    SELECT oi.id, oi.order_id, oi.seller_order_id, coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', f.id, 'storage_path', f.storage_path, 'filename', f.filename,
                                          'mime', f.mime, 'bytes', f.bytes) ORDER BY f.created_at, f.id)
      FROM product_files f
      WHERE f.product_id = oi.product_id AND f.scan_status <> 'flagged'
    ), '[]'::jsonb)
    FROM order_items oi
    WHERE oi.order_id = p_order_id AND oi.product_kind = 'digital'
    ON CONFLICT (order_item_id) DO NOTHING
    RETURNING 1
  )
  SELECT count(*) INTO v_count FROM added;
  RETURN v_count;
END
$$;

-- Count one download. Raises 'download_limit' past max_downloads. Returns the
-- new count.
CREATE OR REPLACE FUNCTION use_download(p_grant_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_grant download_grants%ROWTYPE;
BEGIN
  SELECT * INTO v_grant FROM download_grants WHERE id = p_grant_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'use_download: no grant %', p_grant_id;
  END IF;
  IF v_grant.download_count >= v_grant.max_downloads THEN
    RAISE EXCEPTION 'download_limit' USING ERRCODE = 'P0001';
  END IF;
  UPDATE download_grants SET
    download_count    = download_count + 1,
    first_download_at = coalesce(first_download_at, now()),
    last_download_at  = now()
  WHERE id = p_grant_id;
  IF v_grant.first_download_at IS NULL THEN
    INSERT INTO order_events (order_id, seller_order_id, kind, detail)
    VALUES (v_grant.order_id, v_grant.seller_order_id, 'first_download',
            jsonb_build_object('order_item_id', v_grant.order_item_id));
  END IF;
  RETURN v_grant.download_count + 1;
END
$$;

-- Support's reset after a fault (digital policy §2). first_download_at stays:
-- it still ends the change-of-mind refund.
CREATE OR REPLACE FUNCTION reset_download_grant(p_grant_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_grant download_grants%ROWTYPE;
BEGIN
  UPDATE download_grants SET download_count = 0 WHERE id = p_grant_id RETURNING * INTO v_grant;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO order_events (order_id, seller_order_id, kind, detail)
  VALUES (v_grant.order_id, v_grant.seller_order_id, 'download_reset',
          jsonb_build_object('order_item_id', v_grant.order_item_id));
  RETURN true;
END
$$;

-- ─── 11. Cases ───────────────────────────────────────────────────────────────

-- The app checks the window (lib/marketplace/orders/cases.ts) and who is
-- asking. This enforces the rest: a live order, one open case per part.
-- Returns the case id, or null when the part already has an open case.
CREATE OR REPLACE FUNCTION open_order_case(
  p_seller_order_id uuid, p_kind text, p_note text, p_photos text[], p_respond_by timestamptz
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_part   seller_orders%ROWTYPE;
  v_status text;
  v_id     uuid;
BEGIN
  SELECT * INTO v_part FROM seller_orders WHERE id = p_seller_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'open_order_case: no part %', p_seller_order_id;
  END IF;
  SELECT status INTO v_status FROM orders WHERE id = v_part.order_id;
  IF v_status NOT IN ('paid', 'partially_refunded') THEN
    RAISE EXCEPTION 'case_not_allowed' USING DETAIL = v_status;
  END IF;

  INSERT INTO order_cases (seller_order_id, order_id, kind, buyer_note, buyer_photos, respond_by)
  VALUES (p_seller_order_id, v_part.order_id, p_kind, p_note, coalesce(p_photos, '{}'), p_respond_by)
  ON CONFLICT (seller_order_id) WHERE status IN ('open', 'seller_responded') DO NOTHING
  RETURNING id INTO v_id;
  IF v_id IS NULL THEN
    RETURN NULL;
  END IF;

  INSERT INTO order_events (order_id, seller_order_id, kind, detail)
  VALUES (v_part.order_id, p_seller_order_id, 'case_opened', jsonb_build_object('case_id', v_id, 'kind', p_kind));
  RETURN v_id;
END
$$;

REVOKE ALL ON FUNCTION begin_refund(uuid, text, text, text, jsonb, integer, integer, boolean, integer, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION finish_refund(uuid, text, text, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION fail_refund(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION apply_seller_offset(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION mark_part_transferred(uuid, text, integer, timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION grant_downloads(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION use_download(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION reset_download_grant(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION open_order_case(uuid, text, text, text[], timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION begin_refund(uuid, text, text, text, jsonb, integer, integer, boolean, integer, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION finish_refund(uuid, text, text, integer) TO service_role;
GRANT EXECUTE ON FUNCTION fail_refund(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION apply_seller_offset(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION mark_part_transferred(uuid, text, integer, timestamptz) TO service_role;
GRANT EXECUTE ON FUNCTION grant_downloads(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION use_download(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION reset_download_grant(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION open_order_case(uuid, text, text, text[], timestamptz) TO service_role;
