// =============================================================================
// Migration test: 20261229000000_buyer_protection.sql
// =============================================================================
// Ticket 228. What this pins:
//
//   * begin_refund: one row per request key, a failed row reopens, never more
//     than the part has left (in cents and per line).
//   * finish_refund before the transfer: the seller's share comes off the
//     transfer and the rest is owed (fees-and-payouts §7: 5,500 goods, 4,880
//     transfer → 620 owed). After the transfer: the reversal counts, the rest
//     is owed. On our error nothing is owed and the seller is still paid.
//   * apply_seller_offset takes open debts off the next transfer, once.
//   * mark_part_transferred moves an amount Stripe sent before a refund cut
//     it from reduced to owed.
//   * Downloads: one grant per digital line, flagged files left out, 5 uses,
//     then 'download_limit'; a reset keeps the first-download time.
//   * Cases: one open case per part; none on a refunded order.
//   * RLS: the shopper and the seller read their own rows, a stranger none.
//   * The functions are service_role only; running twice is safe; the DOWN
//     block in the header undoes it.
//
// Skipped when no local Postgres is reachable (DB_REACHABLE). These tests CREATE
// and DROP databases. The harness must never point at staging or production.
// =============================================================================

import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { DB_REACHABLE, MIGRATIONS_DIR, applyFile, exec, query, raises, withScratchDb } from './helpers'
import { FIXTURE, GRANTS, GROWTH_PAGE, OWNER, SEED, STRANGER, as } from './catalogFixture'

const CATALOG = path.join(MIGRATIONS_DIR, '20261222000000_marketplace_catalog.sql')
const ORDERS = path.join(MIGRATIONS_DIR, '20261227000000_orders.sql')
const FULFILMENT = path.join(MIGRATIONS_DIR, '20261228000000_fulfilment.sql')
const MIGRATION = path.join(MIGRATIONS_DIR, '20261229000000_buyer_protection.sql')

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
    applyFile(url, MIGRATION)
    exec(url, PAID_ORDER)
    await fn(url)
  })
}

const one = (url: string, sql: string) => exec(url, sql).trim().split('\n').pop() ?? ''

const begin = (part: string, key: string, goods: number, tax: number, opts: { items?: string; sellerPays?: boolean; fee?: number } = {}) =>
  `SELECT begin_refund('${part}', '${key}', 'seller', 'test', '${opts.items ?? '[]'}'::jsonb, ${goods}, ${tax},
                       ${opts.sellerPays ?? true}, ${opts.fee ?? 0}, NULL);`
const finish = (id: string, reversed = 0, reversal = '') =>
  `SELECT finish_refund('${id}', 're_${id.slice(0, 8)}', '${reversal}', ${reversed});`

type Refund = { reduced: number; reversed: number; owed: number; recovered: number; status: string; done: boolean }
const refund = (url: string, id: string) =>
  query<Refund>(url, `SELECT reduced_cents AS reduced, reversed_cents AS reversed, owed_cents AS owed,
                             recovered_cents AS recovered, status, recovered_from_seller AS done
                      FROM refunds WHERE id = '${id}'`)[0]!
const part = (url: string, id: string) =>
  query<{ ts: string; amount: number; refunded: number }>(url,
    `SELECT transfer_status AS ts, transfer_amount_cents AS amount, refunded_cents AS refunded
     FROM seller_orders WHERE id = '${id}'`)[0]!
const orderStatus = (url: string) => query<{ s: string }>(url, `SELECT status AS s FROM orders WHERE id = '${ORDER}'`)[0]!.s

