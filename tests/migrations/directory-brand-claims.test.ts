// =============================================================================
// Migration test: 20261230000000_directory_brand_claims.sql
// =============================================================================
// Ticket 212. What this pins:
//
//   * Approval writes claimed_by, attested_at and attest_version on the brand,
//     and only then.
//   * Approval refuses a brand already claimed by someone else (the 159 rule):
//     the claim stays pending and the brand is untouched. The same person
//     approved again is fine.
//   * A claim that isn't pending, or the admin's own claim, is refused.
//   * One open claim per person per brand; a declined claim needs a reason.
//   * A signed-in person reads only their own claims and can't write any;
//     signed out reads nothing. The function is service_role only.
//   * Running it twice is safe, and the DOWN block in the header undoes it.
//
// Skipped when no local Postgres is reachable (DB_REACHABLE). These tests CREATE
// and DROP databases. The harness must never point at staging or production.
// =============================================================================

import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { DB_REACHABLE, MIGRATIONS_DIR, applyFile, exec, query, raises, withScratchDb } from './helpers'

const MIGRATION_211 = path.join(MIGRATIONS_DIR, '20261221000000_directory_brands_departments.sql')
const MIGRATION = path.join(MIGRATIONS_DIR, '20261230000000_directory_brand_claims.sql')

const ADMIN = 'a0000000-0000-4000-8000-00000000000a'
const ANA = 'a0000000-0000-4000-8000-000000000001'
const BEN = 'a0000000-0000-4000-8000-000000000002'
const BRAND = 'b0000000-0000-4000-8000-000000000001'
const CLAIM_ANA = 'c0000000-0000-4000-8000-000000000001'
const CLAIM_BEN = 'c0000000-0000-4000-8000-000000000002'

const FIXTURE = `
  CREATE SCHEMA IF NOT EXISTS auth;
  CREATE OR REPLACE FUNCTION auth.uid()
  RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
  $$;
  CREATE OR REPLACE FUNCTION update_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
  BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

  CREATE TABLE profiles (id uuid PRIMARY KEY);
  INSERT INTO profiles VALUES ('${ADMIN}'), ('${ANA}'), ('${BEN}');
  CREATE TABLE categories (id uuid PRIMARY KEY, slug text NOT NULL, parent_id uuid REFERENCES categories(id));
  CREATE TABLE listings (id uuid PRIMARY KEY, category_id uuid REFERENCES categories(id));
  CREATE TABLE marketplace_products (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    listing_id  uuid NOT NULL REFERENCES listings(id),
    name        text NOT NULL,
    category_id uuid REFERENCES categories(id)
  );

  DO $$
  BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role; END IF;
  END $$;
  GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
  GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated;
`

const SEED = `
  INSERT INTO directory_brands (id, name, slug, source_url, source_note, status) VALUES
    ('${BRAND}', 'Listed Co', 'listed-co', 'https://example.com/a', 'Founder interview', 'listed');
  INSERT INTO directory_brand_claims (id, brand_id, claimant_id, role_at_brand, contact_email, attest_version, attested_at) VALUES
    ('${CLAIM_ANA}', '${BRAND}', '${ANA}', 'owner',   'ana@listed.co', 'brand-claim-v1', '2026-12-11T10:00:00Z'),
    ('${CLAIM_BEN}', '${BRAND}', '${BEN}', 'manager', 'ben@listed.co', 'brand-claim-v1', '2026-12-11T11:00:00Z');
`

function as(role: 'anon' | 'authenticated' | 'service_role', uid: string, sql: string): string {
  return `SELECT set_config('request.jwt.claim.sub', '${uid}', false);
          SET ROLE ${role};
          ${sql}`
}

const approve = (url: string, claim: string, admin = ADMIN) =>
  exec(url, `SELECT approve_directory_brand_claim('${claim}', '${admin}');`).trim().split('\n').pop()

const brand = (url: string) =>
  query<{ claimed_by: string | null; attest_version: string | null; attested: boolean }>(
    url,
    `SELECT claimed_by, attest_version, attested_at = '2026-12-11T10:00:00Z' AS attested FROM directory_brands WHERE id = '${BRAND}'`
  )[0]

const claimStatus = (url: string, id: string) =>
  query<{ status: string }>(url, `SELECT status FROM directory_brand_claims WHERE id = '${id}'`)[0]?.status

async function withMigrated(name: string, fn: (url: string) => void): Promise<void> {
  await withScratchDb(name, (url) => {
    exec(url, FIXTURE)
    applyFile(url, MIGRATION_211)
    applyFile(url, MIGRATION)
    exec(url, SEED)
    fn(url)
  })
}

