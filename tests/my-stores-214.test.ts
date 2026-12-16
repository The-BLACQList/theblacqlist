// Ticket 214: My Stores. The pure parts (labels, id cleaning, the ZIP list
// parser), the signed-out picks in localStorage (try/catch, never a ZIP), the
// server helpers against a fake client, the routes (404 while the Shop is
// closed, 401 signed out where an account is needed, 400 on a bad ZIP), and
// the browser store (sign-in merge clears the device copy, Not Now sticks).
// The tables, the distance function and RLS are in
// tests/migrations/my-stores.test.ts.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn(), createServiceClient: vi.fn() }))
vi.mock('@/lib/security/rate-limit', () => ({
  checkRateLimit: vi.fn(async () => true),
  getClientIp: () => '203.0.113.9',
}))

import { buildUsZipRows, fromZipCsv, toZipCsv, zip5 } from '@/lib/geo/usZips'
import {
  LOCAL_STORES_KEY,
  MAX_IDS_PER_REQUEST,
  NOT_NOW_KEY,
  chipLabel,
  cleanIds,
  distanceLabel,
  saveLabel,
  storeAddressLine,
  type MyStore,
} from '@/lib/marketplace/myStores/shared'
import { readLocalIds, readNotNow, writeLocalIds, writeNotNow } from '@/lib/marketplace/myStores/local'
import { createClient } from '@/lib/supabase/server'
import { checkRateLimit } from '@/lib/security/rate-limit'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const store = (n: number, name = `Store ${n}`): MyStore => ({
  id: id(n),
  name,
  banner: null,
  address: `${n} Main St`,
  city: 'Atlanta',
  state: 'GA',
})

// ─── shared ──────────────────────────────────────────────────────────────────

describe('labels', () => {
  it('chip: Pick Your Stores, the name, or the count', () => {
    expect(chipLabel([])).toBe('Pick Your Stores')
    expect(chipLabel([{ name: 'Test Market' }])).toBe('Test Market')
    expect(chipLabel([{ name: 'A' }, { name: 'B' }])).toBe('2 Stores')
  })

  it('save button carries the count', () => {
    expect(saveLabel(0)).toBe('Save My Stores')
    expect(saveLabel(3)).toBe('Save My Stores (3)')
  })

  it('distance and address', () => {
    expect(distanceLabel(0.43)).toBe('0.4 mi')
    expect(distanceLabel(12.6)).toBe('13 mi')
    expect(storeAddressLine({ address: '100 Edgewood Ave NE', city: 'Atlanta', state: 'GA' })).toBe(
      '100 Edgewood Ave NE, Atlanta, GA'
    )
    expect(storeAddressLine({ address: null, city: 'Atlanta', state: ' ' })).toBe('Atlanta')
  })
})

describe('cleanIds', () => {
  it('keeps unique lowercase uuids in order and drops the rest', () => {
    expect(cleanIds([id(2), 'nope', id(1).toUpperCase(), id(2), 7, null])).toEqual([id(2), id(1)])
    expect(cleanIds('x')).toEqual([])
    expect(cleanIds(undefined)).toEqual([])
  })

  it('guards the request size without capping the picks below it', () => {
    const many = Array.from({ length: MAX_IDS_PER_REQUEST + 20 }, (_, i) => id(i + 1))
    expect(cleanIds(many)).toHaveLength(MAX_IDS_PER_REQUEST)
    expect(cleanIds(many.slice(0, 20))).toHaveLength(20)
  })
})

// ─── ZIP list ────────────────────────────────────────────────────────────────

