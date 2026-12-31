import { beforeEach, describe, expect, it, vi } from 'vitest'

// Records every builder call per table so the test can see the filters the
// sitemap asked for. Listings answer like the hosted API: 1,000 rows at most.
const CAP = 1000
type Row = { id: string; slug: string; entity_type: string; updated_at: null; cities: { slug: string } | null }
const db = { listings: [] as Row[], error: null as { message: string } | null }
const calls: Record<string, Array<[string, unknown[]]>> = {}

function builder(table: string) {
  const chain: Record<string, unknown> = {}
  let afterId = ''
  const record =
    (method: string) =>
    (...args: unknown[]) => {
      ;(calls[table] ??= []).push([method, args])
      if (method === 'gt') afterId = String(args[1])
      return chain
    }
  for (const m of [
    'select',
    'eq',
    'is',
    'in',
    'neq',
    'not',
    'order',
    'limit',
    'gt',
    'gte',
    'lte',
    'or',
  ]) {
    chain[m] = record(m)
  }
  chain.then = (resolve: (v: unknown) => unknown) => {
    if (table !== 'listings') return resolve({ data: [], error: null, count: 0 })
    if (db.error) return resolve({ data: null, error: db.error, count: null })
    const left = db.listings.filter((r) => r.id > afterId)
    return resolve({ data: left.slice(0, CAP), error: null, count: left.length })
  }
  return chain
}

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ from: (table: string) => builder(table) }),
}))

describe('sitemap', () => {
  beforeEach(() => {
    for (const k of Object.keys(calls)) delete calls[k]
    db.listings = []
    db.error = null
  })

  it('leaves out listings the owner hid from search engines', async () => {
    const { default: sitemap } = await import('@/app/sitemap')
    await sitemap()
    expect(calls.listings).toContainEqual(['eq', ['noindex', false]])
    expect(calls.listings).toContainEqual(['eq', ['status', 'published']])
  })
  // Ticket 506: one request stops at 1,000 rows without saying so.
  it('lists every page past 1,000, with or without a city', async () => {
    db.listings = Array.from({ length: 2300 }, (_, i) => ({
      id: `10000000-0000-0000-0000-${String(i).padStart(12, '0')}`,
      slug: `shop-${i}`,
      entity_type: 'business',
      updated_at: null,
      cities: i % 2 ? { slug: 'atlanta-ga' } : null,
    }))
    const { default: sitemap } = await import('@/app/sitemap')
    const urls = (await sitemap()).map((e) => new URL(e.url).pathname).filter((u) => u.includes('/shop-'))
    expect(new Set(urls).size).toBe(2300)
    expect(urls).toContain('/online/business/shop-2298')
    expect(urls).toContain('/atlanta-ga/business/shop-2299')
  })

  it('fails instead of serving a sitemap without the listings', async () => {
    db.error = { message: 'down' }
    const { default: sitemap } = await import('@/app/sitemap')
    await expect(sitemap()).rejects.toThrow('down')
  })
})
