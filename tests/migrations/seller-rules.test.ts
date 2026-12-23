// =============================================================================
// Migration test: 20270120000000_seller_rules.sql
// =============================================================================
// Ticket 486, three Seller Agreement rules. What this pins:
//
//   * 21.1: a strike counts for 6 months from its own date. The 3rd live one
//     suspends; 2 live and 1 old don't. Clearing removes them and lifts the
//     suspension. A suspension stays when a strike drops off. Strikes from
//     before the table count from the day it ran.
//   * 6.x: a seller is new until 90 days after the first approval AND 10
//     shipped orders, and a new seller's payout waits the extra days.
//   * 6.4: what is open per seller and what to hold for it; the hold comes off
//     other payouts once; two open things release nothing; when they close the
//     money is due, the seller's owed refunds come out of it first, and it is
//     released once.
//   * Tables and functions are service role only; running it twice is safe and
//     backfills once; the DOWN block in the header undoes it.
//
// Skipped when no local Postgres is reachable (DB_REACHABLE). These tests CREATE
// and DROP databases. The harness must never point at staging or production.
// =============================================================================

import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { DB_REACHABLE, MIGRATIONS_DIR, applyFile, exec, query, raises, withScratchDb } from './helpers'
import { FIXTURE, GRANTS, GROWTH_PAGE, SEED, STRANGER, as } from './catalogFixture'

const file = (name: string) => path.join(MIGRATIONS_DIR, name)
const REVIEW = file('20261224000000_product_review.sql')
const FULFILMENT = file('20261228000000_fulfilment.sql')
const MIGRATION = file('20270120000000_seller_rules.sql')

const BUYER = '22222222-2222-4222-8222-222222222222'
const ORDER = 'c0000000-0000-4000-8000-000000000001'
const PART_A = 'c1000000-0000-4000-8000-00000000000a'
const PART_B = 'c1000000-0000-4000-8000-00000000000b'
const PART_C = 'c1000000-0000-4000-8000-00000000000c'
const PART_D = 'c1000000-0000-4000-8000-00000000000d'
const OTHER_PAGE = 'c3000000-0000-4000-8000-000000000001'

const STORAGE = `
  CREATE SCHEMA IF NOT EXISTS storage;
  CREATE TABLE storage.buckets (
    id text PRIMARY KEY, name text NOT NULL, public boolean DEFAULT false,
    file_size_limit bigint, allowed_mime_types text[]
  );
  CREATE TABLE storage.objects (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text REFERENCES storage.buckets(id),
    name text NOT NULL, owner uuid
  );
  ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
  GRANT USAGE ON SCHEMA storage TO anon, authenticated;
  GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects, storage.buckets TO anon, authenticated;
`

const SUPABASE_DEFAULTS = `
  DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
  END $$;
  GRANT USAGE ON SCHEMA public TO service_role;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;
  INSERT INTO profiles VALUES ('${BUYER}');
`

const order = (id: string, ref: string, cents: number) => `
  INSERT INTO orders (id, public_ref, profile_id, email, transfer_group, items_cents, shipping_cents, tax_cents,
                      total_cents, terms_version, status, paid_at, stripe_payment_intent_id)
  VALUES ('${id}', '${ref}', '${BUYER}', 'buyer@example.com', '${id}', ${cents}, 0, 0,
          ${cents}, '2026-12-11', 'paid', now(), 'pi_' || '${ref}');`

