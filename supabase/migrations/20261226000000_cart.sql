-- =============================================================================
-- Ticket 225: cart (one cart, many shops)
-- =============================================================================
-- A signed-in shopper has one cart. Each line is a variant and a quantity,
-- with "Save for Later" kept on the same row so moving it back is one flag.
-- A signed-out shopper's cart lives in localStorage and merges into this one
-- at sign-in (lib/marketplace/cart/merge.ts).
--
--   * carts: one per profile (unique). profile_id is nullable so a guest
--     cart can be added later without a schema change; v1 never writes one.
--     Deleting the account deletes the cart (profiles cascades from
--     auth.users, and this cascades from profiles).
--   * cart_items: quantity 1 to 20, unique on (cart_id, variant_id), at most
--     50 lines a cart (trigger). A variant that is deleted takes its lines
--     with it; one that stops being sellable stays until the next read,
--     which drops it and tells the shopper (getCart.ts).
--
-- RLS: the owner reads and writes their own cart and its lines, nobody
-- else does. anon gets nothing.
--
-- Release: GATE-DATA. Staging (fmbohsloskqbmlwbzpjm) only, from the
-- staging/shop branch. Production waits for the founder.
--
-- Idempotent: safe to run twice.
--
-- DOWN (tested in tests/migrations/cart.test.ts). Run the lines below, each
-- starting "--   ":
--   DROP TABLE IF EXISTS cart_items;
--   DROP TABLE IF EXISTS carts;
--   DROP FUNCTION IF EXISTS cart_items_line_cap();
-- =============================================================================

CREATE TABLE IF NOT EXISTS carts (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid        UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS cart_items (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  cart_id         uuid        NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
  variant_id      uuid        NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
  quantity        integer     NOT NULL,
  saved_for_later boolean     NOT NULL DEFAULT false,
  added_at        timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT cart_items_quantity CHECK (quantity BETWEEN 1 AND 20),
  CONSTRAINT cart_items_one_line UNIQUE (cart_id, variant_id)
);

CREATE INDEX IF NOT EXISTS cart_items_variant_idx ON cart_items (variant_id);

DROP TRIGGER IF EXISTS carts_updated_at ON carts;
CREATE TRIGGER carts_updated_at
  BEFORE UPDATE ON carts
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS cart_items_updated_at ON cart_items;
CREATE TRIGGER cart_items_updated_at
  BEFORE UPDATE ON cart_items
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- At most 50 lines a cart, saved lines included.
CREATE OR REPLACE FUNCTION cart_items_line_cap()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF (SELECT count(*) FROM cart_items WHERE cart_id = NEW.cart_id) >= 50 THEN
    RAISE EXCEPTION 'cart_line_cap' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS cart_items_line_cap ON cart_items;
CREATE TRIGGER cart_items_line_cap
  BEFORE INSERT ON cart_items
  FOR EACH ROW EXECUTE FUNCTION cart_items_line_cap();

ALTER TABLE carts ENABLE ROW LEVEL SECURITY;
ALTER TABLE cart_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "carts_owner" ON carts;
CREATE POLICY "carts_owner"
  ON carts FOR ALL
  TO authenticated
  USING (profile_id = auth.uid())
  WITH CHECK (profile_id = auth.uid());

DROP POLICY IF EXISTS "cart_items_owner" ON cart_items;
CREATE POLICY "cart_items_owner"
  ON cart_items FOR ALL
  TO authenticated
  USING (EXISTS (SELECT 1 FROM carts c WHERE c.id = cart_items.cart_id AND c.profile_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM carts c WHERE c.id = cart_items.cart_id AND c.profile_id = auth.uid()));

REVOKE ALL ON carts, cart_items FROM anon;