describe('us zips', () => {
  it('zip5 takes 5 digits or ZIP+4 and nothing else', () => {
    expect(zip5('30303')).toBe('30303')
    expect(zip5(' 30303-1234 ')).toBe('30303')
    expect(zip5('3030')).toBeNull()
    expect(zip5('30303-12')).toBeNull()
    expect(zip5('abcde')).toBeNull()
  })

  it('parses the Census gazetteer by header name and round-trips the CSV', () => {
    const gaz = [
      'GEOID\tALAND\tAWATER\tALAND_SQMI\tAWATER_SQMI\tINTPTLAT\tINTPTLONG                                                                                                               ',
      '30303\t1\t0\t0\t0\t33.752845\t-84.390226        ',
      '00601\t1\t0\t0\t0\t18.180555\t-66.749961',
      'bad\t1\t0\t0\t0\t1\t1',
    ].join('\n')
    const rows = buildUsZipRows(gaz)
    expect(rows).toEqual([
      { zip: '00601', lat: 18.180555, lng: -66.749961 },
      { zip: '30303', lat: 33.752845, lng: -84.390226 },
    ])
    expect(fromZipCsv(toZipCsv(rows))).toEqual(rows)
  })
})

// ─── device picks ────────────────────────────────────────────────────────────

describe('the signed-out picks in localStorage', () => {
  let ls: Map<string, string>

  beforeEach(() => {
    ls = new Map()
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => ls.get(k) ?? null,
        setItem: (k: string, v: string) => ls.set(k, v),
        removeItem: (k: string) => ls.delete(k),
      },
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('keeps store ids and nothing else, and removes the key when empty', () => {
    writeLocalIds([id(1), id(2), 'junk'])
    expect(JSON.parse(ls.get(LOCAL_STORES_KEY)!)).toEqual({ ids: [id(1), id(2)] })
    expect(readLocalIds()).toEqual([id(1), id(2)])
    writeLocalIds([])
    expect(ls.has(LOCAL_STORES_KEY)).toBe(false)
  })

  it('cleans what it reads', () => {
    ls.set(LOCAL_STORES_KEY, JSON.stringify({ ids: [id(1), id(1), 'x'], zip: '30303' }))
    expect(readLocalIds()).toEqual([id(1)])
    ls.set(LOCAL_STORES_KEY, '{not json')
    expect(readLocalIds()).toEqual([])
  })

  it('Not Now is remembered', () => {
    expect(readNotNow()).toBe(false)
    writeNotNow()
    expect(ls.get(NOT_NOW_KEY)).toBe('1')
    expect(readNotNow()).toBe(true)
  })

  it('never throws when storage is off', () => {
    const boom = () => {
      throw new Error('SecurityError')
    }
    vi.stubGlobal('window', { localStorage: { getItem: boom, setItem: boom, removeItem: boom } })
    expect(readLocalIds()).toEqual([])
    expect(() => writeLocalIds([id(1)])).not.toThrow()
    expect(readNotNow()).toBe(false)
    expect(() => writeNotNow()).not.toThrow()
  })
})

// ─── server helpers ──────────────────────────────────────────────────────────

type Call = { table: string; op: string; args: unknown[] }[]

/**
 * A chainable stand-in for the Supabase client. Each from() chain records its
 * calls; awaiting it answers from `answer(table, ops)`.
 */
function fakeDb(answer: (table: string, ops: Call) => { data?: unknown; error?: unknown }) {
  const chains: Call[] = []
  const rpc = vi.fn(async (_fn: string, _args: unknown) => answer('rpc', []))
  const from = (table: string) => {
    const calls: Call = []
    chains.push(calls)
    const chain: Record<string, unknown> = {}
    for (const op of ['select', 'insert', 'upsert', 'delete', 'eq', 'in', 'not', 'order']) {
      chain[op] = (...args: unknown[]) => {
        calls.push({ table, op, args })
        return chain
      }
    }
    chain.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) =>
      Promise.resolve(answer(table, calls)).then(res, rej)
    return chain
  }
  return { db: { from, rpc } as never, chains, rpc }
}

const storeRow = (n: number) => ({ ...store(n) })

