// =============================================================================
// Migration test: 20261219010000_maker_roles.sql (ticket 327)
// =============================================================================
// Founder pick 2026-12-06 "Fix 7 + Bath & Body". This pins: the 7 unclaimed
// pages become Maker and nothing else moves (an owned page, a deleted page and
// a page not on the list stay put), Bath & Body defaults to maker only where
// maker is allowed, a page with maker as an extra is skipped instead of
// failing the CHECK, a re-run changes nothing, and the DOWN plan in the
// header puts every row back.
//
// Skipped when no local Postgres is reachable. These tests CREATE and DROP
// databases: never staging or prod.
// =============================================================================

import { describe, it, expect } from 'vitest'
import path from 'node:path'
import { DB_REACHABLE, MIGRATIONS_DIR, applyFile, exec, query, withScratchDb } from './helpers'

const MIGRATION = path.join(MIGRATIONS_DIR, '20261219010000_maker_roles.sql')

const SEVEN = [
  'bubble-bistro',
  'hanahana-beauty-chi',
  'papa-rozier-farms',
  'black-luxe-candle-co-chi',
  'guillory-candle-co-hou',
  'mount-airy-candle-co',
  'simply-scents-candle-co-hou',
]

const OWNER = '11111111-1111-1111-1111-111111111111'

// The level columns and CHECKs as 20261017000000_business_levels.sql makes them.
const SCHEMA = `
  CREATE TABLE public.categories (
    id             serial PRIMARY KEY,
    slug           text UNIQUE NOT NULL,
    default_level  text NOT NULL DEFAULT 'local',
    allowed_levels text[] NOT NULL DEFAULT '{local}',
    CONSTRAINT categories_default_level_check
      CHECK (default_level IN ('grower', 'maker', 'supplier', 'local')),
    CONSTRAINT categories_allowed_levels_check
      CHECK (
        allowed_levels <@ ARRAY['grower', 'maker', 'supplier', 'local']::text[]
        AND default_level = ANY (allowed_levels)
      )
  );
  CREATE TABLE public.listings (
    id            serial PRIMARY KEY,
    slug          text UNIQUE NOT NULL,
    owner_user_id uuid,
    deleted_at    timestamptz,
    primary_level text NOT NULL,
    extra_levels  text[] NOT NULL DEFAULT '{}',
    CONSTRAINT listings_primary_level_check
      CHECK (primary_level IN ('grower', 'maker', 'supplier', 'local')),
    CONSTRAINT listings_extra_levels_check
      CHECK (
        extra_levels <@ ARRAY['grower', 'maker', 'supplier', 'local']::text[]
        AND NOT (primary_level = ANY (extra_levels))
      )
  );
`

const PROD_LIKE = `
  ${SCHEMA}
  INSERT INTO public.categories (slug, default_level, allowed_levels) VALUES
    ('bath-body', 'local', '{maker,supplier,local}');
  INSERT INTO public.listings (slug, primary_level)
    SELECT unnest(ARRAY['${SEVEN.join("','")}']), 'local';
  INSERT INTO public.listings (slug, primary_level) VALUES ('king-queen-emporium', 'local');
`

function levels(url: string): Record<string, string> {
  return Object.fromEntries(
    query<{ slug: string; primary_level: string }>(
      url,
      `SELECT slug, primary_level FROM public.listings ORDER BY slug`
    ).map((r) => [r.slug, r.primary_level])
  )
}

function bathBodyDefault(url: string): string {
  return query<{ default_level: string }>(
    url,
    `SELECT default_level FROM public.categories WHERE slug = 'bath-body'`
  )[0]!.default_level
}

describe.skipIf(!DB_REACHABLE)('20261219010000_maker_roles', () => {
  it('makes the 7 Makers and Bath & Body default to maker, nothing else', async () => {
    await withScratchDb('maker_roles', (url) => {
      exec(url, PROD_LIKE)
      applyFile(url, MIGRATION)
      const after = levels(url)
      for (const slug of SEVEN) expect(after[slug]).toBe('maker')
      expect(after['king-queen-emporium']).toBe('local')
      expect(bathBodyDefault(url)).toBe('maker')
    })
  })

  it('never overwrites an owner, a deleted page or a page with maker as an extra', async () => {
    await withScratchDb('maker_roles_guards', (url) => {
      exec(url, PROD_LIKE)
      exec(
        url,
        `UPDATE public.listings SET owner_user_id = '${OWNER}' WHERE slug = 'bubble-bistro';
         UPDATE public.listings SET deleted_at = now() WHERE slug = 'hanahana-beauty-chi';
         UPDATE public.listings SET extra_levels = '{maker}' WHERE slug = 'papa-rozier-farms';
         UPDATE public.listings SET primary_level = 'supplier' WHERE slug = 'mount-airy-candle-co';`
      )
      applyFile(url, MIGRATION)
      const after = levels(url)
      expect(after['bubble-bistro']).toBe('local')
      expect(after['hanahana-beauty-chi']).toBe('local')
      expect(after['papa-rozier-farms']).toBe('local')
      expect(after['mount-airy-candle-co']).toBe('supplier')
      expect(after['black-luxe-candle-co-chi']).toBe('maker')
    })
  })

  it('leaves Bath & Body alone where maker is not allowed (a fresh local database)', async () => {
    await withScratchDb('maker_roles_fresh', (url) => {
      exec(url, `${SCHEMA} INSERT INTO public.categories (slug) VALUES ('bath-body');`)
      applyFile(url, MIGRATION)
      expect(bathBodyDefault(url)).toBe('local')
    })
  })

  it('re-runs as a no-op and rolls back with the DOWN plan in its header', async () => {
    await withScratchDb('maker_roles_down', (url) => {
      exec(url, PROD_LIKE)
      applyFile(url, MIGRATION)
      applyFile(url, MIGRATION)
      expect(Object.values(levels(url)).filter((l) => l === 'maker')).toHaveLength(7)

      exec(
        url,
        `UPDATE listings SET primary_level = 'local'
          WHERE slug IN ('${SEVEN.join("','")}')
            AND owner_user_id IS NULL AND primary_level = 'maker';
         UPDATE categories SET default_level = 'local'
          WHERE slug = 'bath-body' AND 'local' = ANY (allowed_levels);`
      )
      expect(Object.values(levels(url)).every((l) => l === 'local')).toBe(true)
      expect(bathBodyDefault(url)).toBe('local')
    })
  })
})
