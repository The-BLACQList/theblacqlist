// =============================================================================
// Migration test: 20261227000000_orders.sql
// =============================================================================
// Ticket 226. What this pins:
//
//   * The buyer reads their own order, its shop parts and items; the seller
//     reads their own part and its items, and the ship-to only through
//     seller_order_ship_to(); a stranger and anon read nothing; nobody but the
//     service role writes.
//   * reserve_stock holds stock or raises with nothing held, and two checkouts
//     racing for the last units can't both win.
//   * commit takes stock off once, clamps at 0 and logs 'oversold'; release
//     ends the holds; mark_order_paid runs once; cancel_pending_order releases.
//   * order_events can't be edited; the functions are service_role only.
//   * Running it twice is safe, and the DOWN block in the header undoes it.
//
// Skipped when no local Postgres is reachable (DB_REACHABLE). These tests CREATE
// and DROP databases. The harness must never point at staging or production.
// =============================================================================

import { describe, it, expect } from 'vitest'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import fs from 'node:fs'
import path from 'node:path'
import { DB_REACHABLE, MIGRATIONS_DIR, applyFile, exec, query, raises, withScratchDb } from './helpers'
import { FIXTURE, GRANTS, GROWTH_PAGE, OWNER, SEED, STRANGER, as, count } from './catalogFixture'

const run = promisify(execFile)

const CATALOG = path.join(MIGRATIONS_DIR, '20261222000000_marketplace_catalog.sql')
const MIGRATION = path.join(MIGRATIONS_DIR, '20261227000000_orders.sql')

const BUYER = '22222222-2222-4222-8222-222222222222'
const ORDER = 'b0000000-0000-4000-8000-000000000001'
const PART = 'b1000000-0000-4000-8000-000000000001'
const ITEM = 'b2000000-0000-4000-8000-000000000001'
const SESSION = 'cs_test_226'

// Supabase's default privileges, which reach tables and functions made after
// the grant. The migration has to take them back.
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
const lines = (...l: [string, number][]) =>
  `jsonb_build_array(${l.map(([n, q]) => `jsonb_build_object('variant_id', ${variant(n)}, 'quantity', ${q})`).join(', ')})`
const reserve = (session: string, ...l: [string, number][]) =>
  `SELECT reserve_stock('${session}', ${lines(...l)}, now() + interval '45 minutes');`
const qty = (url: string, name: string) =>
  query<{ q: number }>(url, `SELECT quantity AS q FROM product_variants WHERE id = ${variant(name)}`)[0]!.q

const PENDING_ORDER = `
  INSERT INTO orders (id, public_ref, profile_id, email, stripe_checkout_session_id, transfer_group,
                      items_cents, shipping_cents, total_cents, terms_version)
  VALUES ('${ORDER}', 'BQ-7K3M9QX2', '${BUYER}', 'buyer@example.com', '${SESSION}', '${ORDER}',
          2500, 500, 3000, '2026-12-11');
  INSERT INTO seller_orders (id, order_id, listing_id, items_cents, shipping_cents, fee_bps, fee_cents)
  VALUES ('${PART}', '${ORDER}', '${GROWTH_PAGE}', 2500, 500, 800, 240);
  INSERT INTO order_items (id, order_id, seller_order_id, variant_id, product_id, title, unit_price_cents, quantity, product_kind)
  SELECT '${ITEM}', '${ORDER}', '${PART}', v.id, v.product_id, 'sellable', 2500, 1, 'physical'
  FROM product_variants v WHERE v.id = ${variant('sellable')};
`