describe('server helpers', () => {
  it('storesNearZip turns away a bad ZIP before any call', async () => {
    const { storesNearZip } = await import('@/lib/marketplace/myStores/server')
    const { db, rpc } = fakeDb(() => ({}))
    expect(await storesNearZip(db, '303')).toEqual({ ok: false, error: 'Enter a 5-digit ZIP code.' })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('storesNearZip sends 5 digits and maps distance', async () => {
    const { storesNearZip } = await import('@/lib/marketplace/myStores/server')
    const { db, rpc } = fakeDb(() => ({
      data: { known: true, stores: [{ ...storeRow(1), distance_mi: 0.4 }] },
      error: null,
    }))
    const r = await storesNearZip(db, '30303-1234')
    expect(rpc).toHaveBeenCalledWith('stores_near_zip', { p_zip: '30303', p_miles: 25, p_limit: 50 })
    expect(r).toEqual({ ok: true, known: true, stores: [{ ...store(1), distanceMi: 0.4 }] })
  })

  it('pickableStores keeps the given order and drops unknown ids', async () => {
    const { pickableStores } = await import('@/lib/marketplace/myStores/server')
    const { db, chains } = fakeDb(() => ({ data: [storeRow(2), storeRow(1)], error: null }))
    expect((await pickableStores(db, [id(1), id(3), id(2)])).map((s) => s.id)).toEqual([id(1), id(2)])
    expect(chains[0]).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ op: 'eq', args: ['kind', 'physical'] }),
        expect.objectContaining({ op: 'eq', args: ['status', 'active'] }),
      ])
    )
  })

  it('replaceMyStores deletes what is not kept and adds the rest; 20 picks save', async () => {
    const { replaceMyStores } = await import('@/lib/marketplace/myStores/server')
    const ids = Array.from({ length: 20 }, (_, i) => id(i + 1))
    const { db, chains } = fakeDb((table, ops) => {
      if (table === 'stores') return { data: ids.map((_, i) => storeRow(i + 1)), error: null }
      if (ops.some((o) => o.op === 'order'))
        return {
          data: ids.map((_, i) => ({ created_at: '', stores: { ...storeRow(i + 1), kind: 'physical', status: 'active' } })),
          error: null,
        }
      return { error: null }
    })
    const saved = await replaceMyStores(db, 'user-1', ids)
    expect(saved).toHaveLength(20)
    const del = chains.find((c) => c.some((o) => o.op === 'delete'))!
    expect(del).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ op: 'eq', args: ['profile_id', 'user-1'] }),
        expect.objectContaining({ op: 'not', args: ['store_id', 'in', `(${ids.join(',')})`] }),
      ])
    )
    const up = chains.flat().find((o) => o.op === 'upsert')!
    expect((up.args[0] as unknown[]).length).toBe(20)
    expect(up.args[1]).toEqual({ onConflict: 'profile_id,store_id', ignoreDuplicates: true })
  })

  it('replaceMyStores with nothing clears every row and inserts none', async () => {
    const { replaceMyStores } = await import('@/lib/marketplace/myStores/server')
    const { db, chains } = fakeDb(() => ({ data: [], error: null }))
    await replaceMyStores(db, 'user-1', [])
    const del = chains.find((c) => c.some((o) => o.op === 'delete'))!
    expect(del.some((o) => o.op === 'not')).toBe(false)
    expect(chains.flat().some((o) => o.op === 'upsert')).toBe(false)
  })

  it('getMyStores drops stores that closed', async () => {
    const { getMyStores } = await import('@/lib/marketplace/myStores/server')
    const { db } = fakeDb(() => ({
      data: [
        { created_at: '', stores: { ...storeRow(1), kind: 'physical', status: 'active' } },
        { created_at: '', stores: { ...storeRow(2), kind: 'physical', status: 'closed' } },
      ],
      error: null,
    }))
    expect((await getMyStores(db, 'user-1')).map((s) => s.id)).toEqual([id(1)])
  })
})

// ─── routes ──────────────────────────────────────────────────────────────────

