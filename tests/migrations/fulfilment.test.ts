// =============================================================================
// Migration test: 20261228000000_fulfilment.sql
// =============================================================================
// Ticket 227. What this pins:
//
//   * ship_seller_order ships once; a trusted seller's transfer is eligible
//     now, a new seller's waits the hold; a frozen part stays frozen.
//   * set_revised_ship_by allows one date, on or before ship_by, at most
//     ship_by + 7.
//   * cancel_seller_order cancels once, puts tracked stock back, counts a
//     late cancel, and moves the order to partially_refunded / refunded,
//     leaving the other shop's part alone.
//   * set_order_hold freezes and releases an order's parts.
//   * The functions are service_role only; the new CHECKs hold.
//   * Running it twice is safe, and the DOWN block in the header undoes it.
//
// Skipped when no local Postgres is reachable (DB_REACHABLE). These tests CREATE
// and DROP databases. The harness must never point at staging or production.
// =============================================================================

import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { DB_REACHABLE, MIGRATIONS_DIR, applyFile, exec, query, raises, withScratchDb } from './helpers'
import { FIXTURE, GRANTS, GROWTH_PAGE, OWNER, SEED, as } from './catalogFixture'

const CATALOG = path.join(MIGRATIONS_DIR, '20261222000000_marketplace_catalog.sql')
const ORDERS = path.join(MIGRATIONS_DIR, '20261227000000_orders.sql')
const MIGRATION = path.join(MIGRATIONS_DIR, '20261228000000_fulfilment.sql')

const BUYER = '22222222-2222-4222-8222-222222222222'
const ORDER = 'c0000000-0000-4000-8000-000000000001'
const PART_A = 'c1000000-0000-4000-8000-00000000000a'
const PART_B = 'c1000000-0000-4000-8000-00000000000b'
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
const qty = (url: string, name: string) =>
  query<{ q: number }>(url, `SELECT quantity AS q FROM product_variants WHERE id = ${variant(name)}`)[0]!.q

// A paid two-shop order: part A (the Growth page, 2 × sellable) and part B
// (a second page). Stock already came off at payment: sellable 3 → 1.
const PAID_ORDER = `
  INSERT INTO listings (id, owner_user_id, tier)
  SELECT '${OTHER_PAGE}', owner_user_id, tier FROM listings WHERE id = '${GROWTH_PAGE}';
  INSERT INTO orders (id, public_ref, profile_id, email, transfer_group, items_cents, shipping_cents, tax_cents,
                      total_cents, terms_version, status, paid_at, stripe_payment_intent_id)
  VALUES ('${ORDER}', 'BQ-7K3M9QX3', '${BUYER}', 'buyer@example.com', '${ORDER}', 6000, 1000, 490,
          7490, '2026-12-11', 'paid', now(), 'pi_227');
  INSERT INTO seller_orders (id, order_id, listing_id, items_cents, shipping_cents, tax_cents, fee_bps, fee_cents,
                             stripe_fee_share_cents, transfer_amount_cents, ship_by)
  VALUES ('${PART_A}', '${ORDER}', '${GROWTH_PAGE}', 5000, 500, 385, 800, 440, 180, 4880, '2026-12-16'),
         ('${PART_B}', '${ORDER}', '${OTHER_PAGE}', 1000, 500, 105, 800, 120, 50, 1330, '2026-12-17');
  INSERT INTO order_items (order_id, seller_order_id, variant_id, product_id, title, unit_price_cents, quantity, product_kind)
  SELECT '${ORDER}', '${PART_A}', v.id, v.product_id, 'sellable', 2500, 2, 'physical'
  FROM product_variants v WHERE v.id = ${variant('sellable')};
  UPDATE product_variants SET quantity = 1 WHERE id = ${variant('sellable')};
`

async function withMigrated(name: string, fn: (url: string) => void | Promise<void>): Promise<void> {
  await withScratchDb(name, async (url) => {
    exec(url, FIXTURE)
    applyFile(url, CATALOG)
    exec(url, GRANTS)
    exec(url, SEED)
    exec(url, SUPABASE_DEFAULTS)
    applyFile(url, ORDERS)
    applyFile(url, MIGRATION)
    exec(url, PAID_ORDER)
    await fn(url)
  })
}

const one = (url: string, sql: string) => exec(url, sql).trim().split('\n').pop()
const part = (url: string, id: string) =>
  query<{ f: string; ts: string; carrier: string | null; wait: boolean; late: boolean }>(url,
    `SELECT fulfillment_status AS f, transfer_status AS ts, carrier,
            release_after > now() + interval '6 days' AS wait, release_after <= now() AS late
     FROM seller_orders WHERE id = '${id}'`)[0]!
const ship = (id: string) => `SELECT ship_seller_order('${id}', 'usps', '9400111899223197428490', 7);`

