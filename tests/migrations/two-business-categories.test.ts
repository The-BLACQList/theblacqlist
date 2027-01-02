// =============================================================================
// Migration test: 20270125000000_two_business_categories.sql (ticket 511)
// =============================================================================
// Two rows under Professional Services with the right roles, a clean re-run, and
// a DOWN plan that works. Skipped when no local Postgres is reachable. These
// tests CREATE and DROP databases: never staging or prod.
// =============================================================================

import { describe, it, expect } from 'vitest'
import path from 'node:path'
import { readFileSync } from 'node:fs'
import { DB_REACHABLE, MIGRATIONS_DIR, applyFile, exec, query, withScratchDb } from './helpers'

const MIGRATION = path.join(MIGRATIONS_DIR, '20270125000000_two_business_categories.sql')
// Staging and prod ids can differ from seed.sql, so the parent is found by slug.
const PARENT = '99999999-0000-0000-0000-000000000005'
const FIXTURE = `
  CREATE TABLE public.categories (
    id             uuid PRIMARY KEY,
    name           text NOT NULL,
    slug           text NOT NULL UNIQUE,
    parent_id      uuid REFERENCES public.categories(id),
    display_order  int,
    is_active      boolean NOT NULL DEFAULT true,
    description    text,
    default_level  text NOT NULL DEFAULT 'local',
    allowed_levels text[] NOT NULL DEFAULT '{local}',
    CHECK (default_level = ANY (allowed_levels))
  );
  INSERT INTO public.categories (id, name, slug, display_order)
  VALUES ('${PARENT}', 'Professional Services', 'professional-services', 5);
`
const children = (url: string) =>
  query(
    url,
    `SELECT slug, parent_id::text, default_level, array_to_string(allowed_levels, ',') AS levels
       FROM categories WHERE parent_id IS NOT NULL ORDER BY display_order`
  )

describe.skipIf(!DB_REACHABLE)('20270125000000_two_business_categories', () => {
  it('adds both with their roles, and a re-run adds nothing', async () => {
    await withScratchDb('bc_add', async (url) => {
      exec(url, FIXTURE)
      applyFile(url, MIGRATION)
      applyFile(url, MIGRATION)
      expect(children(url)).toEqual([
        { slug: 'architects-engineers', parent_id: PARENT, default_level: 'local', levels: 'local' },
        {
          slug: 'business-supplies-wholesale',
          parent_id: PARENT,
          default_level: 'supplier',
          levels: 'maker,supplier,local',
        },
      ])
    })
  })

  it('rolls back with the DOWN plan in its header', async () => {
    await withScratchDb('bc_down', async (url) => {
      exec(url, FIXTURE)
      applyFile(url, MIGRATION)
      const header = readFileSync(MIGRATION, 'utf8').split('-- Then:\n')[1]!.split('-- ====')[0]!
      exec(url, header.replace(/^--/gm, ''))
      expect(children(url)).toEqual([])
    })
  })
})
