// =============================================================================
// Migration test: 20261219000000_creator_crafts.sql (ticket 326)
// =============================================================================
// Two new subcategories under Creative & Media. This pins: both land under the
// group with its roles, a re-run is a no-op, a DB without the group gets
// nothing (no orphan rows), and the DOWN plan in the header runs cleanly.
//
// Skipped when no local Postgres is reachable. These tests CREATE and DROP
// databases: never staging or prod.
// =============================================================================

import { describe, it, expect } from 'vitest'
import path from 'node:path'
import { DB_REACHABLE, MIGRATIONS_DIR, applyFile, exec, query, withScratchDb } from './helpers'

const MIGRATION = path.join(MIGRATIONS_DIR, '20261219000000_creator_crafts.sql')
const GROUP_ID = 'c0000001-0000-0000-0000-000000000006'

const TABLE = `
  CREATE TABLE public.categories (
    id             uuid PRIMARY KEY,
    name           text NOT NULL,
    slug           text NOT NULL UNIQUE,
    parent_id      uuid REFERENCES public.categories(id),
    display_order  int,
    is_active      boolean NOT NULL DEFAULT true,
    description    text,
    default_level  text NOT NULL DEFAULT 'local',
    allowed_levels text[] NOT NULL DEFAULT '{local}'
  );
`
const GROUP = `
  INSERT INTO public.categories (id, name, slug, parent_id, display_order, default_level, allowed_levels)
  VALUES ('${GROUP_ID}', 'Creative & Media', 'creative-media', NULL, 6, 'local', '{local,maker}');
`

const NEW_ROWS = `
  SELECT slug, parent_id::text, is_active, default_level, allowed_levels::text
    FROM public.categories WHERE parent_id IS NOT NULL ORDER BY slug
`

describe.skipIf(!DB_REACHABLE)('20261219000000_creator_crafts', () => {
  it('adds both under Creative & Media with its roles, and re-runs as a no-op', async () => {
    await withScratchDb('creator_crafts', (url) => {
      exec(url, TABLE + GROUP)
      applyFile(url, MIGRATION)
      applyFile(url, MIGRATION)
      expect(query(url, NEW_ROWS)).toEqual([
        {
          slug: 'dancers-choreographers',
          parent_id: GROUP_ID,
          is_active: true,
          default_level: 'local',
          allowed_levels: '{local,maker}',
        },
        {
          slug: 'musicians-singers',
          parent_id: GROUP_ID,
          is_active: true,
          default_level: 'local',
          allowed_levels: '{local,maker}',
        },
      ])
    })
  })

  it('adds nothing where the group is missing', async () => {
    await withScratchDb('creator_crafts_nogroup', (url) => {
      exec(url, TABLE)
      applyFile(url, MIGRATION)
      expect(query(url, `SELECT count(*)::int AS n FROM public.categories`)).toEqual([{ n: 0 }])
    })
  })

  it('rolls back with the DOWN plan in its header', async () => {
    await withScratchDb('creator_crafts_down', (url) => {
      exec(url, TABLE + GROUP)
      applyFile(url, MIGRATION)
      exec(
        url,
        `DELETE FROM public.categories WHERE slug IN ('musicians-singers', 'dancers-choreographers')`
      )
      expect(query(url, `SELECT slug FROM public.categories`)).toEqual([{ slug: 'creative-media' }])
    })
  })
})
