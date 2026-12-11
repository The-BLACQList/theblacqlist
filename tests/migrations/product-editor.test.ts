// =============================================================================
// Migration test: 20261223000000_product_editor.sql
// =============================================================================
// Ticket 222 as amended by 355. What this pins:
//
//   * A physical product can't be bought without a ticked real Main photo and
//     at least 1 more ticked real photo. Styled images, held photos, unticked
//     photos and removed photos don't count.
//   * An active variant marked looks_different needs a real photo of its own.
//   * A digital product needs a file that isn't flagged.
//   * Signed out, held and removed images read as nothing even on a product
//     that can be bought.
//   * One Main per product; a removed Main makes room for a new one.
//   * A tick needs its wording version; kind and AI kind take known values.
//   * Owners read and delete their own images and files but can't insert or
//     update them, and can't delete a removed image.
//   * Ticks stored before 222 survive the rename.
//   * Running it twice is safe, and the DOWN block in the header undoes it.
//
// Skipped when no local Postgres is reachable (DB_REACHABLE). These tests CREATE
// and DROP databases. The harness must never point at staging or production.
// =============================================================================

import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { DB_REACHABLE, MIGRATIONS_DIR, applyFile, exec, query, raises, withScratchDb } from './helpers'
import { FIXTURE, GRANTS, SEED, STRANGER, as, count, names } from './catalogFixture'

const CATALOG = path.join(MIGRATIONS_DIR, '20261222000000_marketplace_catalog.sql')
const MIGRATION = path.join(MIGRATIONS_DIR, '20261223000000_product_editor.sql')

async function withMigrated(name: string, fn: (url: string) => void, beforeEditor = ''): Promise<void> {
  await withScratchDb(name, (url) => {
    exec(url, FIXTURE)
    applyFile(url, CATALOG)
    exec(url, GRANTS)
    exec(url, SEED)
    if (beforeEditor) exec(url, beforeEditor)
    applyFile(url, MIGRATION)
    fn(url)
  })
}

type Photo = {
  kind?: 'main' | 'real' | 'styled'
  ticked?: boolean
  status?: 'ok' | 'held' | 'removed'
  variant?: 'S' | null
}

/** Adds a photo to a seeded product as the table owner (the service role stand-in). */
function photo(product: string, p: Photo = {}): string {
  const kind = p.kind ?? 'real'
  const ticked = p.ticked ?? kind !== 'styled'
  const variant = p.variant
    ? `(SELECT v.id FROM product_variants v WHERE v.product_id = mp.id AND v.option1_value = '${p.variant}')`
    : 'NULL'
  return `
    INSERT INTO product_images (product_id, storage_path, kind, review_status, real_confirmed_at, attest_version, variant_id)
    SELECT mp.id, 'x/' || gen_random_uuid() || '.jpg', '${kind}', '${p.status ?? 'ok'}',
           ${ticked ? 'now()' : 'NULL'}, ${ticked ? `'2026-12-10'` : 'NULL'}, ${variant}
    FROM marketplace_products mp WHERE mp.name = '${product}';`
}

const READY = photo('sellable', { kind: 'main' }) + photo('sellable')

function sellable(url: string): string[] {
  return names(url, 'marketplace_purchasable_products', 'anon')
}

