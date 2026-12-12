// =============================================================================
// Ticket 213: stores and stockists
// =============================================================================
// The database half (one-product CHECK, approved needs a date, store dedupe,
// RLS for owners and the public, down) is pinned in
// tests/migrations/stores-stockists.test.ts. Here: the freshness rule, the
// store key and form checks, owners touching only their own products, the
// founder's review (date = the day the brand reported it, no self-review),
// Still There clearing a report, and "Tell us it's not there" writing once
// then answering 429.

import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// ─── A small in-memory stand-in for a Supabase client ─────────────────────────
type Row = Record<string, unknown>

function fakeDb(tables: Record<string, Row[]>, opts: { uniqueStockists?: boolean } = {}) {
  const writes: { table: string; op: string; values?: Row }[] = []

  const from = (table: string) => {
    const preds: ((r: Row) => boolean)[] = []
    let op: 'select' | 'insert' | 'update' | 'delete' = 'select'
    let values: Row = {}
    const match = () => (tables[table] ?? []).filter((r) => preds.every((p) => p(r)))

    const run = (): { data: unknown; error: { code: string } | null } => {
      if (op === 'insert') {
        if (table === 'stockists' && opts.uniqueStockists) {
          const prod = values.marketplace_product_id ?? values.directory_product_id
          const dup = (tables.stockists ?? []).some(
            (r) => r.store_id === values.store_id && (r.marketplace_product_id ?? r.directory_product_id) === prod
          )
          if (dup) return { data: null, error: { code: '23505' } }
        }
        const row = {
          id: `00000000-0000-4000-8000-${String((tables[table] ?? []).length + 1).padStart(12, '0')}`,
          created_at: new Date().toISOString(),
          status: 'active',
          ...values,
        }
        ;(tables[table] ??= []).push(row)
        writes.push({ table, op, values })
        return { data: [row], error: null }
      }
      if (op === 'update') {
        const hit = match()
        for (const r of hit) Object.assign(r, values)
        if (hit.length) writes.push({ table, op, values })
        return { data: hit.map((r) => ({ id: r.id })), error: null }
      }
      if (op === 'delete') {
        const hit = match()
        tables[table] = (tables[table] ?? []).filter((r) => !hit.includes(r))
        if (hit.length) writes.push({ table, op })
        return { data: hit.map((r) => ({ id: r.id })), error: null }
      }
      return { data: match(), error: null }
    }

    const q = {
      select: () => q,
      eq: (k: string, v: unknown) => (preds.push((r) => r[k] === v), q),
      is: (k: string, v: unknown) => (preds.push((r) => (r[k] ?? null) === v), q),
      in: (k: string, vs: unknown[]) => (preds.push((r) => vs.includes(r[k])), q),
      order: () => q,
      insert: (v: Row) => ((op = 'insert'), (values = v), q),
      update: (v: Row) => ((op = 'update'), (values = v), q),
      delete: () => ((op = 'delete'), q),
      maybeSingle: async () => {
        const res = run()
        const rows = (res.data as Row[] | null) ?? []
        return { data: rows[0] ?? null, error: res.error }
      },
      single: async () => {
        const res = run()
        const rows = (res.data as Row[] | null) ?? []
        return { data: rows[0] ?? null, error: res.error }
      },
      then: (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
        Promise.resolve(run()).then(resolve, reject),
    }
    return q
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { db: { from } as any, writes, tables }
}

/** The first row, or a failed test. */
function first<T>(rows: T[] | undefined): T {
  const r = rows?.[0]
  if (r === undefined) throw new Error('expected a row')
  return r
}

// ─── Route mocks (the report endpoint) ────────────────────────────────────────
const hits = new Map<string, number>()
const shared: { viewer: ReturnType<typeof fakeDb> | null; service: ReturnType<typeof fakeDb> | null } = {
  viewer: null,
  service: null,
}

vi.mock('@/lib/security/rate-limit', () => ({
  getClientIp: (h: Headers) => h.get('x-forwarded-for') ?? 'unknown',
  checkRateLimit: async ({ bucket, identifier, limit }: { bucket: string; identifier: string; limit: number }) => {
    const key = `${bucket}|${identifier}`
    const n = (hits.get(key) ?? 0) + 1
    hits.set(key, n)
    return n <= limit
  },
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => shared.viewer!.db,
  createServiceClient: () => shared.service!.db,
}))
vi.mock('@/lib/env', async (orig) => ({
  ...(await orig<typeof import('@/lib/env')>()),
  isFeatureEnabled: () => true,
}))

import {
  FRESHNESS_LABEL,
  STOCKIST_STALE_DAYS,
  addAdminStockist,
  addOwnerStockist,
  approveStockist,
  declineStockist,
  markStillThere,
  ownerPanelRow,
  productFromForm,
  removeOwnerStockist,
  reportStockistMissing,
  stockistFreshness,
  storeInputSchema,
  storeLine,
  storeMatchKey,
} from '@/lib/marketplace/stockists'

const { POST } = await import('@/app/api/marketplace/stockists/[id]/report/route')

const ANA = 'a0000000-0000-4000-8000-000000000001'
const BEN = 'a0000000-0000-4000-8000-000000000002'
const ADMIN = 'a0000000-0000-4000-8000-00000000000a'
const MP = 'c0000000-0000-4000-8000-000000000001'
const DP = 'd0000000-0000-4000-8000-000000000001'
const STOCKIST = 'e0000000-0000-4000-8000-000000000001'
const DAY = 24 * 60 * 60 * 1000

const KROGER = {
  kind: 'physical',
  name: 'Kroger Ponce de Leon',
  banner: 'Kroger',
  address: '725 Ponce de Leon Ave NE',
  city: 'Atlanta',
  state: 'ga',
  zip: '30306',
}
const noGeocode = async () => null

function world(extra: Partial<Record<string, Row[]>> = {}) {
  return fakeDb(
    {
      marketplace_products: [{ id: MP, listings: { owner_user_id: ANA, deleted_at: null } }],
      directory_products: [{ id: DP, directory_brands: { claimed_by: BEN } }],
      stores: [],
      stockists: [],
      ...extra,
    },
    { uniqueStockists: true }
  )
}

function approvedRow(over: Row = {}): Row {
  return {
    id: STOCKIST,
    store_id: 'store-1',
    marketplace_product_id: MP,
    directory_product_id: null,
    status: 'approved',
    source: 'owner',
    submitted_by: ANA,
    created_at: '2026-12-01T15:00:00.000Z',
    brand_updated_at: '2026-12-01T15:00:00.000Z',
    reported_missing_at: null,
    ...over,
  }
}

// ─── Freshness ────────────────────────────────────────────────────────────────
describe('freshness', () => {
  const now = new Date('2026-12-11T12:00:00Z')
  it('is current inside 90 days and stale after', () => {
    const at = (days: number) => new Date(now.getTime() - days * DAY).toISOString()
    expect(stockistFreshness({ brand_updated_at: at(89), reported_missing_at: null }, now)).toBe('current')
    expect(stockistFreshness({ brand_updated_at: at(STOCKIST_STALE_DAYS + 1), reported_missing_at: null }, now)).toBe(
      'stale'
    )
    expect(FRESHNESS_LABEL.stale).toBe('Not Updated in 3 Months')
  })
  it('a report wins over a fresh date', () => {
    expect(
      stockistFreshness({ brand_updated_at: now.toISOString(), reported_missing_at: now.toISOString() }, now)
    ).toBe('reported')
  })
  it('the owner panel shows the date and the amber note', () => {
    const row = ownerPanelRow(
      {
        id: STOCKIST,
        status: 'approved',
        source: 'owner',
        brand_updated_at: '2026-08-01T15:00:00.000Z',
        reported_missing_at: null,
        created_at: '2026-08-01T15:00:00.000Z',
        store: { id: 's', name: 'Kroger', banner: null, kind: 'physical', url: null, address: '1 Main St', city: 'Atlanta', state: 'GA', zip: '30303', status: 'active' },
      },
      now
    )
    expect(row.dateLine).toBe('Updated Aug 1, 2026')
    expect(row.warning).toBe('Not Updated in 3 Months')
    expect(row.storeLine).toBe('Kroger · 1 Main St, Atlanta, GA 30303')
  })
})

// ─── Stores ───────────────────────────────────────────────────────────────────
describe('store key and form', () => {
  it('ignores case, dots, spacing and zip+4', () => {
    const a = storeMatchKey({ kind: 'physical', address: '725  PONCE de Leon Ave. N.E.', zip: '30306-1234' })
    const b = storeMatchKey({ kind: 'physical', address: '725 Ponce de Leon Ave NE', zip: '30306' })
    expect(a).toBe(b)
    expect(a).toBe('725 ponce de leon ave ne|30306')
  })
  it('online stores key on the url without scheme, www or trailing slash', () => {
    expect(storeMatchKey({ kind: 'online', url: 'https://www.Target.com/' })).toBe('url|target.com')
  })
  it('a physical store needs an address and a 5-digit zip; online needs https', () => {
    expect(storeInputSchema.safeParse(KROGER).success).toBe(true)
    expect(storeInputSchema.safeParse({ ...KROGER, zip: '3030' }).success).toBe(false)
    expect(storeInputSchema.safeParse({ ...KROGER, address: '' }).success).toBe(false)
    expect(storeInputSchema.safeParse({ kind: 'online', name: 'Target', url: 'http://target.com' }).success).toBe(false)
    expect(storeInputSchema.safeParse({ kind: 'online', name: 'Target', url: 'https://target.com' }).success).toBe(true)
  })
  it('state is upper-cased', () => {
    const p = storeInputSchema.parse(KROGER)
    expect(p.kind === 'physical' && p.state).toBe('GA')
  })
  it('product ids must be a kind and a uuid', () => {
    const fd = new FormData()
    fd.set('product_kind', 'marketplace')
    fd.set('product_id', 'not-a-uuid')
    expect(productFromForm(fd)).toBeNull()
    fd.set('product_id', MP)
    expect(productFromForm(fd)).toEqual({ kind: 'marketplace', id: MP })
  })
  it('store line for an online store', () => {
    expect(
      storeLine({ id: 's', name: 'Target', banner: null, kind: 'online', url: 'https://www.target.com/', address: null, city: null, state: null, zip: null, status: 'active' })
    ).toBe('Target · target.com')
  })
})

// ─── Owners ───────────────────────────────────────────────────────────────────
describe('owner adds a store', () => {
  it('adds a pending row on their own product, reusing the store', async () => {
    const w = world()
    const r1 = await addOwnerStockist({ userDb: w.db, service: w.db, userId: ANA, product: { kind: 'marketplace', id: MP }, store: KROGER, geocode: noGeocode })
    expect(r1).toEqual({ ok: true })
    const row = first(w.tables.stockists)
    expect(row).toMatchObject({ marketplace_product_id: MP, directory_product_id: null, status: 'pending', source: 'owner', submitted_by: ANA })
    expect(w.tables.stores).toHaveLength(1)
  })
  it('a claimed brand adds to its directory product', async () => {
    const w = world()
    const r = await addOwnerStockist({ userDb: w.db, service: w.db, userId: BEN, product: { kind: 'directory', id: DP }, store: KROGER, geocode: noGeocode })
    expect(r).toEqual({ ok: true })
    expect(first(w.tables.stockists)).toMatchObject({ directory_product_id: DP, marketplace_product_id: null })
  })
  it("another owner's product is refused before anything is written", async () => {
    const w = world()
    const r = await addOwnerStockist({ userDb: w.db, service: w.db, userId: BEN, product: { kind: 'marketplace', id: MP }, store: KROGER, geocode: noGeocode })
    expect(r).toMatchObject({ ok: false, code: 'NOT_YOURS' })
    expect(w.writes).toHaveLength(0)
  })
  it('a deleted listing no longer counts as theirs', async () => {
    const w = world({ marketplace_products: [{ id: MP, listings: { owner_user_id: ANA, deleted_at: '2026-12-01' } }] })
    const r = await addOwnerStockist({ userDb: w.db, service: w.db, userId: ANA, product: { kind: 'marketplace', id: MP }, store: KROGER, geocode: noGeocode })
    expect(r).toMatchObject({ ok: false, code: 'NOT_YOURS' })
  })
  it('the same store twice is ALREADY_LISTED (address written differently)', async () => {
    const w = world()
    const add = (store: unknown) =>
      addOwnerStockist({ userDb: w.db, service: w.db, userId: ANA, product: { kind: 'marketplace', id: MP }, store, geocode: noGeocode })
    // The fake's stores table has no generated column; give it one.
    expect(await add(KROGER)).toEqual({ ok: true })
    first(w.tables.stores).match_key = storeMatchKey(KROGER as never)
    const r = await add({ ...KROGER, address: '725 PONCE DE LEON AVE. N.E.', zip: '30306-0001' })
    expect(r).toMatchObject({ ok: false, code: 'ALREADY_LISTED' })
    expect(w.tables.stores).toHaveLength(1)
  })
  it('a closed store is refused', async () => {
    const w = world({ stores: [{ id: 'store-1', status: 'closed', match_key: storeMatchKey(KROGER as never) }] })
    const r = await addOwnerStockist({ userDb: w.db, service: w.db, userId: ANA, product: { kind: 'marketplace', id: MP }, store: KROGER, geocode: noGeocode })
    expect(r).toMatchObject({ ok: false, code: 'STORE_CLOSED' })
  })
  it('bad store fields come back per field', async () => {
    const w = world()
    const r = await addOwnerStockist({ userDb: w.db, service: w.db, userId: ANA, product: { kind: 'marketplace', id: MP }, store: { ...KROGER, zip: 'abc' }, geocode: noGeocode })
    expect(r).toMatchObject({ ok: false, code: 'VALIDATION_ERROR' })
    expect(r.ok === false && r.fieldErrors?.zip).toBeTruthy()
  })
  it('geocodes a new physical store', async () => {
    const w = world()
    await addOwnerStockist({ userDb: w.db, service: w.db, userId: ANA, product: { kind: 'marketplace', id: MP }, store: KROGER, geocode: async () => ({ lat: 33.77, lng: -84.36 }) })
    expect(first(w.tables.stores)).toMatchObject({ lat: 33.77, lng: -84.36 })
  })
})

describe('owner keeps it current', () => {
  it('Still There moves the date to today and clears a report', async () => {
    const w = world({ stockists: [approvedRow({ reported_missing_at: '2026-12-10T10:00:00.000Z' })] })
    const before = Date.now()
    expect(await markStillThere(w.db, ANA, STOCKIST)).toEqual({ ok: true })
    const row = first(w.tables.stockists)
    expect(row.reported_missing_at).toBeNull()
    expect(new Date(row.brand_updated_at as string).getTime()).toBeGreaterThanOrEqual(before)
    expect(stockistFreshness(row as never)).toBe('current')
  })
  it('Still There on someone else’s row is refused', async () => {
    const w = world({ stockists: [approvedRow()] })
    expect(await markStillThere(w.db, BEN, STOCKIST)).toMatchObject({ ok: false, code: 'NOT_YOURS' })
    expect(w.writes).toHaveLength(0)
  })
  it('Still There on a pending row is refused', async () => {
    const w = world({ stockists: [approvedRow({ status: 'pending', brand_updated_at: null })] })
    expect(await markStillThere(w.db, ANA, STOCKIST)).toMatchObject({ ok: false, code: 'NOT_APPROVED' })
  })
  it('Remove with no row deleted (RLS hid it) is NOT_YOURS', async () => {
    const w = world()
    expect(await removeOwnerStockist(w.db, STOCKIST)).toMatchObject({ ok: false, code: 'NOT_YOURS' })
  })
})

// ─── Review ───────────────────────────────────────────────────────────────────
describe('founder review', () => {
  it('approve dates the row with the day the brand reported it', async () => {
    const w = world({ stockists: [approvedRow({ status: 'pending', brand_updated_at: null, created_at: '2026-12-02T14:00:00.000Z' })] })
    expect(await approveStockist(w.db, STOCKIST, ADMIN)).toEqual({ ok: true })
    expect(first(w.tables.stockists)).toMatchObject({
      status: 'approved',
      reviewed_by: ADMIN,
      brand_updated_at: '2026-12-02T14:00:00.000Z',
    })
  })
  it('no one approves a row they sent as an owner', async () => {
    const w = world({ stockists: [approvedRow({ status: 'pending', brand_updated_at: null, submitted_by: ADMIN })] })
    expect(await approveStockist(w.db, STOCKIST, ADMIN)).toMatchObject({ ok: false, code: 'SELF_REVIEW' })
  })
  it('an answered row cannot be approved again', async () => {
    const w = world({ stockists: [approvedRow()] })
    expect(await approveStockist(w.db, STOCKIST, ADMIN)).toMatchObject({ ok: false, code: 'NOT_PENDING' })
  })
  it('decline takes down a reported, showing row', async () => {
    const w = world({ stockists: [approvedRow({ reported_missing_at: '2026-12-10T10:00:00.000Z' })] })
    expect(await declineStockist(w.db, STOCKIST, ADMIN)).toEqual({ ok: true })
    expect(first(w.tables.stockists).status).toBe('declined')
  })
  it('founder-added rows start pending with source admin', async () => {
    const w = world()
    const r = await addAdminStockist({ service: w.db, adminId: ADMIN, product: { kind: 'directory', id: DP }, store: KROGER, geocode: noGeocode })
    expect(r).toEqual({ ok: true })
    expect(first(w.tables.stockists)).toMatchObject({ status: 'pending', source: 'admin', submitted_by: ADMIN })
    // Founder-added rows are not owner rows, so the founder may approve them.
    expect(await approveStockist(w.db, first(w.tables.stockists).id as string, ADMIN)).toEqual({ ok: true })
  })
})

// ─── "Tell us it's not there" ─────────────────────────────────────────────────
describe('shopper report', () => {
  it('writes once; a second report on the same row writes nothing', async () => {
    const w = world({ stockists: [approvedRow()] })
    expect(await reportStockistMissing(w.db, w.db, STOCKIST)).toEqual({ ok: true, wrote: true })
    expect(await reportStockistMissing(w.db, w.db, STOCKIST)).toEqual({ ok: true, wrote: false })
    expect(w.writes).toHaveLength(1)
    expect(Object.keys(first(w.writes).values ?? {})).toEqual(['reported_missing_at'])
    expect(stockistFreshness(first(w.tables.stockists) as never)).toBe('reported')
  })
  it('a row the viewer cannot see is NOT_FOUND', async () => {
    const service = world({ stockists: [approvedRow({ status: 'pending', brand_updated_at: null })] })
    const viewer = fakeDb({ stockists: [] })
    expect(await reportStockistMissing(viewer.db, service.db, STOCKIST)).toEqual({ ok: false, code: 'NOT_FOUND' })
    expect(service.writes).toHaveLength(0)
  })

  describe('POST /api/marketplace/stockists/[id]/report', () => {
    beforeEach(() => {
      hits.clear()
      const w = world({ stockists: [approvedRow()] })
      // Anon sees the approved row (public read); the service client writes.
      shared.viewer = w
      shared.service = w
    })
    const post = (ip: string) =>
      POST(
        new NextRequest(`http://localhost/api/marketplace/stockists/${STOCKIST}/report`, {
          method: 'POST',
          headers: { 'x-forwarded-for': ip },
        }),
        { params: Promise.resolve({ id: STOCKIST }) }
      )

    it('10 quick reports from one IP: one write, then 429', async () => {
      const statuses: number[] = []
      for (let i = 0; i < 10; i++) statuses.push((await post('203.0.113.9')).status)
      expect(statuses[0]).toBe(200)
      expect(statuses.slice(1).every((s) => s === 429)).toBe(true)
      expect(shared.service!.writes).toHaveLength(1)
      const res = await post('203.0.113.9')
      expect(res.headers.get('Retry-After')).toBe('3600')
    })
    it('nothing about the shopper is written', async () => {
      await post('203.0.113.10')
      expect(shared.service!.writes).toEqual([
        { table: 'stockists', op: 'update', values: { reported_missing_at: expect.any(String) } },
      ])
    })
    it('a bad id is 404', async () => {
      const res = await POST(
        new NextRequest('http://localhost/api/marketplace/stockists/nope/report', { method: 'POST', headers: { 'x-forwarded-for': '203.0.113.11' } }),
        { params: Promise.resolve({ id: 'nope' }) }
      )
      expect(res.status).toBe(404)
    })
  })
})
