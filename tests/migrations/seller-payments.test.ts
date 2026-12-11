// =============================================================================
// Migration test: 20261225000000_seller_payments.sql
// =============================================================================
// Ticket 224. What this pins:
//
//   * Losing payouts_enabled takes a seller's products out of the view, and
//     turning it back on brings them back (the Connect webhook's job).
//   * An INFORM-suspended seller's products leave the view; the products come
//     back when the status moves on. It is not a strike: seller_status is
//     untouched.
//   * The owner reads their own seller_accounts row; a stranger and anon read
//     none; nobody but the service role writes, the owner included.
//   * The CHECKs: INFORM status, return policy, the agreement pair.
//   * The $20,000 disclosure: nothing below it or before the details are
//     checked, the full block above it, and the two exceptions applied.
//   * Running it twice is safe, and the DOWN block in the header undoes it.
//
// Skipped when no local Postgres is reachable (DB_REACHABLE). These tests CREATE
// and DROP databases. The harness must never point at staging or production.
// =============================================================================

import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { DB_REACHABLE, MIGRATIONS_DIR, applyFile, exec, query, raises, withScratchDb } from './helpers'
import { FIXTURE, GRANTS, GROWTH_PAGE, SEED, STRANGER, as, count, names } from './catalogFixture'

const CATALOG = path.join(MIGRATIONS_DIR, '20261222000000_marketplace_catalog.sql')
const EDITOR = path.join(MIGRATIONS_DIR, '20261223000000_product_editor.sql')
const REVIEW = path.join(MIGRATIONS_DIR, '20261224000000_product_review.sql')
const MIGRATION = path.join(MIGRATIONS_DIR, '20261225000000_seller_payments.sql')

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
    applyFile(url, REVIEW)
    applyFile(url, MIGRATION)
    fn(url)
  })
}

// names() reads the last output line, which is "SET" when nothing matches,
// so an empty view is checked by count.
const sellable = (url: string) =>
  count(url, 'marketplace_purchasable_products', 'anon') === 0 ? [] : names(url, 'marketplace_purchasable_products', 'anon')
const growth = (set: string) => `UPDATE seller_accounts SET ${set} WHERE listing_id = '${GROWTH_PAGE}'`

const DETAILS = `
  UPDATE seller_accounts SET
    inform_status = 'verified', inform_verified_at = now(), inform_certified_at = now(),
    contact_email = 'hello@example.com', contact_phone = '555-0100',
    revenue_12m_cents = 2000000,
    inform_details = '{"legal_name":"Golden Hour Goods LLC",
      "address":{"line1":"1 Main St","city":"Atlanta","state":"GA","postal_code":"30303","country":"US"}}'
  WHERE listing_id = '${GROWTH_PAGE}'
`

function disclosure(url: string): Record<string, string> | null {
  const out = exec(url, as('anon', `SELECT coalesce(marketplace_seller_disclosure('${GROWTH_PAGE}')::text, 'null');`))
  return JSON.parse(out.trim().split('\n').pop() ?? 'null')
}

