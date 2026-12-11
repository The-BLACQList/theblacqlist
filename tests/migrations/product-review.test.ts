// =============================================================================
// Migration test: 20261224000000_product_review.sql
// =============================================================================
// Ticket 223 as amended by 355. What this pins:
//
//   * A hidden product (3 open reports, or a late Proof Photo) leaves the
//     purchasable view and its public images, and comes back when cleared.
//   * A seller can't set or clear hidden_at, on insert or update.
//   * A rejected product never shows.
//   * 3 strikes suspend the seller and take each of its products out of the
//     view; clearing strikes brings them back. Approvals make a seller trusted
//     at 3. The counters are service role only.
//   * Proof requests and the product-proofs bucket are unreadable to anon and
//     to signed-in users, the seller included. One open request per product.
//   * Running it twice is safe, and the DOWN block in the header undoes it.
//
// Skipped when no local Postgres is reachable (DB_REACHABLE). These tests CREATE
// and DROP databases. The harness must never point at staging or production.
// =============================================================================

import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { DB_REACHABLE, MIGRATIONS_DIR, applyFile, exec, query, raises, withScratchDb } from './helpers'
import { FIXTURE, GRANTS, GROWTH_PAGE, OWNER, SEED, as, count, names } from './catalogFixture'

const CATALOG = path.join(MIGRATIONS_DIR, '20261222000000_marketplace_catalog.sql')
const EDITOR = path.join(MIGRATIONS_DIR, '20261223000000_product_editor.sql')
const MIGRATION = path.join(MIGRATIONS_DIR, '20261224000000_product_review.sql')

// Storage as Supabase has it: RLS on, table grants to both roles.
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

// The sellable seed product's 2 real photos, so it is in the view.
const READY = `
  INSERT INTO product_images (product_id, storage_path, kind, real_confirmed_at, attest_version)
  SELECT mp.id, 'x/' || k || '.jpg', k, now(), '2026-12-10'
  FROM marketplace_products mp, (VALUES ('main'), ('real')) AS v(k) WHERE mp.name = 'sellable';
`

async function withMigrated(name: string, fn: (url: string) => void): Promise<void> {
  await withScratchDb(name, (url) => {
    exec(url, FIXTURE + STORAGE)
    applyFile(url, CATALOG)
    exec(url, GRANTS)
    exec(url, SEED)
    applyFile(url, EDITOR)
    exec(url, READY)
    applyFile(url, MIGRATION)
    fn(url)
  })
}

function sellable(url: string): string[] {
  return names(url, 'marketplace_purchasable_products', 'anon')
}

const PROOF = `
  INSERT INTO product_proof_requests (product_id, listing_id, requested_by, due_at)
  SELECT id, listing_id, '${OWNER}', now() + interval '7 days' FROM marketplace_products WHERE name = 'sellable';
`

