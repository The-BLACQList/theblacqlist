-- =============================================================================
-- Rehearsal finding F1 (ticket 229): a lost card dispute closes an unshipped part.
-- =============================================================================
-- When a dispute is lost, the bank has already given the shopper the money
-- back. A part the dispute refunded in full that has not shipped is now
-- canceled by cancel_seller_order with reason 'dispute_lost', so the seller's
-- Mark Shipped and Set a New Ship Date forms close and the stock comes back.
-- Before this the part stayed to_ship with the forms live.
--
-- cancel_reason gains 'dispute_lost'. Nothing else changes: the function
-- already takes any reason, and only 'auto_late' counts as a late order.
--
-- GATE-DATA: staging with this fix; production at the Shop go-live.
-- Idempotent: safe to run twice.
--
-- DOWN (tested in tests/migrations/dispute-lost-cancel.test.ts):
--   UPDATE seller_orders SET cancel_reason = 'admin' WHERE cancel_reason = 'dispute_lost';
--   ALTER TABLE seller_orders DROP CONSTRAINT IF EXISTS so_cancel_reason;
--   ALTER TABLE seller_orders ADD CONSTRAINT so_cancel_reason CHECK (cancel_reason IS NULL OR cancel_reason IN ('auto_late', 'buyer_delay', 'admin', 'buyer_request'));
-- =============================================================================

ALTER TABLE seller_orders DROP CONSTRAINT IF EXISTS so_cancel_reason;
ALTER TABLE seller_orders ADD CONSTRAINT so_cancel_reason
  CHECK (cancel_reason IS NULL OR cancel_reason IN ('auto_late', 'buyer_delay', 'admin', 'buyer_request', 'dispute_lost'));