function signedIn(userId: string | null, db?: unknown) {
  const auth = { getUser: async () => ({ data: { user: userId ? { id: userId } : null } }) }
  vi.mocked(createClient).mockResolvedValue({ auth, ...(db as object) } as never)
}

const req = (method: string, body?: unknown) =>
  new Request('http://localhost/api/x', {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })

describe('routes', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('every route 404s while the Shop is closed', async () => {
    vi.stubEnv('FEATURE_MARKETPLACE_OPEN', '')
    signedIn('user-1')
    const near = await import('@/app/api/marketplace/stores/near/route')
    const lookup = await import('@/app/api/marketplace/stores/lookup/route')
    const mine = await import('@/app/api/marketplace/my-stores/route')
    const merge = await import('@/app/api/marketplace/my-stores/merge/route')
    for (const res of [
      await near.POST(req('POST', { zip: '30303' })),
      await lookup.POST(req('POST', { ids: [] })),
      await mine.GET(req('GET')),
      await mine.PUT(req('PUT', { ids: [] })),
      await merge.POST(req('POST', { ids: [] })),
    ]) {
      expect(res.status).toBe(404)
    }
  })

  describe('with the Shop open', () => {
    beforeEach(() => vi.stubEnv('FEATURE_MARKETPLACE_OPEN', 'true'))

    it('signed out: GET says so, PUT and merge need sign-in', async () => {
      signedIn(null)
      const mine = await import('@/app/api/marketplace/my-stores/route')
      const merge = await import('@/app/api/marketplace/my-stores/merge/route')
      const get = await mine.GET(req('GET'))
      expect(await get.json()).toEqual({ data: { signedIn: false, stores: [] } })
      expect((await mine.PUT(req('PUT', { ids: [id(1)] }))).status).toBe(401)
      expect((await merge.POST(req('POST', { ids: [id(1)] }))).status).toBe(401)
    })

    it('near: 400 on a bad ZIP, and the ZIP is not echoed back', async () => {
      const { db } = fakeDb(() => ({ data: { known: true, stores: [] }, error: null }))
      signedIn(null, db)
      const near = await import('@/app/api/marketplace/stores/near/route')
      expect((await near.POST(req('POST', { zip: 'abc' }))).status).toBe(400)
      const ok = await near.POST(req('POST', { zip: '30303' }))
      expect(ok.status).toBe(200)
      expect(JSON.stringify(await ok.json())).not.toContain('30303')
    })

    it('429 when the rate limit says no', async () => {
      signedIn(null)
      vi.mocked(checkRateLimit).mockResolvedValueOnce(false)
      const near = await import('@/app/api/marketplace/stores/near/route')
      expect((await near.POST(req('POST', { zip: '30303' }))).status).toBe(429)
    })
  })
})

// ─── browser store ───────────────────────────────────────────────────────────

