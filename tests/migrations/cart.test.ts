// =============================================================================
// Migration test: 20261226000000_cart.sql
// =============================================================================
// Ticket 225. What this pins:
//
//   * The owner reads and writes their own cart and lines; a stranger sees
//     none and cannot add to it; anon reads nothing.
//   * One cart a profile, one line a variant, quantity 1 to 20, 50 lines.
//   * Deleting the profile deletes the cart and its lines (account delete).
//   * Running it twice is safe, and the DOWN block in the header undoes it.
//
// Skipped when no local Postgres is reachable (DB_REACHABLE). These tests CREATE
// and DROP databases. The harness must never point at staging or production.
// =============================================================================

import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { DB_REACHABLE, MIGRATIONS_DIR, applyFile, exec, query, raises, withScratchDb } from './helpers'
import { FIXTURE, GRANTS, OWNER, SEED, STRANGER, as, count } from './catalogFixture'

const CATALOG = path.join(MIGRATIONS_DIR, '20261222000000_marketplace_catalog.sql')
const MIGRATION = path.join(MIGRATIONS_DIR, '20261226000000_cart.sql')

const CART = 'c0000000-0000-4000-8000-000000000001'
// Supabase's default privileges, which reach tables made after the grant.
const CART_GRANTS = `GRANT SELECT, INSERT, UPDATE, DELETE ON carts, cart_items TO authenticated;`
const variant = (name: string) => `(SELECT v.id FROM product_variants v JOIN marketplace_products p ON p.id = v.product_id
  WHERE p.name = '${name}' ORDER BY v.position LIMIT 1)`

async function withMigrated(name: string, fn: (url: string) => void): Promise<void> {
  await withScratchDb(name, (url) => {
    exec(url, FIXTURE)
    applyFile(url, CATALOG)
    exec(url, GRANTS)
    exec(url, SEED)
    applyFile(url, MIGRATION)
    exec(url, CART_GRANTS)
    exec(url, `INSERT INTO carts (id, profile_id) VALUES ('${CART}', '${OWNER}');
               INSERT INTO cart_items (cart_id, variant_id, quantity) VALUES ('${CART}', ${variant('sellable')}, 2);`)
    fn(url)
  })
}

describe.skipIf(!DB_REACHABLE)('migration 20261226000000_cart', () => {
  it('lets the owner read and write their own cart, and nobody else', async () => {
    await withMigrated('t225_rls', (url) => {
      expect(count(url, 'cart_items', 'authenticated', OWNER)).toBe(1)
      expect(count(url, 'carts', 'authenticated', STRANGER)).toBe(0)
      expect(count(url, 'cart_items', 'authenticated', STRANGER)).toBe(0)
      expect(raises(url, as('anon', 'SELECT count(*) FROM carts'))).toBe(true)

      // The owner adds a line; a stranger cannot add to the owner's cart.
      expect(
        raises(url, as('authenticated', `INSERT INTO cart_items (cart_id, variant_id, quantity)
          VALUES ('${CART}', ${variant('digital')}, 1)`))
      ).toBe(false)
      expect(
        raises(url, as('authenticated', `INSERT INTO cart_items (cart_id, variant_id, quantity)
          VALUES ('${CART}', ${variant('draft')}, 1)`, STRANGER))
      ).toBe(true)
      // A stranger cannot make a cart in someone else's name, but can make their own.
      expect(raises(url, as('authenticated', `INSERT INTO carts (profile_id) VALUES ('${OWNER}')`, STRANGER))).toBe(true)
      expect(raises(url, as('authenticated', `INSERT INTO carts (profile_id) VALUES ('${STRANGER}')`, STRANGER))).toBe(false)
      // A stranger's update touches nothing.
      exec(url, as('authenticated', `UPDATE cart_items SET quantity = 9`, STRANGER))
      expect(query<{ q: number }>(url, `SELECT max(quantity) AS q FROM cart_items`)[0]!.q).toBe(2)
    })
  })

  it('keeps one cart a profile, one line a variant, 1 to 20, 50 lines', async () => {
    await withMigrated('t225_checks', (url) => {
      expect(raises(url, `INSERT INTO carts (profile_id) VALUES ('${OWNER}')`)).toBe(true)
      expect(raises(url, `INSERT INTO cart_items (cart_id, variant_id, quantity) VALUES ('${CART}', ${variant('sellable')}, 1)`)).toBe(true)
      expect(raises(url, `UPDATE cart_items SET quantity = 0`)).toBe(true)
      expect(raises(url, `UPDATE cart_items SET quantity = 21`)).toBe(true)
      expect(raises(url, `UPDATE cart_items SET quantity = 20`)).toBe(false)

      // Fill to 50 lines with throwaway variants, then the 51st is refused.
      exec(url, `INSERT INTO product_variants (product_id, price_cents, quantity, position)
                 SELECT p.id, 100, 1, g FROM marketplace_products p, generate_series(10, 60) g WHERE p.name = 'draft';
                 INSERT INTO cart_items (cart_id, variant_id, quantity)
                 SELECT '${CART}', v.id, 1 FROM product_variants v JOIN marketplace_products p ON p.id = v.product_id
                 WHERE p.name = 'draft' AND v.position BETWEEN 10 AND 58;`)
      expect(query<{ n: number }>(url, `SELECT count(*)::int AS n FROM cart_items`)[0]!.n).toBe(50)
      expect(
        raises(url, `INSERT INTO cart_items (cart_id, variant_id, quantity)
          SELECT '${CART}', v.id, 1 FROM product_variants v JOIN marketplace_products p ON p.id = v.product_id
          WHERE p.name = 'draft' AND v.position = 60`)
      ).toBe(true)
    })
  })

  it('deletes the cart and its lines with the account, and lines with a deleted variant', async () => {
    await withMigrated('t225_cascade', (url) => {
      exec(url, `DELETE FROM product_variants WHERE id = ${variant('sellable')}`)
      expect(query<{ n: number }>(url, `SELECT count(*)::int AS n FROM cart_items`)[0]!.n).toBe(0)
      exec(url, `INSERT INTO cart_items (cart_id, variant_id, quantity) VALUES ('${CART}', ${variant('digital')}, 1)`)
      exec(url, `DELETE FROM profiles WHERE id = '${OWNER}'`)
      expect(query<{ n: number }>(url, `SELECT (SELECT count(*) FROM carts)::int + (SELECT count(*) FROM cart_items)::int AS n`)[0]!.n).toBe(0)
    })
  })

  it('is safe to run twice', async () => {
    await withMigrated('t225_twice', (url) => {
      applyFile(url, MIGRATION)
      expect(count(url, 'cart_items', 'authenticated', OWNER)).toBe(1)
    })
  })

  it('the DOWN block removes what it added', async () => {
    await withMigrated('t225_down', (url) => {
      const down = fs
        .readFileSync(MIGRATION, 'utf8')
        .split('-- DOWN')[1]!
        .split('\n')
        .filter((l) => /^--\s{3}/.test(l))
        .map((l) => l.replace(/^--\s{3}/, ''))
        .join('\n')
      exec(url, down)
      const left = query<{ n: string }>(
        url,
        `SELECT table_name AS n FROM information_schema.tables WHERE table_name IN ('carts', 'cart_items')
         UNION ALL SELECT proname FROM pg_proc WHERE proname = 'cart_items_line_cap'`
      )
      expect(left).toEqual([])
    })
  })
})