describe.skipIf(!DB_REACHABLE)('migration 20261229000000_buyer_protection', () => {
  it('refunds before the transfer: the transfer shrinks, the kept fee is owed', async () => {
    await withMigrated('t228_before', (url) => {
      const id = one(url, begin(PART_A, 'cancel:a', 5500, 385))
      expect(one(url, begin(PART_A, 'cancel:a', 5500, 385))).toBe(id) // same key, same row
      expect(raises(url, begin(PART_A, 'other', 1, 0))).toBe(true) // nothing left while it's pending

      exec(url, finish(id))
      expect(refund(url, id)).toEqual({ reduced: 4880, reversed: 0, owed: 620, recovered: 0, status: 'succeeded', done: false })
      expect(part(url, PART_A)).toEqual({ ts: 'canceled', amount: 0, refunded: 5885 })
      expect(orderStatus(url)).toBe('partially_refunded')

      // Finishing twice changes nothing.
      expect(JSON.parse(one(url, finish(id))).changed).toBe(false)
      expect(part(url, PART_A).refunded).toBe(5885)

      // 227's cancel still runs after it, and the order is refunded once B is too.
      expect(one(url, `SELECT cancel_seller_order('${PART_A}', 'buyer_request', 're_x', 5885);`)).toBe('t')
      const b = one(url, begin(PART_B, 'cancel:b', 1500, 105))
      exec(url, finish(b))
      expect(orderStatus(url)).toBe('refunded')
    })
  })

  it('refunds after the transfer: the reversal counts, the rest is owed', async () => {
    await withMigrated('t228_after', (url) => {
      exec(url, `UPDATE seller_orders SET transfer_status = 'paid', transfer_id = 'tr_b' WHERE id = '${PART_B}'`)
      const id = one(url, begin(PART_B, 'r:b', 1500, 105))
      exec(url, finish(id, 1330, 'trr_1'))
      expect(refund(url, id)).toMatchObject({ reduced: 0, reversed: 1330, owed: 170 })
      expect(part(url, PART_B)).toEqual({ ts: 'paid', amount: 1330, refunded: 1605 })
    })
  })

  it('refunds by line, never more than was bought', async () => {
    await withMigrated('t228_items', (url) => {
      const line = (n: number) => `[{"order_item_id":"${LINE_A}","quantity":${n}}]`
      expect(raises(url, begin(PART_A, 'i:3', 2000, 154, { items: line(3) }))).toBe(true)
      const first = one(url, begin(PART_A, 'i:1', 2000, 154, { items: line(1) }))
      exec(url, finish(first))
      expect(refund(url, first)).toMatchObject({ reduced: 2000, owed: 0 })
      expect(part(url, PART_A)).toEqual({ ts: 'held', amount: 2880, refunded: 2154 })
      expect(orderStatus(url)).toBe('partially_refunded')
      expect(raises(url, begin(PART_A, 'i:2', 2000, 154, { items: line(2) }))).toBe(true)
      expect(raises(url, begin(PART_A, 'i:1b', 2000, 154, { items: line(1) }))).toBe(false)
      // Another part's line is refused.
      expect(raises(url, begin(PART_B, 'i:x', 100, 0, { items: line(1) }))).toBe(true)
      // A part refunded before this table (227's cancel) has nothing left.
      exec(url, `UPDATE seller_orders SET refunded_cents = 1605 WHERE id = '${PART_B}'`)
      expect(raises(url, begin(PART_B, 'legacy', 1, 0))).toBe(true)
    })
  })

  it('reopens a failed refund, and frees its amount meanwhile', async () => {
    await withMigrated('t228_failed', (url) => {
      const id = one(url, begin(PART_B, 'f:1', 1500, 105))
      expect(one(url, `SELECT fail_refund('${id}', 'card_declined');`)).toBe('t')
      expect(one(url, `SELECT fail_refund('${id}', 'again');`)).toBe('f')
      expect(raises(url, begin(PART_B, 'f:2', 1500, 105))).toBe(false)
      exec(url, `SELECT fail_refund(id, 'x') FROM refunds WHERE request_key = 'f:2'`)
      expect(one(url, begin(PART_B, 'f:1', 1500, 105))).toBe(id)
      expect(refund(url, id).status).toBe('pending')
    })
  })

  it('on our error the seller owes nothing and is still paid', async () => {
    await withMigrated('t228_ours', (url) => {
      const id = one(url, begin(PART_B, 'ours', 1500, 105, { sellerPays: false }))
      exec(url, finish(id))
      expect(refund(url, id)).toMatchObject({ reduced: 0, owed: 0, done: true })
      expect(part(url, PART_B)).toEqual({ ts: 'held', amount: 1330, refunded: 1605 })
    })
  })

  it('offsets open debts against the next transfer, once', async () => {
    await withMigrated('t228_offset', (url) => {
      // A paid-out part on the Growth page gets refunded: 5,500 owed less a 4,880 reversal.
      exec(url, `UPDATE seller_orders SET transfer_status = 'paid' WHERE id = '${PART_A}'`)
      const debt = one(url, begin(PART_A, 'd', 5500, 385, { fee: 1500 }))
      exec(url, finish(debt, 4880, 'trr_a'))
      expect(refund(url, debt).owed).toBe(2120) // 620 + the 1,500 dispute fee

      // The page's next part: 3,000 transfer.
      const NEXT = 'c1000000-0000-4000-8000-0000000000ff'
      const NEXT_ORDER = 'c0000000-0000-4000-8000-0000000000ff'
      exec(url, `INSERT INTO orders (id, public_ref, profile_id, email, transfer_group, items_cents, shipping_cents,
                   tax_cents, total_cents, terms_version, status, paid_at)
                 VALUES ('${NEXT_ORDER}', 'BQ-7K3M9QX4', '${BUYER}', 'buyer@example.com', '${NEXT_ORDER}', 3300, 0, 0,
                         3300, '2026-12-11', 'paid', now())`)
      exec(url, `INSERT INTO seller_orders (id, order_id, listing_id, items_cents, shipping_cents, tax_cents, fee_bps,
                   fee_cents, stripe_fee_share_cents, transfer_amount_cents, ship_by, transfer_status)
                 VALUES ('${NEXT}', '${NEXT_ORDER}', '${GROWTH_PAGE}', 3300, 0, 0, 800, 264, 36, 3000, '2026-12-20', 'eligible')`)
      expect(one(url, `SELECT apply_seller_offset('${NEXT}');`)).toBe('880')
      expect(one(url, `SELECT apply_seller_offset('${NEXT}');`)).toBe('880')
      expect(refund(url, debt)).toMatchObject({ recovered: 2120, done: true })
      expect(query(url, `SELECT 1 FROM order_events WHERE kind = 'offset'`)).toHaveLength(1)
      // The other page's transfer is untouched.
      exec(url, `UPDATE seller_orders SET transfer_status = 'eligible' WHERE id = '${PART_B}'`)
      expect(one(url, `SELECT apply_seller_offset('${PART_B}');`)).toBe('1330')
    })
  })

  it('moves a refund cut Stripe already sent from reduced to owed', async () => {
    await withMigrated('t228_inflight', (url) => {
      exec(url, `UPDATE seller_orders SET transfer_status = 'eligible' WHERE id = '${PART_B}'`)
      const id = one(url, begin(PART_B, 'mid', 500, 35))
      exec(url, finish(id))
      expect(part(url, PART_B).amount).toBe(830)
      // The job read 1,330 before the refund and Stripe sent that.
      expect(one(url, `SELECT mark_part_transferred('${PART_B}', 'tr_b', 1330, now());`)).toBe('paid')
      expect(refund(url, id)).toMatchObject({ reduced: 0, owed: 500 })
      expect(part(url, PART_B)).toMatchObject({ ts: 'paid', amount: 1330 })
      expect(one(url, `SELECT mark_part_transferred('${PART_B}', 'tr_b', 1330, now());`)).toBe('moved')
    })
  })

  it('grants downloads once, counts to 5, and resets', async () => {
    await withMigrated('t228_downloads', (url) => {
      expect(one(url, `SELECT grant_downloads('${ORDER}');`)).toBe('1')
      expect(one(url, `SELECT grant_downloads('${ORDER}');`)).toBe('0')
      const [g] = query<{ id: string; files: { filename: string }[] }>(url, `SELECT id, files FROM download_grants`)
      expect(g!.files.map((f) => f.filename)).toEqual(['book.pdf']) // the flagged file is left out

      for (let i = 1; i <= 5; i++) expect(one(url, `SELECT use_download('${g!.id}');`)).toBe(String(i))
      expect(raises(url, `SELECT use_download('${g!.id}');`)).toBe(true)
      expect(query(url, `SELECT 1 FROM order_events WHERE kind = 'first_download'`)).toHaveLength(1)

      expect(one(url, `SELECT reset_download_grant('${g!.id}');`)).toBe('t')
      const [after] = query<{ n: number; first: boolean }>(url,
        `SELECT download_count AS n, first_download_at IS NOT NULL AS first FROM download_grants`)
      expect(after).toEqual({ n: 0, first: true })

      // A pending order gets none.
      exec(url, `DELETE FROM download_grants; UPDATE orders SET status = 'pending'`)
      expect(one(url, `SELECT grant_downloads('${ORDER}');`)).toBe('0')
    })
  })

  it('opens one case per part, never on a refunded order', async () => {
    await withMigrated('t228_cases', (url) => {
      const open = (kind = 'not_received') =>
        one(url, `SELECT open_order_case('${PART_A}', '${kind}', 'Nothing came', '{}', now() + interval '3 days');`)
      const id = open()
      expect(id).toMatch(/^[0-9a-f-]{36}$/)
      expect(open('not_as_described')).toBe('')
      exec(url, `UPDATE order_cases SET status = 'resolved_no_refund', resolved_at = now() WHERE id = '${id}'`)
      expect(open('not_as_described')).toMatch(/^[0-9a-f-]{36}$/)
      expect(raises(url, `SELECT open_order_case('${PART_B}', 'whim', 'x', '{}', now());`)).toBe(true)
      expect(raises(url, `UPDATE order_cases SET status = 'resolved_refund' WHERE id = '${id}' AND false;
                          UPDATE order_cases SET status = 'resolved_refund', resolved_at = NULL`)).toBe(true)
      exec(url, `UPDATE orders SET status = 'refunded'`)
      expect(raises(url, `SELECT open_order_case('${PART_B}', 'not_received', 'x', '{}', now());`)).toBe(true)
      expect(raises(url, `INSERT INTO moderation_queue (queue_type) VALUES ('order_case')`)).toBe(false)
    })
  })

  it('lets the shopper and the seller read their own rows, a stranger none', async () => {
    await withMigrated('t228_rls', (url) => {
      const a = one(url, begin(PART_A, 'rls:a', 100, 0))
      const b = one(url, begin(PART_B, 'rls:b', 100, 0))
      exec(url, `${finish(a)} ${finish(b)} SELECT grant_downloads('${ORDER}');
                 SELECT open_order_case('${PART_A}', 'not_received', 'x', '{}', now());`)
      const n = (from: string, uid: string) =>
        Number(one(url, as('authenticated', `SELECT count(*) FROM ${from};`, uid)))
      expect([n('refunds', BUYER), n('download_grants', BUYER), n('order_cases', BUYER)]).toEqual([2, 1, 1])
      // OWNER owns the Growth page (part A); STRANGER owns part B's page.
      expect([n('refunds', OWNER), n('order_cases', OWNER), n('download_grants', OWNER)]).toEqual([1, 1, 0])
      expect([n('refunds', STRANGER), n('order_cases', STRANGER)]).toEqual([1, 0])
      expect(raises(url, as('authenticated', `SELECT count(*) FROM order_disputes;`, BUYER))).toBe(true)
      expect(raises(url, as('authenticated', `UPDATE download_grants SET download_count = 0;`, BUYER))).toBe(true)
      expect(raises(url, as('authenticated', `SELECT use_download(id) FROM download_grants;`, BUYER))).toBe(true)
    })
  })

  it('keeps every new function to the service role', async () => {
    await withMigrated('t228_grants', (url) => {
      const sigs = [
        'begin_refund(uuid, text, text, text, jsonb, integer, integer, boolean, integer, uuid)',
        'finish_refund(uuid, text, text, integer)',
        'fail_refund(uuid, text)',
        'apply_seller_offset(uuid)',
        'mark_part_transferred(uuid, text, integer, timestamptz)',
        'grant_downloads(uuid)',
        'use_download(uuid)',
        'reset_download_grant(uuid)',
        'open_order_case(uuid, text, text, text[], timestamptz)',
      ]
      for (const sig of sigs) {
        const [g] = query<Record<string, boolean>>(url,
          `SELECT has_function_privilege('anon', '${sig}', 'EXECUTE') AS anon,
                  has_function_privilege('authenticated', '${sig}', 'EXECUTE') AS authed,
                  has_function_privilege('public', '${sig}', 'EXECUTE') AS pub,
                  has_function_privilege('service_role', '${sig}', 'EXECUTE') AS service`)
        expect(g, sig).toEqual({ anon: false, authed: false, pub: false, service: true })
      }
    })
  })

  it('runs twice safely, and the DOWN block undoes it', async () => {
    await withMigrated('t228_rerun', (url) => {
      applyFile(url, MIGRATION)
      const id = one(url, begin(PART_B, 'down', 100, 0))
      exec(url, finish(id))
      exec(url, `SELECT cancel_seller_order('${PART_A}', 'buyer_request', 're_1', 1);`)

      const down = fs
        .readFileSync(MIGRATION, 'utf8')
        .split('\n')
        .filter((l) => /^--\s{3}(DROP|ALTER|UPDATE|DELETE)/.test(l))
        .map((l) => l.replace(/^--\s{3}/, ''))
        .join('\n')
      exec(url, down)
      const tables = query(url, `SELECT 1 FROM information_schema.tables WHERE table_name IN
        ('refunds', 'download_grants', 'order_cases', 'order_disputes', 'order_dispute_notes')`)
      expect(tables).toHaveLength(0)
      const cols = query(url, `SELECT 1 FROM information_schema.columns
        WHERE table_name = 'seller_orders' AND column_name IN ('offset_cents', 'offset_applied_at')`)
      expect(cols).toHaveLength(0)
      const fns = query(url, `SELECT 1 FROM pg_proc WHERE proname IN ('begin_refund', 'finish_refund', 'fail_refund',
        'apply_seller_offset', 'mark_part_transferred', 'grant_downloads', 'use_download', 'reset_download_grant',
        'open_order_case')`)
      expect(fns).toHaveLength(0)
      // 226 and 227 are untouched.
      expect(query(url, `SELECT 1 FROM seller_orders`)).toHaveLength(2)
      expect(query<{ r: string }>(url, `SELECT cancel_reason AS r FROM seller_orders WHERE id = '${PART_A}'`)[0]!.r).toBe('admin')
    })
  })
})