// Order 1 has two shops: part A (the Growth page), 5,500 goods, tax 385,
// payout 4,880; part B (another page), 1,500 goods, tax 105, payout 1,330.
// Parts C and D are the Growth page's own later orders, ready to pay out.
const ORDERS_ROWS = `
  INSERT INTO listings (id, owner_user_id, tier) VALUES ('${OTHER_PAGE}', '${STRANGER}', 'growth');
  ${order(ORDER, 'BQ-7K3M9QX3', 7490)}
  ${order('c0000000-0000-4000-8000-000000000003', 'BQ-7K3M9QX4', 1900)}
  ${order('c0000000-0000-4000-8000-000000000004', 'BQ-7K3M9QX5', 3300)}
  INSERT INTO seller_orders (id, order_id, listing_id, items_cents, shipping_cents, tax_cents, fee_bps, fee_cents,
                             stripe_fee_share_cents, transfer_amount_cents, ship_by)
  VALUES ('${PART_A}', '${ORDER}', '${GROWTH_PAGE}', 5000, 500, 385, 800, 440, 180, 4880, '2026-12-16'),
         ('${PART_B}', '${ORDER}', '${OTHER_PAGE}', 1000, 500, 105, 800, 120, 50, 1330, '2026-12-17'),
         ('${PART_C}', 'c0000000-0000-4000-8000-000000000003', '${GROWTH_PAGE}', 1900, 0, 0, 800, 150, 50, 1700, '2026-12-17'),
         ('${PART_D}', 'c0000000-0000-4000-8000-000000000004', '${GROWTH_PAGE}', 3300, 0, 0, 800, 250, 50, 3000, '2026-12-17');
`

async function withMigrated(name: string, fn: (url: string) => void, before = ''): Promise<void> {
  await withScratchDb(name, (url) => {
    exec(url, FIXTURE + STORAGE)
    applyFile(url, file('20261222000000_marketplace_catalog.sql'))
    exec(url, GRANTS)
    exec(url, SEED)
    exec(url, SUPABASE_DEFAULTS)
    applyFile(url, file('20261223000000_product_editor.sql'))
    applyFile(url, REVIEW)
    applyFile(url, file('20261227000000_orders.sql'))
    applyFile(url, FULFILMENT)
    applyFile(url, file('20261229000000_buyer_protection.sql'))
    applyFile(url, file('20270103000000_dispute_lost_cancel.sql'))
    applyFile(url, file('20270104000000_shop_sweep_money.sql'))
    if (before) exec(url, before)
    applyFile(url, MIGRATION)
    applyFile(url, MIGRATION)
    exec(url, ORDERS_ROWS)
    fn(url)
  })
}

const one = (url: string, sql: string) => exec(url, sql).trim().split('\n').pop() ?? ''

const strike = (url: string) => one(url, `SELECT strikes || ',' || suspended_now FROM seller_add_strike('${OTHER_PAGE}', 'test');`)
const live = (url: string) =>
  Number(one(url, `SELECT coalesce((SELECT strikes FROM seller_live_strikes(ARRAY['${OTHER_PAGE}']::uuid[])), 0);`))
const suspended = (url: string) =>
  one(url, `SELECT suspended_at IS NOT NULL FROM seller_status WHERE listing_id = '${OTHER_PAGE}';`) === 't'

const openCase = (url: string, part: string) =>
  exec(url, `INSERT INTO order_cases (seller_order_id, order_id, kind, buyer_note, respond_by)
             SELECT id, order_id, 'not_received', 'where is it', now() + interval '3 days' FROM seller_orders WHERE id = '${part}'`)
const closeCases = (url: string) =>
  exec(url, `UPDATE order_cases SET status = 'resolved_no_refund', resolved_at = now()`)
const openDispute = (url: string, fee = 0) =>
  exec(url, `INSERT INTO order_disputes (stripe_dispute_id, order_id, amount_cents, fee_cents, status)
             VALUES ('dp_1', '${ORDER}', 7490, ${fee}, 'needs_response')`)
const problems = (url: string, listing = GROWTH_PAGE) =>
  query<{ n: number; hold: number }>(
    url,
    `SELECT open_count AS n, hold_cents AS hold FROM seller_open_problems(ARRAY['${listing}']::uuid[])`
  )[0]
const ready = (url: string) =>
  exec(url, `UPDATE seller_orders SET transfer_status = 'eligible' WHERE id IN ('${PART_C}', '${PART_D}')`)
const apply = (url: string, part: string) => Number(one(url, `SELECT apply_seller_holdback('${part}');`))
const held = (url: string) =>
  query<{ part: string; held: number; recovered: number; status: string; tr: string | null }>(
    url,
    `SELECT seller_order_id AS part, held_cents AS held, recovered_cents AS recovered, status, transfer_id AS tr
     FROM seller_holdbacks ORDER BY created_at, id`
  )
const due = (url: string) =>
  query<{ part: string }>(url, `SELECT seller_order_id AS part FROM seller_holdbacks_due(now())`).map((r) => r.part)