describe.skipIf(!DB_REACHABLE)('migration 20261228000000_fulfilment', () => {
  it('ships once; a new seller waits, a trusted one is eligible now, frozen stays frozen', async () => {
    await withMigrated('t227_ship', (url) => {
      // No seller_status row: treated as new.
      expect(one(url, ship(PART_A))).toBe('t')
      expect(part(url, PART_A)).toEqual({ f: 'shipped', ts: 'eligible', carrier: 'usps', wait: true, late: false })
      expect(one(url, ship(PART_A))).toBe('f')
      expect(query(url, `SELECT 1 FROM order_events WHERE kind = 'shipped'`)).toHaveLength(1)

      exec(url, `INSERT INTO seller_status (listing_id, trust) VALUES ('${OTHER_PAGE}', 'trusted')`)
      exec(url, `UPDATE seller_orders SET transfer_status = 'frozen' WHERE id = '${PART_B}'`)
      expect(one(url, ship(PART_B))).toBe('t')
      expect(part(url, PART_B)).toEqual({ f: 'shipped', ts: 'frozen', carrier: 'usps', wait: false, late: true })

      // A pending order's part can't ship.
      exec(url, `UPDATE orders SET status = 'pending' WHERE id = '${ORDER}'`)
      exec(url, `UPDATE seller_orders SET fulfillment_status = 'to_ship' WHERE id = '${PART_A}'`)
      expect(one(url, ship(PART_A))).toBe('f')
    })
  })

  it('takes one revised date, on or before ship_by, at most 7 days on', async () => {
    await withMigrated('t227_revise', (url) => {
      const revise = (date: string, today: string) =>
        one(url, `SELECT set_revised_ship_by('${PART_A}', '${date}', '${today}');`)
      expect(revise('2026-12-24', '2026-12-15')).toBe('f') // past ship_by + 7
      expect(revise('2026-12-16', '2026-12-15')).toBe('f') // not later than ship_by
      expect(revise('2026-12-20', '2026-12-17')).toBe('f') // ship_by already passed
      expect(revise('2026-12-23', '2026-12-16')).toBe('t') // on ship_by, to the last day
      expect(revise('2026-12-22', '2026-12-16')).toBe('f') // only once
      expect(query<{ d: string }>(url, `SELECT revised_ship_by::text AS d FROM seller_orders WHERE id = '${PART_A}'`)[0]!.d)
        .toBe('2026-12-23')
      expect(raises(url, `UPDATE seller_orders SET revised_ship_by = '2026-12-30' WHERE id = '${PART_B}'`)).toBe(true)
    })
  })

  it('cancels one shop part once, restocks, counts the late cancel, and leaves the other part alone', async () => {
    await withMigrated('t227_cancel', (url) => {
      const cancel = (id: string, reason: string) =>
        one(url, `SELECT cancel_seller_order('${id}', '${reason}', 're_${reason}', 5885);`)
      expect(cancel(PART_A, 'auto_late')).toBe('t')
      expect(cancel(PART_A, 'auto_late')).toBe('f')
      expect(qty(url, 'sellable')).toBe(3)
      expect(part(url, PART_A).ts).toBe('canceled')
      expect(part(url, PART_B)).toMatchObject({ f: 'to_ship', ts: 'held' })
      expect(query<{ n: number }>(url, `SELECT late_count AS n FROM seller_status WHERE listing_id = '${GROWTH_PAGE}'`)[0]!.n).toBe(1)
      expect(query<{ s: string }>(url, `SELECT status AS s FROM orders WHERE id = '${ORDER}'`)[0]!.s).toBe('partially_refunded')
      const [ev] = query<{ d: { fee_cents: number; refunded_cents: number } }>(url,
        `SELECT detail AS d FROM order_events WHERE kind = 'part_canceled'`)
      expect(ev!.d).toMatchObject({ fee_cents: 440, refunded_cents: 5885 })

      // The shopper cancels the other part: no late count, order refunded.
      expect(cancel(PART_B, 'buyer_delay')).toBe('t')
      expect(query<{ n: number }>(url, `SELECT count(*)::int AS n FROM seller_status WHERE listing_id = '${OTHER_PAGE}'`)[0]!.n).toBe(0)
      expect(query<{ s: string }>(url, `SELECT status AS s FROM orders WHERE id = '${ORDER}'`)[0]!.s).toBe('refunded')
      expect(raises(url, `SELECT cancel_seller_order('${PART_B}', 'whim', 're_x', 1);`)).toBe(false) // not to_ship: false, no raise
    })
  })

  it('never cancels a shipped or paid-out part', async () => {
    await withMigrated('t227_cancel_shipped', (url) => {
      exec(url, ship(PART_A))
      expect(one(url, `SELECT cancel_seller_order('${PART_A}', 'admin', 're_1', 1);`)).toBe('f')
      exec(url, `UPDATE seller_orders SET transfer_status = 'paid' WHERE id = '${PART_B}'`)
      expect(one(url, `SELECT cancel_seller_order('${PART_B}', 'admin', 're_2', 1);`)).toBe('f')
      expect(qty(url, 'sellable')).toBe(1)
    })
  })

  it('holds and releases an order', async () => {
    await withMigrated('t227_hold', (url) => {
      exec(url, ship(PART_A))
      expect(one(url, `SELECT set_order_hold('${ORDER}', true, 'card check');`)).toBe('2')
      expect([part(url, PART_A).ts, part(url, PART_B).ts]).toEqual(['frozen', 'frozen'])
      // Shipping while held keeps it frozen.
      expect(one(url, ship(PART_B))).toBe('t')
      expect(part(url, PART_B).ts).toBe('frozen')
      expect(one(url, `SELECT set_order_hold('${ORDER}', false, 'ok');`)).toBe('2')
      expect([part(url, PART_A).ts, part(url, PART_B).ts]).toEqual(['eligible', 'eligible'])
      const [o] = query<{ r: boolean }>(url, `SELECT needs_review AS r FROM orders WHERE id = '${ORDER}'`)
      expect(o!.r).toBe(false)
    })
  })

  it('checks carriers, tracking numbers and the new transfer status', async () => {
    await withMigrated('t227_checks', (url) => {
      expect(raises(url, `UPDATE seller_orders SET carrier = 'pigeon' WHERE id = '${PART_A}'`)).toBe(true)
      expect(raises(url, `UPDATE seller_orders SET tracking_number = '1z 999' WHERE id = '${PART_A}'`)).toBe(true)
      expect(raises(url, `UPDATE seller_orders SET cancel_reason = 'whim' WHERE id = '${PART_A}'`)).toBe(true)
      expect(raises(url, `UPDATE seller_orders SET transfer_status = 'canceled' WHERE id = '${PART_A}'`)).toBe(false)
      expect(raises(url, `UPDATE seller_status SET transfers_frozen_reason = 'x' WHERE listing_id = '${GROWTH_PAGE}'`)).toBe(false)
      exec(url, `INSERT INTO seller_status (listing_id) VALUES ('${GROWTH_PAGE}')`)
      expect(raises(url, `UPDATE seller_status SET transfers_frozen_reason = 'x' WHERE listing_id = '${GROWTH_PAGE}'`)).toBe(true)
    })
  })

  it('keeps every new function to the service role', async () => {
    await withMigrated('t227_grants', (url) => {
      const sigs = [
        'ship_seller_order(uuid, text, text, integer)',
        'set_revised_ship_by(uuid, date, date)',
        'cancel_seller_order(uuid, text, text, integer)',
        'set_order_hold(uuid, boolean, text)',
      ]
      for (const sig of sigs) {
        const [g] = query<Record<string, boolean>>(url,
          `SELECT has_function_privilege('anon', '${sig}', 'EXECUTE') AS anon,
                  has_function_privilege('authenticated', '${sig}', 'EXECUTE') AS authed,
                  has_function_privilege('public', '${sig}', 'EXECUTE') AS pub,
                  has_function_privilege('service_role', '${sig}', 'EXECUTE') AS service`)
        expect(g, sig).toEqual({ anon: false, authed: false, pub: false, service: true })
      }
      expect(raises(url, as('authenticated', ship(PART_A), OWNER))).toBe(true)
    })
  })

  it('runs twice safely, and the DOWN block undoes it', async () => {
    await withMigrated('t227_rerun', (url) => {
      applyFile(url, MIGRATION)
      exec(url, `SELECT cancel_seller_order('${PART_B}', 'admin', 're_1', 1);`)

      const down = fs
        .readFileSync(MIGRATION, 'utf8')
        .split('\n')
        .filter((l) => /^--\s{3}(DROP|ALTER|UPDATE)/.test(l))
        .map((l) => l.replace(/^--\s{3}/, ''))
        .join('\n')
      exec(url, down)
      const cols = query(url, `SELECT 1 FROM information_schema.columns
        WHERE (table_name = 'seller_orders' AND column_name IN ('revised_ship_by', 'transfer_attempts', 'refund_id'))
           OR (table_name = 'seller_status' AND column_name IN ('late_count', 'transfers_frozen_at'))`)
      expect(cols).toHaveLength(0)
      const fns = query(url, `SELECT 1 FROM pg_proc WHERE proname IN
        ('ship_seller_order', 'set_revised_ship_by', 'cancel_seller_order', 'set_order_hold')`)
      expect(fns).toHaveLength(0)
      // 226 is untouched.
      expect(query(url, `SELECT 1 FROM seller_orders`)).toHaveLength(2)
    })
  })
})
