// Ticket 483: a receipt photo is deleted 12 months after the receipt was
// reviewed. The receipt and its amount stay. A small in-memory table, so the
// rules are tested on rows rather than on the order of the calls.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { purgeOldReceiptPhotos, receiptPhotoCutoff } from '@/lib/services/expiry/receiptPhotos'

type Row = { id: string; status: string; file_path: string | null; reviewed_at: string | null; amount_cents: number }
const NOW = new Date('2028-01-15T09:00:00.000Z')

function world(rows: Row[], opts: { removeFails?: boolean; duringRemove?: () => void } = {}) {
  const files = new Set(rows.flatMap((r) => (r.file_path ? [r.file_path] : [])))
  const from = (table: string) => {
    expect(table).toBe('receipt_uploads')
    const tests: ((r: Row) => boolean)[] = []
    let patch: Partial<Row> | null = null
    let max = Infinity
    const q = {
      select: () => q,
      update: (p: Partial<Row>) => ((patch = p), q),
      in: (k: keyof Row, v: unknown[]) => (tests.push((r) => v.includes(r[k])), q),
      not: (k: keyof Row) => (tests.push((r) => r[k] !== null), q),
      lt: (k: keyof Row, v: string) => (tests.push((r) => r[k] !== null && String(r[k]) < v), q),
      order: () => q,
      limit: (n: number) => ((max = n), q),
      then: (ok: (v: unknown) => void) => {
        const hit = rows.filter((r) => tests.every((t) => t(r))).slice(0, max)
        if (patch) hit.forEach((r) => Object.assign(r, patch))
        ok({ data: hit.map((r) => ({ ...r })), error: null })
      },
    }
    return q
  }
  const storage = {
    from: (bucket: string) => ({
      remove: async (paths: string[]) => {
        expect(bucket).toBe('receipt-uploads')
        if (opts.removeFails) return { data: null, error: { message: 'storage down' } }
        paths.forEach((p) => files.delete(p))
        opts.duringRemove?.()
        return { data: [], error: null }
      },
    }),
  }
  return { client: { from, storage } as never, files }
}

const row = (id: string, over: Partial<Row> = {}): Row => ({
  id,
  status: 'approved',
  file_path: `u/${id}.jpg`,
  reviewed_at: '2027-01-14T09:00:00.000Z',
  amount_cents: 1250,
  ...over,
})

describe('purgeOldReceiptPhotos', () => {
  it('counts 12 months back', () => {
    expect(receiptPhotoCutoff(NOW)).toBe('2027-01-15T09:00:00.000Z')
  })

  it('deletes old approved and declined photos, and keeps the receipts', async () => {
    const rows = [row('a'), row('b', { status: 'rejected' })]
    const w = world(rows)
    expect(await purgeOldReceiptPhotos(w.client, NOW)).toEqual({ deleted: 2, cutoff: '2027-01-15T09:00:00.000Z' })
    expect([...w.files]).toEqual([])
    expect(rows.map((r) => [r.file_path, r.status, r.amount_cents])).toEqual([
      [null, 'approved', 1250],
      [null, 'rejected', 1250],
    ])
  })

  it('keeps newer photos, and any receipt still waiting for review', async () => {
    const w = world([
      row('new', { reviewed_at: '2027-01-16T09:00:00.000Z' }),
      row('waiting', { status: 'pending_review', reviewed_at: null }),
      row('undone', { status: 'pending_review' }),
    ])
    expect((await purgeOldReceiptPhotos(w.client, NOW)).deleted).toBe(0)
    expect(w.files.size).toBe(3)
  })

  it('leaves the receipt pointing at its photo when the delete fails', async () => {
    const rows = [row('a')]
    await expect(purgeOldReceiptPhotos(world(rows, { removeFails: true }).client, NOW)).rejects.toThrow('storage down')
    expect(rows[0]!.file_path).toBe('u/a.jpg')
  })

  it('never clears a new photo sent in while it runs', async () => {
    const rows = [row('a')]
    const w = world(rows, {
      duringRemove: () => Object.assign(rows[0]!, { status: 'pending_review', reviewed_at: null, file_path: 'u/new.jpg' }),
    })
    expect((await purgeOldReceiptPhotos(w.client, NOW)).deleted).toBe(0)
    expect(rows[0]!.file_path).toBe('u/new.jpg')
  })

  it('works through more than one batch', async () => {
    const w = world(Array.from({ length: 120 }, (_, i) => row(`r${i}`)))
    expect((await purgeOldReceiptPhotos(w.client, NOW)).deleted).toBe(120)
    expect(w.files.size).toBe(0)
  })

  it('runs every day with the other sweeps', () => {
    const route = readFileSync('app/api/cron/expiry/route.ts', 'utf8')
    expect(route).toContain('results.receiptPhotos = await purgeOldReceiptPhotos(supabase, now)')
    expect(route).toContain("failures.push('receiptPhotos')")
  })
})