describe.skipIf(!DB_REACHABLE)('migration 20261224000000 product review', () => {
  it('hides a product while hidden_at is set, images too, and shows it again when cleared', async () => {
    await withMigrated('t223_hidden', (url) => {
      expect(sellable(url)).toEqual(['digital', 'sellable'])
      expect(count(url, 'product_images', 'anon')).toBe(2)

      exec(url, `UPDATE marketplace_products SET hidden_at = now(), hidden_reason = 'reports' WHERE name = 'sellable'`)
      expect(sellable(url)).toEqual(['digital'])
      expect(count(url, 'product_images', 'anon')).toBe(0)

      exec(url, `UPDATE marketplace_products SET hidden_at = NULL, hidden_reason = NULL WHERE name = 'sellable'`)
      expect(sellable(url)).toEqual(['digital', 'sellable'])

      // The two go together, and only known reasons.
      expect(raises(url, `UPDATE marketplace_products SET hidden_at = now() WHERE name = 'sellable'`)).toBe(true)
      expect(
        raises(url, `UPDATE marketplace_products SET hidden_at = now(), hidden_reason = 'vibes' WHERE name = 'sellable'`)
      ).toBe(true)
      expect(
        raises(
          url,
          `UPDATE marketplace_products SET hidden_at = now(), hidden_reason = 'proof_overdue' WHERE name = 'sellable'`
        )
      ).toBe(false)
    })
  })

  it('keeps a seller from setting or clearing hidden', async () => {
    await withMigrated('t223_guard', (url) => {
      exec(url, `UPDATE marketplace_products SET hidden_at = now(), hidden_reason = 'reports' WHERE name = 'sellable'`)
      expect(
        raises(
          url,
          as('authenticated', `UPDATE marketplace_products SET hidden_at = NULL, hidden_reason = NULL WHERE name = 'sellable'`)
        )
      ).toBe(true)
      expect(
        raises(
          url,
          as('authenticated', `UPDATE marketplace_products SET hidden_at = now(), hidden_reason = 'reports' WHERE name = 'draft'`)
        )
      ).toBe(true)
      // An ordinary edit still works, and an insert can't arrive hidden.
      expect(raises(url, as('authenticated', `UPDATE marketplace_products SET description = 'x' WHERE name = 'sellable'`))).toBe(
        false
      )
      exec(
        url,
        as(
          'authenticated',
          `INSERT INTO marketplace_products (listing_id, name, slug, global_slug, hidden_at, hidden_reason)
           VALUES ('${GROWTH_PAGE}', 'sneaky', 'sneaky', 'sneaky', now(), 'reports')`
        )
      )
      expect(query(url, `SELECT hidden_at FROM marketplace_products WHERE name = 'sneaky'`)).toEqual([{ hidden_at: null }])
    })
  })

  it('never shows a rejected product', async () => {
    await withMigrated('t223_rejected', (url) => {
      exec(url, `UPDATE marketplace_products SET review_status = 'rejected' WHERE name = 'sellable'`)
      expect(sellable(url)).toEqual(['digital'])
    })
  })

  it('suspends at 3 strikes, and clearing brings the products back', async () => {
    await withMigrated('t223_strikes', (url) => {
      const strike = `SELECT strikes, suspended_now FROM seller_add_strike('${GROWTH_PAGE}', 'strikes')`
      expect(query(url, strike)).toEqual([{ strikes: 1, suspended_now: false }])
      expect(query(url, strike)).toEqual([{ strikes: 2, suspended_now: false }])
      expect(sellable(url)).toEqual(['digital', 'sellable'])
      expect(query(url, strike)).toEqual([{ strikes: 3, suspended_now: true }])
      expect(count(url, 'marketplace_purchasable_products', 'anon')).toBe(0)
      // A 4th doesn't suspend again.
      expect(query(url, strike)).toEqual([{ strikes: 4, suspended_now: false }])

      expect(query(url, `SELECT strikes, was_suspended FROM seller_clear_strikes('${GROWTH_PAGE}')`)).toEqual([
        { strikes: 4, was_suspended: true },
      ])
      expect(sellable(url)).toEqual(['digital', 'sellable'])
      expect(query(url, `SELECT strikes, suspended_at FROM seller_status WHERE listing_id = '${GROWTH_PAGE}'`)).toEqual([
        { strikes: 0, suspended_at: null },
      ])
    })
  })

  it('makes a seller trusted at the 3rd approval', async () => {
    await withMigrated('t223_trust', (url) => {
      const approve = `SELECT approved_count, trust FROM seller_record_approval('${GROWTH_PAGE}')`
      expect(query(url, approve)).toEqual([{ approved_count: 1, trust: 'new' }])
      expect(query(url, approve)).toEqual([{ approved_count: 2, trust: 'new' }])
      expect(query(url, approve)).toEqual([{ approved_count: 3, trust: 'trusted' }])
      expect(query(url, approve)).toEqual([{ approved_count: 4, trust: 'trusted' }])
    })
  })

  it('lets neither anon nor a seller call the counters', async () => {
    await withMigrated('t223_counter_grants', (url) => {
      for (const role of ['anon', 'authenticated'] as const) {
        expect(raises(url, as(role, `SELECT seller_add_strike('${GROWTH_PAGE}', 'x')`))).toBe(true)
        expect(raises(url, as(role, `SELECT seller_clear_strikes('${GROWTH_PAGE}')`))).toBe(true)
        expect(raises(url, as(role, `SELECT seller_record_approval('${GROWTH_PAGE}')`))).toBe(true)
      }
    })
  })

  it('keeps Proof Photos from anyone but the service role', async () => {
    await withMigrated('t223_proof_private', (url) => {
      exec(url, PROOF)
      exec(url, `UPDATE product_proof_requests SET status = 'uploaded', storage_path = 'r/1.jpg', uploaded_at = now()`)
      exec(url, `INSERT INTO storage.objects (bucket_id, name, owner) VALUES ('product-proofs', 'r/1.jpg', '${OWNER}')`)

      expect(query(url, `SELECT public, file_size_limit FROM storage.buckets WHERE id = 'product-proofs'`)).toEqual([
        { public: false, file_size_limit: 10485760 },
      ])
      for (const role of ['anon', 'authenticated'] as const) {
        // The seller who uploaded it included: no grant on the table.
        expect(raises(url, as(role, `SELECT * FROM product_proof_requests`))).toBe(true)
        expect(raises(url, as(role, `INSERT INTO product_proof_requests (product_id, listing_id, requested_by, due_at) SELECT product_id, listing_id, requested_by, due_at FROM product_proof_requests`))).toBe(true)
        // RLS on storage.objects with no policy for the bucket: nothing comes back.
        expect(count(url, `storage.objects WHERE bucket_id = 'product-proofs'`, role)).toBe(0)
      }
      // The table owner (the service role stand-in) reads it.
      expect(query(url, `SELECT count(*)::int AS n FROM storage.objects WHERE bucket_id = 'product-proofs'`)).toEqual([{ n: 1 }])
    })
  })

  it('allows one open proof request per product and checks its states', async () => {
    await withMigrated('t223_proof_rules', (url) => {
      exec(url, PROOF)
      expect(raises(url, PROOF)).toBe(true)
      // Uploaded needs the photo; closed states need closed_at.
      expect(raises(url, `UPDATE product_proof_requests SET status = 'uploaded'`)).toBe(true)
      expect(raises(url, `UPDATE product_proof_requests SET status = 'approved', storage_path = 'p', uploaded_at = now()`)).toBe(true)
      exec(url, `UPDATE product_proof_requests SET status = 'withdrawn', closed_at = now()`)
      // Closed, so a new one may open.
      expect(raises(url, PROOF)).toBe(false)
      expect(raises(url, `UPDATE product_proof_requests SET status = 'lost'`)).toBe(true)
    })
  })

  it('is safe to run twice', async () => {
    await withMigrated('t223_twice', (url) => {
      exec(url, PROOF)
      applyFile(url, MIGRATION)
      expect(sellable(url)).toEqual(['digital', 'sellable'])
      expect(query(url, `SELECT count(*)::int AS n FROM product_proof_requests`)).toEqual([{ n: 1 }])
    })
  })

  it('the DOWN block removes what it added and restores 222', async () => {
    await withMigrated('t223_down', (url) => {
      exec(url, `UPDATE marketplace_products SET hidden_at = now(), hidden_reason = 'reports' WHERE name = 'sellable'`)
      exec(url, PROOF)
      // First 222's purchasable rule and 221's guard, as the header says.
      const fn = (file: string, name: string) => {
        const sql = fs.readFileSync(file, 'utf8')
        const start = sql.indexOf(`CREATE OR REPLACE FUNCTION ${name}`)
        return sql.slice(start, sql.indexOf('$$;', start) + 3)
      }
      exec(url, fn(EDITOR, 'marketplace_product_is_purchasable'))
      exec(url, fn(CATALOG, 'marketplace_products_review_guard'))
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
        `SELECT column_name AS n FROM information_schema.columns
          WHERE table_name = 'marketplace_products' AND column_name IN ('hidden_at','hidden_reason')
         UNION ALL
         SELECT proname FROM pg_proc WHERE proname IN ('seller_record_approval','seller_add_strike','seller_clear_strikes')
         UNION ALL
         SELECT tablename FROM pg_tables WHERE tablename = 'product_proof_requests'
         UNION ALL
         SELECT id FROM storage.buckets WHERE id = 'product-proofs'`
      )
      expect(left).toEqual([])
      // Back to 222: the product shows, and a seller edit still works.
      expect(sellable(url)).toEqual(['digital', 'sellable'])
      expect(raises(url, as('authenticated', `UPDATE marketplace_products SET description = 'y' WHERE name = 'sellable'`))).toBe(
        false
      )
    })
  })
})
