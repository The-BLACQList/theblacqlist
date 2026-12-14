// =============================================================================
// Migration test: 20270106000000_file_scan.sql
// =============================================================================
// Digital files are scanned before buyers get them. What this pins:
//
//   * A digital product can be bought with a clean file. Not scanned or
//     flagged doesn't count.
//   * An order's download grant lists its product's clean files and no others.
//   * The scan columns land with their defaults, and running it twice is safe.
//
// Skipped when no local Postgres is reachable (DB_REACHABLE). These tests CREATE
// and DROP databases. The harness must never point at staging or production.
// =============================================================================

import { describe, it, expect } from 'vitest'
import path from 'node:path'
import { DB_REACHABLE, MIGRATIONS_DIR, applyFile, exec, query, withScratchDb } from './helpers'
import { FIXTURE, GRANTS, GROWTH_PAGE, SEED, count, names } from './catalogFixture'

const CATALOG = path.join(MIGRATIONS_DIR, '20261222000000_marketplace_catalog.sql')
const EDITOR = path.join(MIGRATIONS_DIR, '20261223000000_product_editor.sql')
const ORDERS = path.join(MIGRATIONS_DIR, '20261227000000_orders.sql')
const FULFILMENT = path.join(MIGRATIONS_DIR, '20261228000000_fulfilment.sql')
const PROTECTION = path.join(MIGRATIONS_DIR, '20261229000000_buyer_protection.sql')
const MIGRATION = path.join(MIGRATIONS_DIR, '20270106000000_file_scan.sql')

const BUYER = '22222222-2222-4222-8222-222222222222'
const ORDER = 'c0000000-0000-4000-8000-000000000006'
const PART = 'c1000000-0000-4000-8000-000000000006'
const LINE = 'c2000000-0000-4000-8000-000000000006'

const SUPABASE_DEFAULTS = `
  DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role; END IF;
  END $$;
  GRANT USAGE ON SCHEMA public TO service_role;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;
  INSERT INTO profiles VALUES ('${BUYER}');
`

const file = (name: string, status: string) => `
  INSERT INTO product_files (product_id, storage_path, filename, mime, bytes, sha256, scan_status)
  SELECT id, 'x/${name}', '${name}', 'application/zip', 10, repeat('c', 64), '${status}'
  FROM marketplace_products WHERE name = 'digital';`

// A paid order with one digital line.
const PAID_ORDER = `
  INSERT INTO orders (id, public_ref, profile_id, email, transfer_group, items_cents, shipping_cents, tax_cents,
                      total_cents, terms_version, status, paid_at, stripe_payment_intent_id)
  VALUES ('${ORDER}', 'BQ-FS6CAN00', '${BUYER}', 'buyer@example.com', '${ORDER}', 1000, 0, 70,
          1070, '2026-12-11', 'paid', now(), 'pi_scan');
  INSERT INTO seller_orders (id, order_id, listing_id, items_cents, shipping_cents, tax_cents, fee_bps, fee_cents,
                             stripe_fee_share_cents, transfer_amount_cents)
  VALUES ('${PART}', '${ORDER}', '${GROWTH_PAGE}', 1000, 0, 70, 800, 80, 30, 960);
  INSERT INTO order_items (id, order_id, seller_order_id, variant_id, product_id, title, unit_price_cents, quantity, product_kind)
  SELECT '${LINE}', '${ORDER}', '${PART}', v.id, v.product_id, 'digital', 1000, 1, 'digital'
  FROM product_variants v JOIN marketplace_products p ON p.id = v.product_id
  WHERE p.name = 'digital' ORDER BY v.position LIMIT 1;
`

async function withMigrated(name: string, fn: (url: string) => void): Promise<void> {
  await withScratchDb(name, (url) => {
    exec(url, FIXTURE)
    applyFile(url, CATALOG)
    exec(url, GRANTS)
    exec(url, SEED)
    applyFile(url, EDITOR)
    exec(url, SUPABASE_DEFAULTS)
    applyFile(url, ORDERS)
    applyFile(url, FULFILMENT)
    applyFile(url, PROTECTION)
    applyFile(url, MIGRATION)
    applyFile(url, MIGRATION)
    fn(url)
  })
}

const sellable = (url: string) => names(url, 'marketplace_purchasable_products', 'anon')
const sellableCount = (url: string) => count(url, 'marketplace_purchasable_products', 'anon')

describe.skipIf(!DB_REACHABLE)('migration 20270106000000_file_scan', () => {
  it('needs a clean file for a digital product to be bought', async () => {
    await withMigrated('scan_media_ready', (url) => {
      // The fixture's file is clean.
      expect(sellable(url)).toEqual(['digital'])

      exec(url, `UPDATE product_files SET scan_status = 'not_scanned'`)
      expect(sellableCount(url)).toBe(0)
      exec(url, `UPDATE product_files SET scan_status = 'flagged'`)
      expect(sellableCount(url)).toBe(0)

      // One clean file beside a waiting one is enough.
      exec(url, file('later.zip', 'clean'))
      expect(sellable(url)).toEqual(['digital'])
    })
  })

  it('grants the clean files and no others', async () => {
    await withMigrated('scan_grants', (url) => {
      exec(url, file('wait.zip', 'not_scanned') + file('bad.zip', 'flagged') + file('good.zip', 'clean'))
      exec(url, PAID_ORDER)
      exec(url, `SELECT grant_downloads('${ORDER}');`)
      const rows = query<{ names: string }>(url,
        `SELECT string_agg(f->>'filename', ',' ORDER BY f->>'filename') AS names
         FROM download_grants g, jsonb_array_elements(g.files) f WHERE g.order_id = '${ORDER}'`)
      expect(rows[0]?.names).toBe('book.pdf,good.zip')
    })
  })

  it('adds the scan columns with their defaults', async () => {
    await withMigrated('scan_columns', (url) => {
      const rows = query<{ attempts: number; id: string | null; at: string | null }>(url,
        `SELECT scan_attempts AS attempts, scan_id AS id, scan_requested_at AS at FROM product_files`)
      expect(rows).toEqual([{ attempts: 0, id: null, at: null }])
      const idx = query<{ n: number }>(url,
        `SELECT count(*)::int AS n FROM pg_indexes WHERE indexname = 'product_files_scan_pending_idx'`)
      expect(idx[0]?.n).toBe(1)
    })
  })
})