describe('the browser store', () => {
  let ls: Map<string, string>
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(async () => {
    ls = new Map()
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => ls.get(k) ?? null,
        setItem: (k: string, v: string) => ls.set(k, v),
        removeItem: (k: string) => ls.delete(k),
      },
    })
    vi.stubGlobal('document', { activeElement: null, querySelector: () => null })
    vi.stubGlobal('HTMLElement', class {})
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const c = await import('@/lib/marketplace/myStores/client')
    c.resetMyStoresForTests()
  })
  afterEach(() => vi.unstubAllGlobals())

  const answer = (data: unknown) => ({ ok: true, json: async () => ({ data }) })

  it('at sign-in, device picks merge into the account and leave the device', async () => {
    const c = await import('@/lib/marketplace/myStores/client')
    ls.set(LOCAL_STORES_KEY, JSON.stringify({ ids: [id(1), id(2)] }))
    fetchMock
      .mockResolvedValueOnce(answer({ signedIn: true, stores: [] }))
      .mockResolvedValueOnce(answer({ stores: [store(1), store(2)] }))
    await c.ensureMyStoresLoaded()
    expect(fetchMock.mock.calls[1]![0]).toBe('/api/marketplace/my-stores/merge')
    expect(JSON.parse(fetchMock.mock.calls[1]![1].body)).toEqual({ ids: [id(1), id(2)] })
    expect(ls.has(LOCAL_STORES_KEY)).toBe(false)
  })

  it('signed out, saving writes ids to the device and asks no server', async () => {
    const c = await import('@/lib/marketplace/myStores/client')
    fetchMock.mockResolvedValueOnce(answer({ signedIn: false, stores: [] }))
    await c.ensureMyStoresLoaded()
    await c.saveMyStores([{ ...store(1), distanceMi: 0.4 }, store(2)])
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(JSON.parse(ls.get(LOCAL_STORES_KEY)!)).toEqual({ ids: [id(1), id(2)] })
  })

  it('signed out, a store that closed drops off the device', async () => {
    const c = await import('@/lib/marketplace/myStores/client')
    ls.set(LOCAL_STORES_KEY, JSON.stringify({ ids: [id(1), id(2)] }))
    fetchMock
      .mockResolvedValueOnce(answer({ signedIn: false, stores: [] }))
      .mockResolvedValueOnce(answer({ stores: [store(2)] }))
    await c.ensureMyStoresLoaded()
    expect(JSON.parse(ls.get(LOCAL_STORES_KEY)!)).toEqual({ ids: [id(2)] })
  })

  it('asks once; Not Now keeps it from asking again on this device', async () => {
    const c = await import('@/lib/marketplace/myStores/client')
    fetchMock.mockResolvedValue(answer({ signedIn: false, stores: [] }))
    await c.askForMyStores()
    expect(c.myStoresSnapshot().sheetOpen).toBe(true)
    c.closeMyStoresSheet(true)
    expect(ls.get(NOT_NOW_KEY)).toBe('1')
    c.resetMyStoresForTests()
    await c.askForMyStores()
    expect(c.myStoresSnapshot().sheetOpen).toBe(false)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('does not ask a shopper who already has stores', async () => {
    const c = await import('@/lib/marketplace/myStores/client')
    fetchMock.mockResolvedValue(answer({ signedIn: true, stores: [store(1)] }))
    await c.askForMyStores()
    expect(c.myStoresSnapshot().sheetOpen).toBe(false)
    expect(ls.has(NOT_NOW_KEY)).toBe(false)
  })

  it('Save closes without setting Not Now', async () => {
    const c = await import('@/lib/marketplace/myStores/client')
    c.openMyStoresSheet(null)
    c.closeMyStoresSheet()
    expect(ls.has(NOT_NOW_KEY)).toBe(false)
  })
})

// ─── privacy line and wiring ─────────────────────────────────────────────────

describe('wiring', () => {
  const read = async (p: string) => (await import('node:fs')).readFileSync(p, 'utf8')

  it('the privacy policy names My Stores while the Shop is open, and says the ZIP is not saved', async () => {
    const policy = await read('app/(public)/privacy/PrivacyPolicy.tsx')
    expect(policy).toMatch(/\{shopStores && \(/)
    expect(policy).toMatch(/we don&apos;t save it/)
    for (const p of ['app/(public)/privacy/page.tsx', 'app/(public)/privacy/upcoming/page.tsx']) {
      expect(await read(p)).toContain("shopStores={isFeatureEnabled('marketplaceOpen')}")
    }
  })

  it('the chip, the sheet and the /account section wait for the Shop flag', async () => {
    expect(await read('app/(public)/marketplace/layout.tsx')).toContain("if (!isFeatureEnabled('marketplaceOpen')) return children")
    expect(await read('app/account/(overview)/page.tsx')).toContain(
      "const myStores = isFeatureEnabled('marketplaceOpen') ? <MyStoresAccountSection /> : null"
    )
    expect(await read('app/(public)/marketplace/products/page.tsx')).toContain(
      "{isFeatureEnabled('marketplaceOpen') && <MyStoresPrompt />}"
    )
  })
})