const PAID_PAYLOAD = `jsonb_build_object(
  'payment_intent_id', 'pi_1', 'email', 'buyer@example.com', 'shipping_name', 'Ada B',
  'shipping_address', jsonb_build_object('state', 'GA'), 'tax_cents', 210, 'total_cents', 3210,
  'stripe_event_id', 'evt_1',
  'sellers', jsonb_build_array(jsonb_build_object('id', '${PART}', 'tax_cents', 210,
    'stripe_fee_share_cents', 123, 'transfer_amount_cents', 2637, 'fulfillment_status', 'to_ship',
    'ship_by', '2026-12-16', 'release_after', null)),
  'items', jsonb_build_array(jsonb_build_object('id', '${ITEM}', 'tax_cents', 175)))`

async function withMigrated(name: string, fn: (url: string) => void | Promise<void>): Promise<void> {
  await withScratchDb(name, async (url) => {
    exec(url, FIXTURE)
    applyFile(url, CATALOG)
    exec(url, GRANTS)
    exec(url, SEED)
    exec(url, SUPABASE_DEFAULTS)
    applyFile(url, MIGRATION)
    exec(url, PENDING_ORDER)
    await fn(url)
  })
}

describe.skipIf(!DB_REACHABLE)('migration 20261227000000_orders', () => {
  it('lets the buyer and the seller read their own parts, and nobody else', async () => {
    await withMigrated('t226_rls', (url) => {
      // Buyer: the order, its part and its item.
      expect(count(url, 'orders', 'authenticated', BUYER)).toBe(1)
      expect(count(url, 'seller_orders', 'authenticated', BUYER)).toBe(1)
      expect(count(url, 'order_items', 'authenticated', BUYER)).toBe(1)
      // Seller (owns GROWTH_PAGE): their part and items, not the order row.
      expect(count(url, 'orders', 'authenticated', OWNER)).toBe(0)
      expect(count(url, 'seller_orders', 'authenticated', OWNER)).toBe(1)
      expect(count(url, 'order_items', 'authenticated', OWNER)).toBe(1)
      // Stranger and anon: nothing.
      for (const t of ['orders', 'seller_orders', 'order_items']) {
        expect(count(url, t, 'authenticated', STRANGER)).toBe(0)
        expect(raises(url, as('anon', `SELECT count(*) FROM ${t}`))).toBe(true)
      }
      expect(raises(url, as('authenticated', 'SELECT count(*) FROM order_events', BUYER))).toBe(true)
      // Nobody signed in writes.
      expect(raises(url, as('authenticated', `UPDATE orders SET status = 'paid'`, BUYER))).toBe(true)
      expect(raises(url, as('authenticated', `UPDATE seller_orders SET transfer_status = 'eligible'`, OWNER))).toBe(true)
      expect(raises(url, as('authenticated', `DELETE FROM order_items`, BUYER))).toBe(true)
    })
  })

  it('shows the seller the ship-to only once paid, and only their own', async () => {
    await withMigrated('t226_ship_to', (url) => {
      const shipTo = (uid: string) =>
        exec(url, as('authenticated', `SELECT count(*) FROM seller_order_ship_to('${PART}');`, uid)).trim().split('\n').pop()
      expect(shipTo(OWNER)).toBe('0') // still pending
      exec(url, `SELECT mark_order_paid('${ORDER}', ${PAID_PAYLOAD});`)
      expect(shipTo(OWNER)).toBe('1')
      expect(shipTo(STRANGER)).toBe('0')
      expect(raises(url, as('anon', `SELECT * FROM seller_order_ship_to('${PART}')`))).toBe(true)
    })
  })

  it('holds stock or raises with nothing held', async () => {
    await withMigrated('t226_reserve', (url) => {
      // sellable has 3. Holding 2 leaves 1 for anyone else.
      exec(url, reserve('cs_a', ['sellable', 2]))
      expect(raises(url, reserve('cs_b', ['sellable', 2]))).toBe(true)
      expect(raises(url, reserve('cs_b', ['sellable', 1]))).toBe(false)
      // Unlimited digital always holds; a sold-out line fails the whole call.
      expect(raises(url, reserve('cs_c', ['digital', 20], ['sold-out', 1]))).toBe(true)
      expect(query(url, `SELECT 1 FROM stock_reservations WHERE checkout_session_id = 'cs_c'`)).toHaveLength(0)
      // The error says why and names the short variant.
      const soldOut = query<{ id: string }>(url, `SELECT ${variant('sold-out')} AS id`)[0]!.id
      expect(() => exec(url, reserve('cs_d', ['sold-out', 1]))).toThrow(/insufficient_stock/)
      expect(() => exec(url, reserve('cs_d', ['sold-out', 1]))).toThrow(new RegExp(`DETAIL:\\s+${soldOut}`))
      // Same variant twice in the lines is summed; a session can't hold twice.
      expect(raises(url, reserve('cs_e', ['digital', 1], ['digital', 2]))).toBe(false)
      expect(query<{ q: number }>(url, `SELECT quantity AS q FROM stock_reservations WHERE checkout_session_id = 'cs_e'`)[0]!.q).toBe(3)
      expect(raises(url, reserve('cs_e', ['digital', 1]))).toBe(true)
      // An expired hold no longer counts.
      exec(url, `UPDATE stock_reservations SET expires_at = now() - interval '1 minute' WHERE checkout_session_id IN ('cs_a', 'cs_b')`)
      expect(raises(url, reserve('cs_f', ['sellable', 3]))).toBe(false)
    })
  })

  it('lets only one of two racing checkouts take the last units', async () => {
    await withMigrated('t226_race', async (url) => {
      // A holds all 3 and keeps its transaction open; B starts while A is
      // still open and must wait for A's lock, then see A's hold.
      const a = run('psql', [url, '-v', 'ON_ERROR_STOP=1', '-c',
        `BEGIN; ${reserve('cs_race_a', ['sellable', 3])} SELECT pg_sleep(1.5); COMMIT;`])
      await new Promise((r) => setTimeout(r, 400))
      const b = run('psql', [url, '-v', 'ON_ERROR_STOP=1', '-c', reserve('cs_race_b', ['sellable', 1])])
      const [ra, rb] = await Promise.allSettled([a, b])
      expect(ra.status).toBe('fulfilled')
      expect(rb.status).toBe('rejected')
      expect(String((rb as PromiseRejectedResult).reason?.stderr)).toContain('insufficient_stock')
      const held = query<{ s: string; q: number }>(url,
        `SELECT checkout_session_id AS s, quantity AS q FROM stock_reservations WHERE variant_id = ${variant('sellable')}`)
      expect(held).toEqual([{ s: 'cs_race_a', q: 3 }])
    })
  })

  it('commits once, clamps at 0, releases, and marks paid once', async () => {
    await withMigrated('t226_commit', (url) => {
      exec(url, reserve(SESSION, ['sellable', 2]))
      expect(exec(url, `SELECT mark_order_paid('${ORDER}', ${PAID_PAYLOAD});`).trim()).toBe('t')
      expect(qty(url, 'sellable')).toBe(1)
      // The same webhook again: false, nothing taken twice, one 'paid' event.
      expect(exec(url, `SELECT mark_order_paid('${ORDER}', ${PAID_PAYLOAD});`).trim()).toBe('f')
      expect(qty(url, 'sellable')).toBe(1)
      expect(query(url, `SELECT 1 FROM order_events WHERE kind = 'paid'`)).toHaveLength(1)
      const [o] = query<{ status: string; tax: number; total: number }>(url,
        `SELECT status, tax_cents AS tax, total_cents AS total FROM orders WHERE id = '${ORDER}'`)
      expect(o).toEqual({ status: 'paid', tax: 210, total: 3210 })
      const [so] = query<{ ts: string; share: number; amt: number; ship_by: string }>(url,
        `SELECT transfer_status AS ts, stripe_fee_share_cents AS share, transfer_amount_cents AS amt, ship_by::text AS ship_by
         FROM seller_orders WHERE id = '${PART}'`)
      expect(so).toEqual({ ts: 'held', share: 123, amt: 2637, ship_by: '2026-12-16' })
      expect(query<{ tx: number }>(url, `SELECT tax_cents AS tx FROM order_items WHERE id = '${ITEM}'`)[0]!.tx).toBe(175)

      // Clamp: the seller dropped stock to 0 mid-checkout; commit can't go negative.
      exec(url, reserve('cs_clamp', ['sellable', 1]))
      exec(url, `UPDATE product_variants SET quantity = 0 WHERE id = ${variant('sellable')}`)
      exec(url, `UPDATE orders SET stripe_checkout_session_id = 'cs_clamp' WHERE id = '${ORDER}'`)
      expect(exec(url, `SELECT commit_reservation('cs_clamp');`).trim()).toBe('1')
      expect(qty(url, 'sellable')).toBe(0)
      expect(query(url, `SELECT 1 FROM order_events WHERE kind = 'oversold'`)).toHaveLength(1)
      expect(exec(url, `SELECT commit_reservation('cs_clamp');`).trim()).toBe('0')

      // Release ends open holds only.
      exec(url, reserve('cs_rel', ['digital', 1]))
      expect(exec(url, `SELECT release_reservation('cs_rel');`).trim()).toBe('1')
      expect(exec(url, `SELECT release_reservation('cs_rel');`).trim()).toBe('0')
    })
  })

  it('freezes the payout when the payload is flagged', async () => {
    await withMigrated('t226_flag', (url) => {
      exec(url, `SELECT mark_order_paid('${ORDER}', ${PAID_PAYLOAD} || jsonb_build_object(
        'needs_review', true, 'review_reason', 'amount mismatch'));`)
      const [o] = query<{ r: boolean; why: string }>(url, `SELECT needs_review AS r, review_reason AS why FROM orders`)
      expect(o).toEqual({ r: true, why: 'amount mismatch' })
      expect(query<{ ts: string }>(url, `SELECT transfer_status AS ts FROM seller_orders`)[0]!.ts).toBe('frozen')
      expect(query(url, `SELECT 1 FROM order_events WHERE kind = 'flagged'`)).toHaveLength(1)
    })
  })

  it('cancels a pending order on expiry, releases its holds, and flags a late payment', async () => {
    await withMigrated('t226_cancel', (url) => {
      exec(url, reserve(SESSION, ['sellable', 3]))
      expect(exec(url, `SELECT cancel_pending_order('${SESSION}');`).trim()).toBe('t')
      expect(exec(url, `SELECT cancel_pending_order('${SESSION}');`).trim()).toBe('f')
      expect(query(url, `SELECT 1 FROM stock_reservations WHERE released_at IS NULL`)).toHaveLength(0)
      expect(query<{ s: string }>(url, `SELECT status AS s FROM orders`)[0]!.s).toBe('canceled')
      expect(query<{ f: string }>(url, `SELECT fulfillment_status AS f FROM seller_orders`)[0]!.f).toBe('canceled')
      expect(qty(url, 'sellable')).toBe(3)
      // Stripe says paid after all: the order is kept, flagged and frozen.
      expect(exec(url, `SELECT mark_order_paid('${ORDER}', ${PAID_PAYLOAD});`).trim()).toBe('t')
      const [o] = query<{ s: string; r: boolean }>(url, `SELECT status AS s, needs_review AS r FROM orders`)
      expect(o).toEqual({ s: 'paid', r: true })
      expect(query<{ ts: string }>(url, `SELECT transfer_status AS ts FROM seller_orders`)[0]!.ts).toBe('frozen')
    })
  })

  it('keeps order_events append only and checks the shape of an order', async () => {
    await withMigrated('t226_checks', (url) => {
      exec(url, `INSERT INTO order_events (order_id, kind) VALUES ('${ORDER}', 'note')`)
      expect(raises(url, `UPDATE order_events SET kind = 'other'`)).toBe(true)
      expect(raises(url, `DELETE FROM order_events`)).toBe(true)
      expect(raises(url, `UPDATE orders SET status = 'shipped'`)).toBe(true)
      expect(raises(url, `UPDATE orders SET public_ref = 'BQ-1234'`)).toBe(true)
      expect(raises(url, `UPDATE orders SET public_ref = 'BQ-ILOU1234'`)).toBe(true)
      expect(raises(url, `UPDATE seller_orders SET transfer_status = 'sent'`)).toBe(true)
      expect(raises(url, `UPDATE seller_orders SET fulfillment_status = 'lost'`)).toBe(true)
      expect(raises(url, `INSERT INTO seller_orders (order_id, listing_id, items_cents, fee_bps, fee_cents)
        VALUES ('${ORDER}', '${GROWTH_PAGE}', 1, 800, 0)`)).toBe(true)
      expect(raises(url, `UPDATE orders SET review_reason = 'x'`)).toBe(true)
      // Deleting the buyer keeps the order; deleting the order takes its log.
      exec(url, `DELETE FROM profiles WHERE id = '${BUYER}'`)
      expect(query<{ p: string | null }>(url, `SELECT profile_id AS p FROM orders`)[0]!.p).toBeNull()
      exec(url, `DELETE FROM orders`)
      expect(query(url, `SELECT 1 FROM order_events`)).toHaveLength(0)
      expect(query(url, `SELECT 1 FROM seller_orders`)).toHaveLength(0)
    })
  })

  it('keeps every function to the service role', async () => {
    await withMigrated('t226_grants', (url) => {
      const sigs = [
        'reserve_stock(text, jsonb, timestamptz)',
        'commit_reservation(text)',
        'release_reservation(text)',
        'mark_order_paid(uuid, jsonb)',
        'cancel_pending_order(text)',
      ]
      for (const sig of sigs) {
        const [g] = query<Record<string, boolean>>(url,
          `SELECT has_function_privilege('anon', '${sig}', 'EXECUTE') AS anon,
                  has_function_privilege('authenticated', '${sig}', 'EXECUTE') AS authed,
                  has_function_privilege('public', '${sig}', 'EXECUTE') AS pub,
                  has_function_privilege('service_role', '${sig}', 'EXECUTE') AS service`)
        expect(g, sig).toEqual({ anon: false, authed: false, pub: false, service: true })
      }
      const [s] = query<Record<string, boolean>>(url,
        `SELECT has_function_privilege('anon', 'seller_order_ship_to(uuid)', 'EXECUTE') AS anon,
                has_function_privilege('authenticated', 'seller_order_ship_to(uuid)', 'EXECUTE') AS authed`)
      expect(s).toEqual({ anon: false, authed: true })
      expect(raises(url, as('authenticated', reserve('cs_x', ['digital', 1]), BUYER))).toBe(true)
    })
  })

  it('runs twice safely, and the DOWN block undoes it', async () => {
    await withMigrated('t226_rerun', (url) => {
      applyFile(url, MIGRATION)
      expect(count(url, 'orders', 'authenticated', BUYER)).toBe(1)

      const down = fs
        .readFileSync(MIGRATION, 'utf8')
        .split('\n')
        .filter((l) => /^--\s{3}(DROP|ALTER)/.test(l))
        .map((l) => l.replace(/^--\s{3}/, ''))
        .join('\n')
      exec(url, down)
      const left = query(url, `SELECT 1 FROM pg_tables WHERE tablename IN ('orders','seller_orders','order_items','order_events')`)
      expect(left).toHaveLength(0)
      const fns = query(url, `SELECT 1 FROM pg_proc WHERE proname IN
        ('reserve_stock','commit_reservation','release_reservation','mark_order_paid','cancel_pending_order',
         'seller_order_ship_to','order_events_append_only')`)
      expect(fns).toHaveLength(0)
      // The catalog is untouched.
      expect(qty(url, 'sellable')).toBe(3)
    })
  })
})
