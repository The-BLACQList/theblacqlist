// =============================================================================
// Migration test: 20270104000000_shop_sweep_money.sql
// =============================================================================
// Shop sweep, money safety. What this pins:
//
//   * H1: Stripe paid a part that a full refund canceled (or an admin froze)
//     after the job read it. The part is marked paid with its transfer, the
//     extra is owed back, a 'paid_late' event is written, and the call returns
//     'paid_late'. Nothing sent, or already paid: 'moved', nothing changes.
//   * M4: commit_reservation records what it took (clamped at 0 when the
//     seller lowered stock) and takes released holds of a paid session;
//     cancel_seller_order puts back what was taken, or the line quantity for
//     holds from before the column.
//   * Running it twice is safe, and the DOWN column step undoes it.
//
// Skipped when no local Postgres is reachable (DB_REACHABLE). These tests CREATE
// and DROP databases. The harness must never point at staging or production.
// =============================================================================

import { describe, it, expect } from 'vitest'
import path from 'node:path'
import { DB_REACHABLE, MIGRATIONS_DIR, applyFile, exec, query, withScratchDb } from './helpers'
import { FIXTURE, GRANTS, GROWTH_PAGE, SEED, STRANGER } from './catalogFixture'

const CATALOG = path.join(MIGRATIONS_DIR, '20261222000000_marketplace_catalog.sql')
const ORDERS = path.join(MIGRATIONS_DIR, '20261227000000_orders.sql')
const FULFILMENT = path.join(MIGRATIONS_DIR, '20261228000000_fulfilment.sql')
const PROTECTION = path.join(MIGRATIONS_DIR, '20261229000000_buyer_protection.sql')
const DISPUTE_LOST = path.join(MIGRATIONS_DIR, '20270103000000_dispute_lost_cancel.sql')
const MIGRATION = path.join(MIGRATIONS_DIR, '20270104000000_shop_sweep_money.sql')

const BUYER = '22222222-2222-4222-8222-222222222222'
const ORDER = 'c0000000-0000-4000-8000-000000000001'
const PART_A = 'c1000000-0000-4000-8000-00000000000a'
const PART_B = 'c1000000-0000-4000-8000-00000000000b'
const LINE_A = 'c2000000-0000-4000-8000-00000000000a'
const LINE_D = 'c2000000-0000-4000-8000-00000000000d'
const OTHER_PAGE = 'c3000000-0000-4000-8000-000000000001'

const SUPABASE_DEFAULTS = `
  DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role; END IF;
  END $$;
  GRANT USAGE ON SCHEMA public TO service_role;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;
  INSERT INTO profiles VALUES ('${BUYER}');
`

const variant = (name: string) => `(SELECT v.id FROM product_variants v JOIN marketplace_products p ON p.id = v.product_id
  WHERE p.name = '${name}' ORDER BY v.position LIMIT 1)`

// A paid two-shop order. Part A (the Growth page): 2 × sellable at 2,000,
// 1 × digital at 1,000 and shipping 500 = 5,500 goods, tax 385, fee 440, card
// share 180, transfer 4,880. Part B
// (another page, owned by STRANGER): 1,500 goods, tax 105, transfer 1,330.
const PAID_ORDER = `
  INSERT INTO listings (id, owner_user_id, tier) VALUES ('${OTHER_PAGE}', '${STRANGER}', 'growth');
  INSERT INTO orders (id, public_ref, profile_id, email, transfer_group, items_cents, shipping_cents, tax_cents,
                      total_cents, terms_version, status, paid_at, stripe_payment_intent_id)
  VALUES ('${ORDER}', 'BQ-7K3M9QX3', '${BUYER}', 'buyer@example.com', '${ORDER}', 6000, 1000, 490,
          7490, '2026-12-11', 'paid', now(), 'pi_228');
  INSERT INTO seller_orders (id, order_id, listing_id, items_cents, shipping_cents, tax_cents, fee_bps, fee_cents,
                             stripe_fee_share_cents, transfer_amount_cents, ship_by)
  VALUES ('${PART_A}', '${ORDER}', '${GROWTH_PAGE}', 5000, 500, 385, 800, 440, 180, 4880, '2026-12-16'),
         ('${PART_B}', '${ORDER}', '${OTHER_PAGE}', 1000, 500, 105, 800, 120, 50, 1330, '2026-12-17');
  INSERT INTO order_items (id, order_id, seller_order_id, variant_id, product_id, title, unit_price_cents, quantity, product_kind)
  SELECT '${LINE_A}', '${ORDER}', '${PART_A}', v.id, v.product_id, 'sellable', 2000, 2, 'physical'
  FROM product_variants v WHERE v.id = ${variant('sellable')};
  INSERT INTO order_items (id, order_id, seller_order_id, variant_id, product_id, title, unit_price_cents, quantity, product_kind)
  SELECT '${LINE_D}', '${ORDER}', '${PART_A}', v.id, v.product_id, 'digital', 1000, 1, 'digital'
  FROM product_variants v WHERE v.id = ${variant('digital')};
  INSERT INTO product_files (product_id, storage_path, filename, mime, bytes, sha256, scan_status)
  SELECT id, 'x/bad.zip', 'bad.zip', 'application/zip', 10, repeat('b', 64), 'flagged'
  FROM marketplace_products WHERE name = 'digital';
`

