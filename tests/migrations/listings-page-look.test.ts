// =============================================================================
// Migration test: 20261217000000_listings_page_look.sql (ticket 325)
// =============================================================================
// The owner's page look is one nullable column with three allowed values.
// This pins: existing rows stay NULL (no page changes on apply), only cover,
// split and photo are accepted, NULL is accepted (back to the suggested look),
// re-applying is safe, and the DOWN plan in the header runs cleanly.
//
// Skipped when no local Postgres is reachable. These tests CREATE and DROP
// databases: never staging or prod.
// =============================================================================

import { describe, it, expect } from 'vitest'
import path from 'node:path'
import {
  DB_REACHABLE,
  MIGRATIONS_DIR,
  applyFile,
  exec,
  query,
  raises,
  withScratchDb,
} from './helpers'

const MIGRATION = path.join(MIGRATIONS_DIR, '20261217000000_listings_page_look.sql')
const LISTING_ID = '44444444-4444-4444-4444-444444444444'

const FIXTURE = `
  CREATE TABLE public.listings (
    id   uuid PRIMARY KEY,
    name text NOT NULL
  );
  INSERT INTO public.listings (id, name) VALUES ('${LISTING_ID}', 'Sample Co');
`

describe.skipIf(!DB_REACHABLE)('20261217000000_listings_page_look', () => {
  it('adds page_look, NULL on existing rows, three values only', async () => {
    await withScratchDb('page_look', (url) => {
      exec(url, FIXTURE)
      applyFile(url, MIGRATION)

      expect(query(url, `SELECT page_look FROM public.listings`)).toEqual([{ page_look: null }])

      for (const look of ['cover', 'split', 'photo'])
        expect(
          raises(url, `UPDATE public.listings SET page_look = '${look}' WHERE id = '${LISTING_ID}'`)
        ).toBe(false)
      expect(
        raises(url, `UPDATE public.listings SET page_look = NULL WHERE id = '${LISTING_ID}'`)
      ).toBe(false)
      for (const bad of ['Cover', 'grid', ''])
        expect(
          raises(url, `UPDATE public.listings SET page_look = '${bad}' WHERE id = '${LISTING_ID}'`)
        ).toBe(true)
    })
  })

  it('re-applies cleanly and keeps a saved look', async () => {
    await withScratchDb('page_look_rerun', (url) => {
      exec(url, FIXTURE)
      applyFile(url, MIGRATION)
      exec(url, `UPDATE public.listings SET page_look = 'split'`)
      applyFile(url, MIGRATION)
      expect(query(url, `SELECT page_look FROM public.listings`)).toEqual([{ page_look: 'split' }])
    })
  })

  it('rolls back with the DOWN plan in its header', async () => {
    await withScratchDb('page_look_down', (url) => {
      exec(url, FIXTURE)
      applyFile(url, MIGRATION)
      exec(url, `ALTER TABLE public.listings DROP CONSTRAINT IF EXISTS listings_page_look_check`)
      exec(url, `ALTER TABLE public.listings DROP COLUMN IF EXISTS page_look`)
      expect(
        query(
          url,
          `SELECT column_name FROM information_schema.columns WHERE table_name = 'listings' AND column_name = 'page_look'`
        )
      ).toEqual([])
    })
  })
})
