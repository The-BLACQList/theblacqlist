// =============================================================================
// Migration test: 20270105000000_shop_sweep_privacy.sql
// =============================================================================
// Shop sweep, abuse and privacy. What this pins:
//
//   * M8: the seller reads the shopper's name and address while there is
//     something to ship, or a part shipped or delivered in the last 30 days.
//     A canceled part, an older one, a stranger and anon get nothing.
//   * The product-files bucket refuses uploads over 200 MB.
//   * Running it twice is safe.
//
// Skipped when no local Postgres is reachable (DB_REACHABLE). These tests CREATE
// and DROP databases. The harness must never point at staging or production.
// =============================================================================

import { describe, it, expect } from 'vitest'
import path from 'node:path'
import { DB_REACHABLE, MIGRATIONS_DIR, applyFile, exec, query, raises, withScratchDb } from './helpers'
import { FIXTURE, GRANTS, GROWTH_PAGE, OWNER, SEED, STRANGER, as } from './catalogFixture'

const CATALOG = path.join(MIGRATIONS_DIR, '20261222000000_marketplace_catalog.sql')
const ORDERS = path.join(MIGRATIONS_DIR, '20261227000000_orders.sql')
const FULFILMENT = path.join(MIGRATIONS_DIR, '20261228000000_fulfilment.sql')
const PROTECTION = path.join(MIGRATIONS_DIR, '20261229000000_buyer_protection.sql')
const DISPUTE_LOST = path.join(MIGRATIONS_DIR, '20270103000000_dispute_lost_cancel.sql')
const MONEY = path.join(MIGRATIONS_DIR, '20270104000000_shop_sweep_money.sql')
const MIGRATION = path.join(MIGRATIONS_DIR, '20270105000000_shop_sweep_privacy.sql')

const BUYER = '22222222-2222-4222-8222-222222222222'
const ORDER = 'd0000000-0000-4000-8000-000000000001'
const PART = 'd1000000-0000-4000-8000-000000000001'

// Supabase's storage.buckets, the columns this chain touches.
const STORAGE = `
  CREATE SCHEMA IF NOT EXISTS storage;
  CREATE TABLE IF NOT EXISTS storage.buckets (
    id text PRIMARY KEY, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]
  );
`

const SUPABASE_DEFAULTS = `
  DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role; END IF;
  END $$;
  GRANT USAGE ON SCHEMA public TO service_role;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;
  INSERT INTO profiles VALUES ('${BUYER}');
`

// A paid order with one physical line from the Growth page (OWNER's).
const PAID_ORDER = `
  INSERT INTO orders (id, public_ref, profile_id, email, transfer_group, items_cents, shipping_cents, tax_cents,
                      total_cents, terms_version, status, paid_at, shipping_name, shipping_address)
  VALUES ('${ORDER}', 'BQ-7K3M9QX4', '${BUYER}', 'buyer@example.com', '${ORDER}', 2000, 500, 140,
          2640, '2026-12-11', 'paid', now(), 'Ada Shopper', '{"line1":"1 Main St","city":"Atlanta"}');
  INSERT INTO seller_orders (id, order_id, listing_id, items_cents, shipping_cents, tax_cents, fee_bps, fee_cents,
                             stripe_fee_share_cents, transfer_amount_cents, ship_by)
  VALUES ('${PART}', '${ORDER}', '${GROWTH_PAGE}', 2000, 500, 140, 800, 200, 80, 2220, '2026-12-16');
  INSERT INTO order_items (order_id, seller_order_id, variant_id, product_id, title, unit_price_cents, quantity, product_kind)
  SELECT '${ORDER}', '${PART}', v.id, v.product_id, 'sellable', 2000, 1, 'physical'
  FROM product_variants v JOIN marketplace_products p ON p.id = v.product_id
  WHERE p.name = 'sellable' ORDER BY v.position LIMIT 1;
`

async function withMigrated(name: string, fn: (url: string) => void | Promise<void>): Promise<void> {
  await withScratchDb(name, async (url) => {
    exec(url, STORAGE)
    exec(url, FIXTURE)
    applyFile(url, CATALOG)
    exec(url, GRANTS)
    exec(url, SEED)
    exec(url, SUPABASE_DEFAULTS)
    applyFile(url, ORDERS)
    applyFile(url, FULFILMENT)
    applyFile(url, PROTECTION)
    applyFile(url, DISPUTE_LOST)
    applyFile(url, MONEY)
    applyFile(url, MIGRATION)
    applyFile(url, MIGRATION)
    exec(url, PAID_ORDER)
    await fn(url)
  })
}

const shipTo = (url: string, uid: string) =>
  exec(url, as('authenticated', `SELECT count(*) FROM seller_order_ship_to('${PART}');`, uid)).trim().split('\n').pop()
const setPart = (url: string, set: string) => exec(url, `UPDATE seller_orders SET ${set} WHERE id = '${PART}';`)

describe.skipIf(!DB_REACHABLE)('migration 20270105000000_shop_sweep_privacy', () => {
  it('shows the ship-to while there is something to ship, then for 30 days', async () => {
    await withMigrated('sweep_priv_ship_to', (url) => {
      expect(shipTo(url, OWNER)).toBe('1') // to ship
      expect(shipTo(url, STRANGER)).toBe('0')
      expect(raises(url, as('anon', `SELECT * FROM seller_order_ship_to('${PART}')`))).toBe(true)

      setPart(url, `fulfillment_status = 'shipped', shipped_at = now() - interval '5 days'`)
      expect(shipTo(url, OWNER)).toBe('1')
      setPart(url, `shipped_at = now() - interval '40 days'`)
      expect(shipTo(url, OWNER)).toBe('0')

      // Delivered: 30 days from the later of shipped and delivered.
      setPart(url, `fulfillment_status = 'delivered', delivered_at = now() - interval '3 days'`)
      expect(shipTo(url, OWNER)).toBe('1')
      setPart(url, `delivered_at = now() - interval '31 days'`)
      expect(shipTo(url, OWNER)).toBe('0')

      // Canceled: never, whatever the dates say.
      setPart(url, `fulfillment_status = 'canceled', shipped_at = NULL, delivered_at = NULL`)
      expect(shipTo(url, OWNER)).toBe('0')
    })
  })

  it('caps the product-files bucket at 200 MB and keeps the grants', async () => {
    await withMigrated('sweep_priv_bucket', (url) => {
      const [b] = query<{ limit: string }>(url, `SELECT file_size_limit::text AS limit FROM storage.buckets WHERE id = 'product-files'`)
      expect(b?.limit).toBe('209715200')
      const [s] = query<Record<string, boolean>>(url,
        `SELECT has_function_privilege('anon', 'seller_order_ship_to(uuid)', 'EXECUTE') AS anon,
                has_function_privilege('authenticated', 'seller_order_ship_to(uuid)', 'EXECUTE') AS authed`)
      expect(s).toEqual({ anon: false, authed: true })
    })
  })

  it('runs without a storage schema', async () => {
    await withScratchDb('sweep_priv_nostorage', (url) => {
      exec(url, FIXTURE)
      applyFile(url, CATALOG)
      exec(url, GRANTS)
      exec(url, SEED)
      exec(url, SUPABASE_DEFAULTS)
      applyFile(url, ORDERS)
      applyFile(url, FULFILMENT)
      expect(() => applyFile(url, MIGRATION)).not.toThrow()
    })
  })
})