async function withMigrated(name: string, fn: (url: string) => void | Promise<void>): Promise<void> {
  await withScratchDb(name, async (url) => {
    exec(url, FIXTURE)
    applyFile(url, CATALOG)
    exec(url, GRANTS)
    exec(url, SEED)
    exec(url, SUPABASE_DEFAULTS)
    applyFile(url, ORDERS)
    applyFile(url, FULFILMENT)
    applyFile(url, PROTECTION)
    applyFile(url, DISPUTE_LOST)
    applyFile(url, MIGRATION)
    applyFile(url, MIGRATION)
    exec(url, PAID_ORDER)
    await fn(url)
  })
}

const one = (url: string, sql: string) => exec(url, sql).trim().split('\n').pop() ?? ''

const begin = (p: string, key: string, goods: number, tax: number) =>
  `SELECT begin_refund('${p}', '${key}', 'seller', 'test', '[]'::jsonb, ${goods}, ${tax}, true, 0, NULL);`
const finish = (id: string) => `SELECT finish_refund('${id}', 're_${id.slice(0, 8)}', '', 0);`
const mark = (p: string, tr: string, sent: number) => `SELECT mark_part_transferred('${p}', '${tr}', ${sent}, now());`

const part = (url: string, id: string) =>
  query<{ ts: string; amount: number; tr: string | null }>(url,
    `SELECT transfer_status AS ts, transfer_amount_cents AS amount, transfer_id AS tr
     FROM seller_orders WHERE id = '${id}'`)[0]!
const refund = (url: string, id: string) =>
  query<{ reduced: number; owed: number }>(url,
    `SELECT reduced_cents AS reduced, owed_cents AS owed FROM refunds WHERE id = '${id}'`)[0]!
const lateEvents = (url: string) =>
  query<{ was: string; owed: number; unmatched: number }>(url,
    `SELECT detail->>'was' AS was, (detail->>'owed_cents')::int AS owed, (detail->>'unmatched_cents')::int AS unmatched
     FROM order_events WHERE kind = 'paid_late' ORDER BY created_at`)
const stock = (url: string) => Number(one(url, `SELECT quantity FROM product_variants WHERE id = ${variant('sellable')};`))
const SESSION = `UPDATE orders SET stripe_checkout_session_id = 'cs_sweep' WHERE id = '${ORDER}';`
const hold = (qty: number) =>
  `INSERT INTO stock_reservations (variant_id, quantity, checkout_session_id, expires_at)
   SELECT ${variant('sellable')}, ${qty}, 'cs_sweep', now() + interval '30 minutes';`