describe.skipIf(!DB_REACHABLE)('migration 20261230000000 directory brand claims', () => {
  it('approval writes the claim onto the brand', async () => {
    await withMigrated('t212_approve', (url) => {
      expect(approve(url, CLAIM_ANA)).toBe('approved')
      expect(brand(url)).toEqual({ claimed_by: ANA, attest_version: 'brand-claim-v1', attested: true })
      expect(claimStatus(url, CLAIM_ANA)).toBe('approved')
    })
  })

  it('refuses a second person once the brand is claimed, and changes nothing', async () => {
    await withMigrated('t212_conflict', (url) => {
      expect(approve(url, CLAIM_ANA)).toBe('approved')
      expect(approve(url, CLAIM_BEN)).toBe('owner_conflict')
      expect(brand(url)?.claimed_by).toBe(ANA)
      expect(claimStatus(url, CLAIM_BEN)).toBe('pending')
    })
  })

  it('lets the same person be approved again on a brand they already hold', async () => {
    await withMigrated('t212_same', (url) => {
      expect(approve(url, CLAIM_ANA)).toBe('approved')
      exec(
        url,
        `INSERT INTO directory_brand_claims (brand_id, claimant_id, role_at_brand, contact_email, attest_version)
         VALUES ('${BRAND}', '${ANA}', 'owner', 'ana@listed.co', 'brand-claim-v2')`
      )
      const again = query<{ id: string }>(url, `SELECT id FROM directory_brand_claims WHERE status = 'pending' AND claimant_id = '${ANA}'`)[0]!.id
      expect(approve(url, again)).toBe('approved')
      expect(brand(url)?.attest_version).toBe('brand-claim-v2')
    })
  })

  it('refuses a claim that is not pending, the admin’s own claim, and an unknown id', async () => {
    await withMigrated('t212_refusals', (url) => {
      exec(url, `UPDATE directory_brand_claims SET status = 'declined', decline_reason = 'role' WHERE id = '${CLAIM_BEN}'`)
      expect(approve(url, CLAIM_BEN)).toBe('not_pending')
      expect(approve(url, CLAIM_ANA, ANA)).toBe('self_review')
      expect(approve(url, 'c0000000-0000-4000-8000-0000000000ff')).toBe('not_found')
      expect(brand(url)?.claimed_by).toBeNull()
    })
  })

  it('keeps one open claim per person per brand, and a decline needs a reason', async () => {
    await withMigrated('t212_checks', (url) => {
      expect(
        raises(
          url,
          `INSERT INTO directory_brand_claims (brand_id, claimant_id, role_at_brand, contact_email, attest_version)
           VALUES ('${BRAND}', '${ANA}', 'owner', 'ana@listed.co', 'brand-claim-v1')`
        )
      ).toBe(true)
      expect(raises(url, `UPDATE directory_brand_claims SET status = 'declined' WHERE id = '${CLAIM_ANA}'`)).toBe(true)
      expect(raises(url, `UPDATE directory_brand_claims SET role_at_brand = 'fan' WHERE id = '${CLAIM_ANA}'`)).toBe(true)
      expect(raises(url, `UPDATE directory_brand_claims SET contact_email = 'nope' WHERE id = '${CLAIM_ANA}'`)).toBe(true)
    })
  })

  it('shows a person only their own claims, lets nobody write, and keeps the function to the service role', async () => {
    await withMigrated('t212_rls', (url) => {
      const mine = exec(url, as('authenticated', ANA, `SELECT string_agg(contact_email, ',') FROM directory_brand_claims;`))
      expect(mine.trim().split('\n').pop()).toBe('ana@listed.co')
      expect(raises(url, as('anon', '', `SELECT count(*) FROM directory_brand_claims;`))).toBe(true)
      expect(
        raises(
          url,
          as('authenticated', ANA, `UPDATE directory_brand_claims SET status = 'approved' WHERE id = '${CLAIM_ANA}'`)
        )
      ).toBe(true)
      expect(raises(url, as('authenticated', ANA, `SELECT approve_directory_brand_claim('${CLAIM_ANA}', '${ADMIN}')`))).toBe(true)
      expect(raises(url, as('anon', '', `SELECT approve_directory_brand_claim('${CLAIM_ANA}', '${ADMIN}')`))).toBe(true)
    })
  })

  it('runs twice safely, and the DOWN block undoes it', async () => {
    await withMigrated('t212_down', (url) => {
      applyFile(url, MIGRATION)
      const header = fs.readFileSync(MIGRATION, 'utf8')
      const down = header
        .split('\n')
        .filter((l) => /^--\s+(DROP|ALTER) /.test(l))
        .map((l) => l.replace(/^--\s+/, ''))
        .join('\n')
      exec(url, down)
      const left = query<{ n: number }>(
        url,
        `SELECT (SELECT count(*) FROM information_schema.tables WHERE table_name = 'directory_brand_claims')
              + (SELECT count(*) FROM information_schema.columns WHERE table_name = 'directory_brands' AND column_name = 'brand_updated_at')
              + (SELECT count(*) FROM pg_proc WHERE proname = 'approve_directory_brand_claim') AS n`
      )[0]!
      expect(Number(left.n)).toBe(0)
    })
  })
})