describe.skipIf(!DB_REACHABLE)('migration 20261223000000 product editor', () => {
  it('hides a physical product until it has a real Main and 1 more real photo', async () => {
    await withMigrated('t222_gate', (url) => {
      // 221's seed has no photos: the physical product drops out, the ebook stays.
      expect(sellable(url)).toEqual(['digital'])
      expect(names(url, 'marketplace_products', 'anon')).toEqual(['digital'])

      exec(url, photo('sellable', { kind: 'main' }))
      expect(sellable(url)).toEqual(['digital'])

      // None of these count as the second real photo.
      exec(url, photo('sellable', { kind: 'styled' }))
      exec(url, photo('sellable', { status: 'held' }))
      exec(url, photo('sellable', { ticked: false }))
      exec(url, photo('sellable', { status: 'removed' }))
      expect(sellable(url)).toEqual(['digital'])

      exec(url, photo('sellable'))
      expect(sellable(url)).toEqual(['digital', 'sellable'])
    })
  })

  it('needs the Main itself to be real, ticked and ok', async () => {
    await withMigrated('t222_main', (url) => {
      exec(url, photo('sellable') + photo('sellable') + photo('sellable', { kind: 'main', status: 'held' }))
      expect(sellable(url)).toEqual(['digital'])
      exec(url, `UPDATE product_images SET review_status = 'ok' WHERE kind = 'main'`)
      expect(sellable(url)).toEqual(['digital', 'sellable'])
      // A photo removed after approval hides the product again.
      exec(url, `UPDATE product_images SET review_status = 'removed' WHERE kind = 'main'`)
      expect(sellable(url)).toEqual(['digital'])
    })
  })

  it('needs a real photo of each active variant that looks different', async () => {
    await withMigrated('t222_variant', (url) => {
      exec(url, READY)
      exec(url, `UPDATE product_variants SET looks_different = true WHERE option1_value = 'S'`)
      expect(sellable(url)).toEqual(['digital'])

      // A Styled image of the variant doesn't count.
      exec(url, photo('sellable', { kind: 'styled', variant: 'S' }))
      expect(sellable(url)).toEqual(['digital'])
      exec(url, photo('sellable', { variant: 'S' }))
      expect(sellable(url)).toEqual(['digital', 'sellable'])

      // An inactive variant isn't asked for.
      exec(url, `DELETE FROM product_images WHERE variant_id IS NOT NULL`)
      exec(url, `UPDATE product_variants SET is_active = false WHERE option1_value = 'S'`)
      expect(sellable(url)).toEqual(['digital', 'sellable'])
    })
  })

  it('needs a digital product to have a file that is not flagged', async () => {
    await withMigrated('t222_digital', (url) => {
      exec(url, `UPDATE product_files SET scan_status = 'flagged'`)
      expect(count(url, 'marketplace_purchasable_products', 'anon')).toBe(0)
      exec(url, `UPDATE product_files SET scan_status = 'clean'`)
      expect(sellable(url)).toEqual(['digital'])
    })
  })

  it('shows signed-out readers only ok images of a product that can be bought', async () => {
    await withMigrated('t222_public', (url) => {
      exec(url, READY)
      exec(url, photo('sellable', { kind: 'styled' }))
      exec(url, photo('sellable', { status: 'held' }))
      exec(url, photo('sellable', { kind: 'styled', status: 'removed' }))
      // Photos on a product that can't be bought stay hidden too.
      exec(url, photo('draft', { kind: 'main' }))
      expect(count(url, 'product_images', 'anon')).toBe(3)
      expect(count(url, 'product_images', 'authenticated', STRANGER)).toBe(3)
      expect(count(url, `product_images WHERE review_status <> 'ok'`, 'anon')).toBe(0)
      // The owner sees every photo of their own.
      expect(count(url, 'product_images', 'authenticated')).toBe(6)
    })
  })

  it('allows 1 Main per product, and a removed Main makes room', async () => {
    await withMigrated('t222_one_main', (url) => {
      exec(url, photo('sellable', { kind: 'main' }))
      expect(raises(url, photo('sellable', { kind: 'main' }))).toBe(true)
      // A Main on another product is fine.
      expect(raises(url, photo('draft', { kind: 'main' }))).toBe(false)
      exec(url, `UPDATE product_images SET review_status = 'removed' WHERE kind = 'main'
                  AND product_id = (SELECT id FROM marketplace_products WHERE name = 'sellable')`)
      expect(raises(url, photo('sellable', { kind: 'main' }))).toBe(false)
    })
  })

  it('checks the tick, the slot, the status and the AI kind', async () => {
    await withMigrated('t222_checks', (url) => {
      const insert = (cols: string, vals: string) => `
        INSERT INTO product_images (product_id, storage_path, ${cols})
        SELECT id, 'x/a.jpg', ${vals} FROM marketplace_products WHERE name = 'sellable'`
      expect(raises(url, insert('real_confirmed_at', 'now()'))).toBe(true)
      expect(raises(url, insert('real_confirmed_at, attest_version', `now(), '2026-12-10'`))).toBe(false)
      expect(raises(url, insert('kind', `'styled'`))).toBe(false)
      expect(raises(url, insert('kind', `'cover'`))).toBe(true)
      expect(raises(url, insert('review_status', `'maybe'`))).toBe(true)
      expect(raises(url, insert('provenance', `'{"verdict":"ai_tagged","kind":"edited"}'`))).toBe(false)
      expect(raises(url, insert('provenance', `'{"verdict":"ai_tagged","kind":"painted"}'`))).toBe(true)
      expect(raises(url, insert('provenance', `'{"verdict":"fine"}'`))).toBe(true)
      // New rows default to a Real slot that is ok.
      expect(query(url, `SELECT DISTINCT kind, review_status FROM product_images WHERE kind = 'real'`)).toEqual([
        { kind: 'real', review_status: 'ok' },
      ])
    })
  })

  it("lets owners read and delete their photos and files, but not write them", async () => {
    await withMigrated('t222_owner', (url) => {
      exec(url, READY + photo('sellable', { kind: 'styled', status: 'removed' }))
      const ownerInsert = as(
        'authenticated',
        `INSERT INTO product_images (product_id, storage_path, kind, real_confirmed_at, attest_version)
         SELECT id, 'x/mine.jpg', 'real', now(), 'v' FROM marketplace_products WHERE name = 'draft'`
      )
      expect(raises(url, ownerInsert)).toBe(true)
      expect(raises(url, as('authenticated', `UPDATE product_images SET review_status = 'ok' RETURNING id`))).toBe(false)
      // The update matched nothing: there's no update policy.
      expect(count(url, `product_images WHERE review_status = 'removed'`, 'authenticated')).toBe(1)

      const fileInsert = as(
        'authenticated',
        `INSERT INTO product_files (product_id, storage_path, filename, mime, bytes, sha256)
         SELECT id, 'x/b.pdf', 'b.pdf', 'application/pdf', 1, repeat('b', 64) FROM marketplace_products WHERE name = 'digital'`
      )
      expect(raises(url, fileInsert)).toBe(true)

      // Delete: ok photos go, the removed one stays; a stranger deletes nothing.
      exec(url, as('authenticated', `DELETE FROM product_images`, STRANGER))
      expect(query(url, 'SELECT count(*)::int AS n FROM product_images')).toEqual([{ n: 3 }])
      exec(url, as('authenticated', `DELETE FROM product_images`))
      expect(query(url, 'SELECT review_status FROM product_images')).toEqual([{ review_status: 'removed' }])
      exec(url, as('authenticated', `DELETE FROM product_files`))
      expect(query(url, 'SELECT count(*)::int AS n FROM product_files')).toEqual([{ n: 0 }])
    })
  })

  it('keeps ticks stored before 222 under the new names', async () => {
    const before = `
      INSERT INTO product_images (product_id, storage_path, attested_at, attested_by, attest_version)
      SELECT id, 'x/old.jpg', '2026-12-01T00:00:00Z', '${'11111111-1111-4111-8111-111111111111'}', 'v1'
      FROM marketplace_products WHERE name = 'sellable';`
    await withMigrated(
      't222_rename',
      (url) => {
        expect(
          query(url, `SELECT real_confirmed_at IS NOT NULL AS ticked, real_confirmed_by::text AS by, attest_version, kind
                        FROM product_images`)
        ).toEqual([{ ticked: true, by: '11111111-1111-4111-8111-111111111111', attest_version: 'v1', kind: 'real' }])
      },
      before
    )
  })

  it('is safe to run twice', async () => {
    await withMigrated('t222_twice', (url) => {
      exec(url, READY)
      applyFile(url, MIGRATION)
      expect(sellable(url)).toEqual(['digital', 'sellable'])
      expect(query(url, `SELECT count(*)::int AS n FROM product_images WHERE real_confirmed_at IS NOT NULL`)).toEqual([
        { n: 2 },
      ])
    })
  })

  it('the DOWN block removes what it added and restores 221', async () => {
    await withMigrated('t222_down', (url) => {
      exec(url, READY + photo('sellable', { kind: 'styled' }))
      // First 221's purchasable rule, as the header says, then the DOWN lines.
      const catalog = fs.readFileSync(CATALOG, 'utf8')
      const start = catalog.indexOf('CREATE OR REPLACE FUNCTION marketplace_product_is_purchasable')
      exec(url, catalog.slice(start, catalog.indexOf('$$;', start) + 3))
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
          WHERE (table_name = 'product_images' AND column_name IN
                  ('kind','review_status','variant_id','real_confirmed_at','real_confirmed_by'))
             OR (table_name = 'product_variants' AND column_name = 'looks_different')
             OR (table_name = 'marketplace_products' AND column_name = 'made_with_ai')
         UNION ALL
         SELECT proname FROM pg_proc WHERE proname = 'marketplace_product_media_ready'
         UNION ALL
         SELECT indexname FROM pg_indexes WHERE indexname IN ('product_images_one_main','product_images_variant_idx')`
      )
      expect(left).toEqual([])
      // Back to 221: every image is attested, and the owner can write again.
      expect(query(url, `SELECT count(*)::int AS n FROM product_images WHERE attested_at IS NULL`)).toEqual([{ n: 0 }])
      expect(sellable(url)).toEqual(['digital', 'sellable'])
      expect(
        raises(
          url,
          as(
            'authenticated',
            `INSERT INTO product_images (product_id, storage_path, attested_at, attest_version)
             SELECT id, 'x/mine.jpg', now(), 'v' FROM marketplace_products WHERE name = 'draft'`
          )
        )
      ).toBe(false)
    })
  })
})