describe.skipIf(!DB_REACHABLE)('migration 20261225000000 seller payments', () => {
  it('drops a seller’s products when payouts go off, and brings them back', async () => {
    await withMigrated('t224_payouts', (url) => {
      expect(sellable(url)).toEqual(['digital', 'sellable'])
      exec(url, growth(`payouts_enabled = false, disabled_reason = 'requirements.past_due'`))
      expect(sellable(url)).toEqual([])
      exec(url, growth(`payouts_enabled = true, disabled_reason = NULL`))
      expect(sellable(url)).toEqual(['digital', 'sellable'])
    })
  })

  it('hides an INFORM-suspended seller without a strike', async () => {
    await withMigrated('t224_inform', (url) => {
      exec(url, growth(`inform_status = 'required', inform_required_at = now()`))
      expect(sellable(url)).toEqual(['digital', 'sellable'])
      exec(url, growth(`inform_status = 'suspended'`))
      expect(sellable(url)).toEqual([])
      expect(
        query(url, `SELECT count(*)::int AS n FROM seller_status WHERE listing_id = '${GROWTH_PAGE}'`)
      ).toEqual([{ n: 0 }])
      exec(url, growth(`inform_status = 'verified', inform_verified_at = now()`))
      expect(sellable(url)).toEqual(['digital', 'sellable'])
    })
  })

  it('lets the owner read their own row and nobody but the service role write', async () => {
    await withMigrated('t224_rls', (url) => {
      expect(count(url, `seller_accounts WHERE listing_id = '${GROWTH_PAGE}'`, 'authenticated')).toBe(1)
      expect(count(url, 'seller_accounts', 'authenticated', STRANGER)).toBe(0)
      expect(count(url, 'seller_accounts', 'anon')).toBe(0)
      // An UPDATE with no write policy touches no rows; the value stays.
      exec(url, as('authenticated', growth(`inform_status = 'verified', payouts_enabled = true`)))
      exec(url, as('authenticated', growth(`agreement_version = 'x', agreement_accepted_at = now()`)))
      expect(
        query(url, `SELECT inform_status, agreement_version FROM seller_accounts WHERE listing_id = '${GROWTH_PAGE}'`)
      ).toEqual([{ inform_status: 'not_required', agreement_version: null }])
      expect(
        raises(url, as('authenticated', `INSERT INTO seller_accounts (listing_id) VALUES ('${GROWTH_PAGE}')`))
      ).toBe(true)
    })
  })

  it('checks the INFORM status, return policy and agreement pair', async () => {
    await withMigrated('t224_checks', (url) => {
      expect(raises(url, growth(`inform_status = 'approved'`))).toBe(true)
      expect(raises(url, growth(`return_policy = '60_days'`))).toBe(true)
      expect(raises(url, growth(`agreement_version = '2026-11-13'`))).toBe(true)
      expect(raises(url, growth(`sales_12m_count = -1`))).toBe(true)
      expect(raises(url, growth(`return_policy = '30_days'`))).toBe(false)
      expect(raises(url, growth(`agreement_version = '2026-11-13', agreement_accepted_at = now()`))).toBe(false)
    })
  })

  it('shows seller details at $20,000 and applies the exceptions', async () => {
    await withMigrated('t224_disclosure', (url) => {
      expect(disclosure(url)).toBeNull()
      exec(url, DETAILS)
      expect(disclosure(url)).toEqual({
        name: 'Golden Hour Goods LLC',
        line1: '1 Main St',
        city: 'Atlanta',
        state: 'GA',
        postal_code: '30303',
        country: 'US',
        phone: '555-0100',
        email: 'hello@example.com',
      })
      // $19,999.99 shows nothing.
      exec(url, growth(`revenue_12m_cents = 1999999`))
      expect(disclosure(url)).toBeNull()
      exec(url, growth(`revenue_12m_cents = 2500000`))
      // Details given but not checked yet: nothing.
      exec(url, growth(`inform_status = 'required'`))
      expect(disclosure(url)).toBeNull()
      exec(url, growth(`inform_status = 'verified'`))
      // Home address only: state and country. Personal phone only: email.
      exec(
        url,
        growth(
          `inform_details = inform_details || '{"home_address_only":true,"personal_phone_only":true}'::jsonb`
        )
      )
      expect(disclosure(url)).toEqual({
        name: 'Golden Hour Goods LLC',
        state: 'GA',
        country: 'US',
        email: 'hello@example.com',
      })
    })
  })

  it('is safe to run twice', async () => {
    await withMigrated('t224_twice', (url) => {
      exec(url, DETAILS)
      applyFile(url, MIGRATION)
      expect(sellable(url)).toEqual(['digital', 'sellable'])
      expect(disclosure(url)?.name).toBe('Golden Hour Goods LLC')
    })
  })

  it('the DOWN block removes what it added and restores 223', async () => {
    await withMigrated('t224_down', (url) => {
      exec(url, growth(`inform_status = 'suspended'`))
      const sql = fs.readFileSync(REVIEW, 'utf8')
      const start = sql.indexOf('CREATE OR REPLACE FUNCTION marketplace_product_is_purchasable')
      exec(url, sql.slice(start, sql.indexOf('$$;', start) + 3))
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
          WHERE table_name = 'seller_accounts'
            AND column_name NOT IN ('id','listing_id','stripe_account_id','charges_enabled','payouts_enabled',
                                    'details_submitted','created_at','updated_at')
         UNION ALL
         SELECT proname FROM pg_proc WHERE proname = 'marketplace_seller_disclosure'`
      )
      expect(left).toEqual([])
      expect(sellable(url)).toEqual(['digital', 'sellable'])
    })
  })
})
