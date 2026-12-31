// Ticket 506: national batches. Runs the real seed script against a fake
// Supabase client, plus the whole-file check on its own.

import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { batchProblems, MAX_BATCH_LIVE, resolveBatchFlags, type BatchRow } from '../scripts/lib/seed-batch'

const h = vi.hoisted(() => ({
  existing: new Set<string>(),
  listings: [] as Record<string, unknown>[],
  deleted: [] as string[],
  detailsError: null as { message: string } | null,
}))

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    rpc: () => ({ maybeSingle: async () => ({ data: null, error: null }) }),
    from(table: string) {
      let result: unknown = { data: [], error: null }
      if (table === 'cities') result = { data: [{ id: 'c1', slug: 'atlanta-ga' }], error: null }
      if (table === 'categories') result = { data: [{ id: 'k1', slug: 'bookstores', parent_id: 'g' }], error: null }
      let one: unknown = { data: null, error: null }
      const b = {
        select: () => b,
        order: () => b,
        range: async () => ({ data: [], error: null }),
        maybeSingle: async () => one,
        delete: () => ({
          eq: async (_c: string, id: string) => {
            h.deleted.push(id)
            return { error: null }
          },
        }),
        upsert: (row: Record<string, unknown>) => {
          if (table === 'listings') {
            const slug = String(row.slug)
            if (!h.existing.has(slug)) {
              h.existing.add(slug)
              h.listings.push(row)
              one = { data: { id: `id-${slug}` }, error: null }
            }
          } else result = { data: null, error: h.detailsError }
          return b
        },
        then: (resolve: (v: unknown) => void) => resolve(result),
      }
      return b
    },
  }),
}))

const row = (over: Partial<BatchRow> & Record<string, unknown> = {}): BatchRow => ({
  name: 'Red Stick Books', slug: 'red-stick-books', tagline: 'Books.', description: 'A bookstore.',
  city_slug: null, city_text: 'Baton Rouge', state: 'LA', category_slug: 'bookstores',
  website_url: 'https://example.com', status: 'published',
  _verified: { on: '2026-12-31', sources: ['x'] },
  ...over,
})

const argv = process.argv
let dir = ''
let manifest = ''

async function run(rows: BatchRow[]) {
  const file = join(dir, 'batch.json')
  writeFileSync(file, JSON.stringify(rows))
  process.argv = ['node', 'seed', `--file=${file}`, `--manifest=${manifest}`]
  const log = vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  // A real exit stops the script, so the stand-in has to stop it too. The
  // script's own catch then exits a second time, which only gets counted.
  let exits = 0
  const exit = vi.spyOn(process, 'exit').mockImplementation((() => {
    if (++exits === 1) throw new Error('exit')
  }) as never)
  vi.resetModules()
  await import('../scripts/seed-launch-listings')
  await vi.waitFor(() => {
    const done = log.mock.calls.some((c) => String(c[0]).includes('Seed complete'))
    expect(done || exit.mock.calls.length > 1).toBe(true)
  })
  const failed = process.exitCode === 1 || exit.mock.calls.length > 0
  process.exitCode = undefined
  return { failed, errors: error.mock.calls.map((c) => String(c[0])) }
}

const added = () =>
  existsSync(manifest)
    ? readFileSync(manifest, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { slug: string; id: string })
    : []

beforeEach(() => {
  process.env['SUPABASE_URL'] = 'http://127.0.0.1:1'
  process.env['SUPABASE_SERVICE_ROLE_KEY'] = 'not-a-key'
  dir = mkdtempSync(join(tmpdir(), 'seed-506-'))
  manifest = join(dir, 'added.jsonl')
  h.existing.clear()
  h.listings.length = 0
  h.deleted.length = 0
  h.detailsError = null
})
afterEach(() => {
  process.argv = argv
  process.exitCode = undefined
  delete process.env['SUPABASE_URL']
  delete process.env['SUPABASE_SERVICE_ROLE_KEY']
  rmSync(dir, { recursive: true, force: true })
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

describe('seeding a national batch', () => {
  it('adds a business outside our cities with no city, and one inside with it', async () => {
    const { failed } = await run([row(), row({ slug: 'peach-books', name: 'Peach Books', city_slug: 'atlanta-ga', city_text: 'Atlanta', state: 'GA' })])
    expect(failed).toBe(false)
    expect(h.listings.map((l) => l.city_id)).toEqual([null, 'c1'])
    expect(added().map((l) => l.slug)).toEqual(['red-stick-books', 'peach-books'])
  })

  it('adds nothing on a second run, and keeps the list of what the first one added', async () => {
    await run([row()])
    await run([row()])
    expect(h.listings).toHaveLength(1)
    expect(added()).toHaveLength(1)
  })

  it('takes a page back when its details fail, and ends as failed', async () => {
    h.detailsError = { message: 'bad price' }
    const { failed, errors } = await run([row()])
    expect(h.deleted).toEqual(['id-red-stick-books'])
    expect(added()).toEqual([])
    expect(failed).toBe(true)
    expect(errors.join()).toContain('Details failed')
  })

  it('writes nothing when any row in the file is wrong', async () => {
    const { failed } = await run([row(), row({ slug: 'no-town', city_text: '' })])
    expect(failed).toBe(true)
    expect(h.listings).toEqual([])
  })
})

describe('the whole-file check', () => {
  const lookups = { cities: { 'atlanta-ga': 'c1' }, categories: { bookstores: 'k1' } }
  const check = (over: Partial<BatchRow>) => batchProblems([row(over)], lookups).join()

  it('passes a good row', () => expect(check({})).toBe(''))
  it('sends a row in one of our cities to that city', () =>
    expect(check({ city_text: 'atlanta', state: 'GA' })).toContain('set city_slug to atlanta-ga'))
  it('names each kind of problem', () => {
    expect(check({ state: 'Louisiana' })).toContain('two-letter state')
    expect(check({ city_slug: 'macon-ga' })).toContain('unknown city')
    expect(check({ category_slug: 'nope' })).toContain('unknown category')
    expect(check({ website_url: null })).toContain('website')
    expect(check({ website_url: null, status: 'draft' })).toBe('')
    expect(check({ _verified: null })).toContain('no proof')
    expect(batchProblems([row(), row()], lookups).join()).toContain('twice')
  })
  it('caps the live pages in one batch', () => {
    const many = Array.from({ length: MAX_BATCH_LIVE + 1 }, (_, i) => row({ slug: `s-${i}` }))
    expect(batchProblems(many, lookups)).toHaveLength(1)
  })
})

describe('the batch flags', () => {
  it('need each other, and never mix with --only', () => {
    expect(resolveBatchFlags(['--yes'])).toBeNull()
    expect(() => resolveBatchFlags(['--file=a.json'])).toThrow('go together')
    expect(() => resolveBatchFlags(['--manifest=a'])).toThrow('go together')
    expect(() => resolveBatchFlags(['--file=a', '--manifest=b', '--only=x'])).toThrow('--only')
  })
})
