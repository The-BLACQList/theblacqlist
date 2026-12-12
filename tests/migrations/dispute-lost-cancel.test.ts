// =============================================================================
// Migration test: 20270103000000_dispute_lost_cancel.sql
// =============================================================================
// Rehearsal finding F1 (ticket 229). What this pins:
//
//   * cancel_reason takes 'dispute_lost' and still refuses anything else.
//   * The reasons before it still work.
//   * Running it twice is safe, and the DOWN block in the header undoes it.
//
// Skipped when no local Postgres is reachable (DB_REACHABLE). These tests CREATE
// and DROP databases. The harness must never point at staging or production.
// =============================================================================

import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

import { DB_REACHABLE, MIGRATIONS_DIR, applyFile, exec, raises, withScratchDb } from './helpers'

const MIGRATION = path.join(MIGRATIONS_DIR, '20270103000000_dispute_lost_cancel.sql')

// The table as 228 left it: just the column and its CHECK.
const FIXTURE = `
  CREATE TABLE seller_orders (id serial PRIMARY KEY, cancel_reason text);
  ALTER TABLE seller_orders ADD CONSTRAINT so_cancel_reason
    CHECK (cancel_reason IS NULL OR cancel_reason IN ('auto_late', 'buyer_delay', 'admin', 'buyer_request'));
`

const put = (reason: string) => `INSERT INTO seller_orders (cancel_reason) VALUES ('${reason}');`

function downBlock(): string {
  const sql = fs.readFileSync(MIGRATION, 'utf8')
  const down = sql.split('-- DOWN')[1]!.split('-- ====')[0]!
  return down
    .split('\n')
    .filter((l) => l.startsWith('--   '))
    .map((l) => l.slice(5))
    .join('\n')
}

describe.skipIf(!DB_REACHABLE)('20270103000000_dispute_lost_cancel', () => {
  it('allows dispute_lost and keeps the other reasons and the CHECK', async () => {
    await withScratchDb('dispute_lost_cancel', (url) => {
      exec(url, FIXTURE)
      expect(raises(url, put('dispute_lost'))).toBe(true)
      applyFile(url, MIGRATION)
      applyFile(url, MIGRATION)
      for (const r of ['auto_late', 'buyer_delay', 'admin', 'buyer_request', 'dispute_lost']) {
        expect(raises(url, put(r))).toBe(false)
      }
      expect(raises(url, put('lost'))).toBe(true)
    })
  })

  it('DOWN moves dispute_lost rows to admin and restores the old CHECK', async () => {
    await withScratchDb('dispute_lost_cancel_down', (url) => {
      exec(url, FIXTURE)
      applyFile(url, MIGRATION)
      exec(url, put('dispute_lost'))
      exec(url, downBlock())
      expect(exec(url, `SELECT string_agg(cancel_reason, ',') FROM seller_orders;`).trim()).toBe('admin')
      expect(raises(url, put('dispute_lost'))).toBe(true)
    })
  })
})