describe.skipIf(!DB_REACHABLE)('migration 20270104000000_shop_sweep_money', () => {
  it('H1: a transfer that lands after a full refund is recorded and owed', async () => {
    await withMigrated('sweep_late_cancel', (url) => {
      exec(url, `UPDATE seller_orders SET transfer_status = 'eligible' WHERE id = '${PART_A}'`)
      const id = one(url, begin(PART_A, 'cancel:a', 5500, 385))
      exec(url, finish(id))
      expect(part(url, PART_A)).toMatchObject({ ts: 'canceled', amount: 0 })
      expect(refund(url, id)).toEqual({ reduced: 4880, owed: 620 })

      // The job read 4,880 before the refund and Stripe sent it.
      expect(one(url, mark(PART_A, 'tr_a', 4880))).toBe('paid_late')
      expect(part(url, PART_A)).toEqual({ ts: 'paid', amount: 4880, tr: 'tr_a' })
      expect(refund(url, id)).toEqual({ reduced: 0, owed: 5500 })
      expect(lateEvents(url)).toEqual([{ was: 'canceled', owed: 4880, unmatched: 0 }])

      // Marking again changes nothing.
      expect(one(url, mark(PART_A, 'tr_a', 4880))).toBe('moved')
      expect(refund(url, id)).toEqual({ reduced: 0, owed: 5500 })
      expect(lateEvents(url)).toHaveLength(1)
    })
  })

  it('H1: nothing sent to a canceled part changes nothing', async () => {
    await withMigrated('sweep_late_zero', (url) => {
      const id = one(url, begin(PART_A, 'cancel:a', 5500, 385))
      exec(url, finish(id))
      expect(one(url, mark(PART_A, '', 0))).toBe('moved')
      expect(part(url, PART_A)).toMatchObject({ ts: 'canceled', tr: null })
      expect(lateEvents(url)).toEqual([])
    })
  })

  it('H1: a transfer that lands after an admin hold is recorded', async () => {
    await withMigrated('sweep_late_frozen', (url) => {
      exec(url, `SELECT set_order_hold('${ORDER}', true, 'check');`)
      expect(part(url, PART_B).ts).toBe('frozen')
      expect(one(url, mark(PART_B, 'tr_b', 1330))).toBe('paid_late')
      expect(part(url, PART_B)).toEqual({ ts: 'paid', amount: 1330, tr: 'tr_b' })
      expect(lateEvents(url)).toEqual([{ was: 'frozen', owed: 0, unmatched: 0 }])
      // Releasing the hold leaves a paid part paid.
      exec(url, `SELECT set_order_hold('${ORDER}', false, '');`)
      expect(part(url, PART_B).ts).toBe('paid')
    })
  })

  it('M4: cancel puts back what payment took, not what was held', async () => {
    await withMigrated('sweep_stock_clamped', (url) => {
      exec(url, SESSION)
      exec(url, hold(2))
      // The seller lowered stock to 1 mid checkout.
      exec(url, `UPDATE product_variants SET quantity = 1 WHERE id = ${variant('sellable')};`)
      expect(one(url, `SELECT commit_reservation('cs_sweep');`)).toBe('1')
      expect(stock(url)).toBe(0)
      expect(one(url, `SELECT taken FROM stock_reservations WHERE checkout_session_id = 'cs_sweep';`)).toBe('1')
      expect(one(url, `SELECT cancel_seller_order('${PART_A}', 'admin', 're_x', 5885);`)).toBe('t')
      expect(stock(url)).toBe(1)
    })
  })

  it('M4: a session paid after its holds were released still takes stock', async () => {
    await withMigrated('sweep_stock_released', (url) => {
      exec(url, SESSION)
      exec(url, hold(2))
      expect(one(url, `SELECT release_reservation('cs_sweep');`)).toBe('1')
      expect(one(url, `SELECT commit_reservation('cs_sweep');`)).toBe('1')
      expect(stock(url)).toBe(1)
      expect(query(url, `SELECT taken, committed_at IS NOT NULL AS c, released_at IS NULL AS r
                         FROM stock_reservations WHERE checkout_session_id = 'cs_sweep'`))
        .toEqual([{ taken: 2, c: true, r: true }])
      // Committing again takes nothing more.
      expect(one(url, `SELECT commit_reservation('cs_sweep');`)).toBe('0')
      expect(one(url, `SELECT cancel_seller_order('${PART_A}', 'admin', 're_x', 5885);`)).toBe('t')
      expect(stock(url)).toBe(3)
    })
  })

  it('M4: holds from before the column put back the line quantity', async () => {
    await withMigrated('sweep_stock_legacy', (url) => {
      exec(url, SESSION)
      exec(url, hold(2))
      exec(url, `SELECT commit_reservation('cs_sweep');`)
      exec(url, `UPDATE stock_reservations SET taken = NULL;`)
      expect(stock(url)).toBe(1)
      exec(url, `SELECT cancel_seller_order('${PART_A}', 'admin', 're_x', 5885);`)
      expect(stock(url)).toBe(3)
    })
  })

  it('DOWN drops the column', async () => {
    await withMigrated('sweep_down', (url) => {
      exec(url, `ALTER TABLE stock_reservations DROP COLUMN IF EXISTS taken;`)
      expect(query(url, `SELECT column_name FROM information_schema.columns
                         WHERE table_name = 'stock_reservations' AND column_name = 'taken'`)).toEqual([])
    })
  })
})