const holdId = (url: string, part: string) =>
  one(url, `SELECT id FROM seller_holdbacks WHERE seller_order_id = '${part}';`)

describe.skipIf(!DB_REACHABLE)('migration 20270120000000_seller_rules', () => {
  it('21.1: strikes count for 6 months, and the 3rd live one suspends', async () => {
    await withMigrated('t486_strikes', (url) => {
      expect(strike(url)).toBe('1,false')
      expect(strike(url)).toBe('2,false')
      // The first one is now over 6 months old.
      exec(url, `UPDATE seller_strikes SET created_at = now() - interval '6 months 1 day'
                 WHERE id = (SELECT id FROM seller_strikes ORDER BY created_at LIMIT 1)`)
      expect(live(url)).toBe(1)
      expect(strike(url)).toBe('2,false')
      expect(suspended(url)).toBe(false)
      expect(strike(url)).toBe('3,true')
      expect(suspended(url)).toBe(true)
      // A 4th doesn't suspend again.
      expect(strike(url)).toBe('4,false')

      // Dropping off doesn't lift the suspension; the founder does.
      exec(url, `UPDATE seller_strikes SET created_at = now() - interval '7 months'`)
      expect(live(url)).toBe(0)
      expect(suspended(url)).toBe(true)
      expect(one(url, `SELECT strikes || ',' || was_suspended FROM seller_clear_strikes('${OTHER_PAGE}');`)).toBe('0,true')
      expect(suspended(url)).toBe(false)

      strike(url)
      expect(one(url, `SELECT strikes || ',' || was_suspended FROM seller_clear_strikes('${OTHER_PAGE}');`)).toBe('1,false')
      expect(live(url)).toBe(0)
      expect(strike(url)).toBe('1,false')
    })
  })

  it('21.1: strikes from before the table count from the day it ran, once', async () => {
    await withMigrated(
      't486_backfill',
      (url) => {
        const rows = query<{ n: number; s: number }>(
          url,
          `SELECT (SELECT count(*) FROM seller_strikes WHERE listing_id = '${GROWTH_PAGE}')::int AS n,
                  coalesce((SELECT strikes FROM seller_live_strikes(NULL) WHERE listing_id = '${GROWTH_PAGE}'), 0) AS s`
        )[0]
        // The migration ran twice in the harness: still 2.
        expect(rows).toEqual({ n: 2, s: 2 })
      },
      `INSERT INTO seller_status (listing_id, strikes) VALUES ('${GROWTH_PAGE}', 2)
       ON CONFLICT (listing_id) DO UPDATE SET strikes = 2;`
    )
  })

  it('new seller: 90 days and 10 shipped orders, whichever ends later', async () => {
    await withMigrated('t486_new', (url) => {
      const isNew = () => one(url, `SELECT seller_is_new('${OTHER_PAGE}');`) === 't'
      const listed = () => one(url, `SELECT count(*) FROM sellers_new(ARRAY['${OTHER_PAGE}','${OTHER_PAGE}']::uuid[]);`)
      expect(isNew()).toBe(true) // never approved

      exec(url, `SELECT * FROM seller_record_approval('${OTHER_PAGE}')`)
      const since = one(url, `SELECT selling_since FROM seller_status WHERE listing_id = '${OTHER_PAGE}';`)
      expect(since).not.toBe('')
      // More approvals keep the first date, and being trusted isn't enough.
      exec(url, `SELECT * FROM seller_record_approval('${OTHER_PAGE}'); SELECT * FROM seller_record_approval('${OTHER_PAGE}');`)
      expect(one(url, `SELECT trust || '|' || selling_since FROM seller_status WHERE listing_id = '${OTHER_PAGE}';`)).toBe(
        `trusted|${since}`
      )
      expect(isNew()).toBe(true)

      const shipped = (from: number, to: number) =>
        exec(
          url,
          `INSERT INTO orders (id, public_ref, profile_id, email, transfer_group, items_cents, shipping_cents, tax_cents,
                               total_cents, terms_version, status, paid_at)
           SELECT ('d0000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid, 'BQ-7K3M9Q' || (g + 21), '${BUYER}', 'b@example.com',
                  'g' || g, 100, 0, 0, 100, '2026-12-11', 'paid', now() FROM generate_series(${from}, ${to}) g;
           INSERT INTO seller_orders (order_id, listing_id, items_cents, shipping_cents, tax_cents, fee_bps, fee_cents,
                                      stripe_fee_share_cents, transfer_amount_cents, ship_by, fulfillment_status, shipped_at)
           SELECT ('d0000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid, '${OTHER_PAGE}', 100, 0, 0, 800, 8, 2, 90,
                  '2026-12-17', 'shipped', now() FROM generate_series(${from}, ${to}) g;`
        )
      shipped(1, 9)
      exec(url, `UPDATE seller_status SET selling_since = now() - interval '91 days' WHERE listing_id = '${OTHER_PAGE}'`)
      expect(isNew()).toBe(true) // 90 days, 9 shipped

      // The 10th order is still one of the first 10: it waits the 7 days.
      expect(one(url, `SELECT ship_seller_order('${PART_B}', 'usps', '9400111899223344556677', 7);`)).toBe('t')
      const wait = () =>
        one(url, `SELECT round(extract(epoch FROM release_after - shipped_at) / 86400) FROM seller_orders WHERE id = '${PART_B}';`)
      expect(wait()).toBe('7')
      expect(isNew()).toBe(false)
      expect(listed()).toBe('0')

      // 10 shipped but under 90 days: still new.
      exec(url, `UPDATE seller_status SET selling_since = now() - interval '89 days' WHERE listing_id = '${OTHER_PAGE}'`)
      expect(isNew()).toBe(true)
      expect(listed()).toBe('1')

      // Neither: no extra wait.
      shipped(10, 10)
      exec(url, `UPDATE seller_status SET selling_since = now() - interval '91 days' WHERE listing_id = '${OTHER_PAGE}';
                 UPDATE seller_orders SET fulfillment_status = 'to_ship', shipped_at = NULL, transfer_status = 'held' WHERE id = '${PART_B}'`)
      expect(one(url, `SELECT ship_seller_order('${PART_B}', 'usps', '9400111899223344556677', 7);`)).toBe('t')
      expect(wait()).toBe('0')
      expect(one(url, `SELECT detail->>'new_seller' FROM order_events WHERE kind = 'shipped' ORDER BY created_at DESC LIMIT 1;`)).toBe('false')
    })
  })

  it('selling_since is filled from the first approved product', async () => {
    await withMigrated(
      't486_since',
      (url) => {
        expect(
          one(url, `SELECT ss.selling_since = (SELECT min(approved_at) FROM marketplace_products WHERE listing_id = ss.listing_id)
                    FROM seller_status ss WHERE ss.listing_id = '${GROWTH_PAGE}';`)
        ).toBe('t')
      },
      `INSERT INTO seller_status (listing_id) VALUES ('${GROWTH_PAGE}') ON CONFLICT DO NOTHING;
       UPDATE marketplace_products SET approved_at = '2026-10-01' WHERE listing_id = '${GROWTH_PAGE}' AND name = 'sellable';`
    )
  })

  it('6.4: counts what is open and works out the hold', async () => {
    await withMigrated('t486_problems', (url) => {
      expect(problems(url)).toBeUndefined()
      // A refund of A would cost 5,500. Its own unpaid 4,880 waits, so 620 and
      // the $15 fee come from elsewhere.
      openCase(url, PART_A)
      expect(problems(url)).toEqual({ n: 1, hold: 620 + 1500 })
      expect(problems(url, OTHER_PAGE)).toBeUndefined()
      // Once A is paid out, all of it does.
      exec(url, `UPDATE seller_orders SET transfer_status = 'paid', transfer_id = 'tr_a', transferred_at = now() WHERE id = '${PART_A}'`)
      expect(problems(url)).toEqual({ n: 1, hold: 5500 + 1500 })
      // A chargeback on the same order is a second problem, for both shops.
      openDispute(url)
      expect(problems(url)).toEqual({ n: 2, hold: 7000 })
      // B's share of the fee: 1,605 of 7,490.
      expect(problems(url, OTHER_PAGE)).toEqual({ n: 1, hold: 170 + 322 })
      closeCases(url)
      expect(problems(url)).toEqual({ n: 1, hold: 5500 + 1179 })
      exec(url, `UPDATE order_disputes SET closed_at = now()`)
      expect(problems(url)).toBeUndefined()
    })
  })

  it('6.4: the hold comes off other payouts once, and is due when it closes', async () => {
    await withMigrated('t486_hold', (url) => {
      ready(url)
      expect(apply(url, PART_C)).toBe(1700) // nothing open, nothing held
      expect(held(url)).toEqual([])

      openCase(url, PART_A) // hold 2,120
      expect(apply(url, PART_C)).toBe(0)
      expect(apply(url, PART_D)).toBe(3000 - 420)
      // A retry sends the same amount.
      expect(apply(url, PART_C)).toBe(0)
      expect(apply(url, PART_D)).toBe(2580)
      expect(held(url)).toEqual([
        { part: PART_C, held: 1700, recovered: 0, status: 'held', tr: null },
        { part: PART_D, held: 420, recovered: 0, status: 'held', tr: null },
      ])
      expect(due(url)).toEqual([])

      closeCases(url)
      expect(due(url)).toEqual([PART_C, PART_D])
      // Not before its retry time.
      exec(url, `UPDATE seller_holdbacks SET retry_at = now() + interval '1 hour' WHERE seller_order_id = '${PART_D}'`)
      expect(due(url)).toEqual([PART_C])

      const id = holdId(url, PART_C)
      // Not without settling first.
      expect(one(url, `SELECT release_seller_holdback('${id}', 'tr_x', now());`)).toBe('f')
      expect(one(url, `SELECT settle_seller_holdback('${id}');`)).toBe('1700')
      expect(one(url, `SELECT settle_seller_holdback('${id}');`)).toBe('1700')
      expect(one(url, `SELECT release_seller_holdback('${id}', 'tr_h', now());`)).toBe('t')
      expect(one(url, `SELECT release_seller_holdback('${id}', 'tr_h', now());`)).toBe('f')
      expect(one(url, `SELECT settle_seller_holdback('${id}');`)).toBe('')
      expect(held(url)[0]).toEqual({ part: PART_C, held: 1700, recovered: 0, status: 'released', tr: 'tr_h' })
      expect(
        query(url, `SELECT kind, detail->>'sent_cents' AS sent FROM order_events WHERE kind LIKE 'holdback%' ORDER BY created_at, kind`)
      ).toEqual([
        { kind: 'holdback', sent: null },
        { kind: 'holdback', sent: null },
        { kind: 'holdback_released', sent: '1700' },
      ])
    })
  })

  it('6.4: two open things release nothing; one keeps only its own hold', async () => {
    await withMigrated('t486_two', (url) => {
      ready(url)
      openCase(url, PART_A)
      apply(url, PART_C)
      apply(url, PART_D)
      openDispute(url)
      expect(due(url)).toEqual([])
      // The case closes; the chargeback holds 620 + 1,179 = 1,799 of 2,120.
      // Letting C's 1,700 go would leave 420, so both stay.
      closeCases(url)
      expect(due(url)).toEqual([])
      // A small real fee: 620 + ceil(100 × 5885 / 7490) = 699. Still over 420.
      exec(url, `UPDATE order_disputes SET fee_cents = 100`)
      expect(problems(url)).toEqual({ n: 1, hold: 699 })
      expect(due(url)).toEqual([])
      // With D holding enough by itself, the older one may go.
      exec(url, `UPDATE seller_holdbacks SET held_cents = 700 WHERE seller_order_id = '${PART_D}'`)
      expect(due(url)).toEqual([PART_C])
    })
  })

  it('6.4: a lost case is paid from the held money first', async () => {
    await withMigrated('t486_lost', (url) => {
      ready(url)
      exec(url, `UPDATE seller_orders SET transfer_status = 'paid', transfer_id = 'tr_a', transferred_at = now() WHERE id = '${PART_A}'`)
      openCase(url, PART_A) // hold 7,000
      expect(apply(url, PART_C)).toBe(0)
      expect(apply(url, PART_D)).toBe(0)
      // Refunded in part, nothing reversed at Stripe: 2,000 owed.
      const refund = one(url, `SELECT begin_refund('${PART_A}', 'case:1', 'case', 'test', '[]'::jsonb, 2000, 0, true, 0, NULL);`)
      exec(url, `SELECT finish_refund('${refund}', 're_1', '', 0);`)
      const owed = () => one(url, `SELECT owed_cents - recovered_cents FROM refunds WHERE id = '${refund}';`)
      expect(owed()).toBe('2000')
      exec(url, `UPDATE order_cases SET status = 'resolved_refund', resolved_at = now()`)

      expect(due(url)).toEqual([PART_C, PART_D])
      expect(one(url, `SELECT settle_seller_holdback('${holdId(url, PART_C)}');`)).toBe('0')
      expect(owed()).toBe('300')
      expect(one(url, `SELECT release_seller_holdback('${holdId(url, PART_C)}', '', now());`)).toBe('t')
      expect(one(url, `SELECT settle_seller_holdback('${holdId(url, PART_D)}');`)).toBe('2700')
      expect(owed()).toBe('0')
      expect(held(url)).toEqual([
        { part: PART_C, held: 1700, recovered: 1700, status: 'released', tr: null },
        { part: PART_D, held: 3000, recovered: 300, status: 'held', tr: null },
      ])
    })
  })

  it('is service role only', async () => {
    await withMigrated('t486_grants', (url) => {
      for (const table of ['seller_strikes', 'seller_holdbacks']) {
        expect(raises(url, as('anon', `SELECT * FROM ${table}`))).toBe(true)
        expect(raises(url, as('authenticated', `SELECT * FROM ${table}`))).toBe(true)
        expect(raises(url, `SET ROLE service_role; SELECT * FROM ${table}`)).toBe(false)
      }
      const fns = query<{ n: string; open: boolean; svc: boolean }>(
        url,
        `SELECT p.proname AS n,
                has_function_privilege('anon', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE') AS open,
                has_function_privilege('service_role', p.oid, 'EXECUTE') AS svc
         FROM pg_proc p WHERE p.proname IN ('seller_live_strikes','seller_add_strike','seller_clear_strikes',
           'seller_record_approval','seller_is_new','sellers_new','ship_seller_order','seller_open_problems',
           'apply_seller_holdback','seller_holdbacks_due','settle_seller_holdback','release_seller_holdback')`
      )
      expect(fns).toHaveLength(12)
      expect(fns.filter((f) => f.open || !f.svc)).toEqual([])
    })
  })

  it('the DOWN block removes what it added and the old functions work again', async () => {
    await withMigrated('t486_down', (url) => {
      strike(url)
      const fn = (from: string, name: string) => {
        const sql = fs.readFileSync(from, 'utf8')
        const start = sql.indexOf(`CREATE OR REPLACE FUNCTION ${name}`)
        return sql.slice(start, sql.indexOf('$$;', start) + 3)
      }
      for (const name of ['seller_record_approval', 'seller_add_strike', 'seller_clear_strikes']) exec(url, fn(REVIEW, name))
      exec(url, fn(FULFILMENT, 'ship_seller_order'))
      const down = fs
        .readFileSync(MIGRATION, 'utf8')
        .split('-- DOWN')[1]!
        .split('\n')
        .filter((l) => /^--\s{3}(DROP|ALTER) .*;$/.test(l))
        .map((l) => l.replace(/^--\s{3}/, ''))
        .join('\n')
      exec(url, down)

      expect(
        query(url, `SELECT proname AS n FROM pg_proc WHERE proname IN ('seller_live_strikes','seller_is_new','sellers_new',
                      'seller_open_problems','apply_seller_holdback','seller_holdbacks_due','settle_seller_holdback','release_seller_holdback')
                    UNION ALL SELECT tablename FROM pg_tables WHERE tablename IN ('seller_strikes','seller_holdbacks')
                    UNION ALL SELECT column_name FROM information_schema.columns WHERE column_name = 'selling_since'`)
      ).toEqual([])
      // The counter carries on from where it was.
      expect(strike(url)).toBe('2,false')
      expect(one(url, `SELECT ship_seller_order('${PART_B}', 'usps', '9400111899223344556677', 7);`)).toBe('t')
    })
  })
})
