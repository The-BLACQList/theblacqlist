// Ticket 493 (founder, 2026-12-24): a total needs 5 receipts AND 5 different
// people. These run the real reads, routes and account page against a stand-in
// database, so what they check is what would leave the server.

import { createElement, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  AGGREGATE_MIN_CONTRIBUTORS,
  AGGREGATE_MIN_TRANSACTIONS,
  clearsPrivacyBar,
  communityTotals,
} from '@/lib/spend/aggregate-privacy'

type Row = Record<string, unknown> & { id: string }

const uuid = (prefix: string, n: number) =>
  `${prefix}0000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const person = (n: number) => uuid('c', n)

const SOLO = uuid('a', 1) // many receipts, one person
const SHARED = uuid('a', 2) // five receipts, five people
const ATLANTA = uuid('d', 1)
const MACON = uuid('d', 2)
const FOOD = uuid('e', 1)
const BOOKS = uuid('e', 2)

const db: Record<string, Row[]> = {}
const fail = new Set<string>()

/** Filters, sorts nothing, and answers like PostgREST for the calls these reads make. */
function query(table: string) {
  let rows = db[table] ?? []
  let limit = 1000
  const chain: Record<string, unknown> = {}
  const keep = (test: (r: Row) => boolean) => {
    rows = rows.filter(test)
    return chain
  }
  chain.select = () => chain
  chain.order = () => chain
  chain.is = () => chain
  chain.eq = (c: string, v: unknown) => keep((r) => r[c] === v)
  chain.not = (c: string) => keep((r) => r[c] !== null)
  chain.in = (c: string, ids: unknown[]) => keep((r) => ids.includes(r[c]))
  chain.gt = (c: string, v: string) => keep((r) => String(r[c]) > v)
  chain.gte = (c: string, v: number) => keep((r) => Number(r[c]) >= v)
  chain.limit = (n: number) => {
    limit = n
    return chain
  }
  chain.then = (resolve: (v: unknown) => unknown) =>
    resolve(
      fail.has(table)
        ? { data: null, error: { message: 'boom' }, count: null }
        : { data: rows.slice(0, limit), error: null, count: rows.length }
    )
  return chain
}

vi.mock('@/lib/supabase/server', () => ({
  createServiceClient: () => ({ from: query }),
  createClient: async () => ({
    from: query,
    auth: { getUser: async () => ({ data: { user: null } }) },
  }),
}))

import { createServiceClient } from '@/lib/supabase/server'
import { DELETED_PERSON, readCountedSpend } from '@/lib/spend/counted-spend'
import {
  latestPublishable,
  publishableIds,
  readTopEdges,
  readTopNodes,
} from '@/lib/spend/publishable-spend'
import { GET as exportGet } from '@/app/api/flow-map/export/route'
import CommunitySpendPage from '@/app/account/community-spend/page'

let nextId = 0
/** One counted receipt, and the running totals the review step would have written. */
function receipt(
  listingId: string,
  cityId: string,
  userId: string | null,
  cents = 1000,
  optOut = false
) {
  db.spend_events!.push({
    id: uuid('b', ++nextId),
    amount_cents: cents,
    listing_id: listingId,
    city_id: cityId,
    created_at: '2026-12-24T00:00:00Z',
    aggregate_opt_out: optOut,
    receipt_uploads: userId ? { user_id: userId } : null,
  })
  if (optOut) return
  const add = (table: string, match: Row) => {
    const found = db[table]!.find((r) => r.id === match.id)
    const row = found ?? { ...match, total_amount_cents: 0, transaction_count: 0 }
    row.total_amount_cents = Number(row.total_amount_cents) + cents
    row.transaction_count = Number(row.transaction_count) + 1
    if (!found) db[table]!.push(row)
  }
  add('flow_nodes', { id: `n-${listingId}`, node_type: 'business', entity_id: listingId })
  add('flow_nodes', { id: `n-${cityId}`, node_type: 'city', entity_id: cityId })
  add('flow_edges', {
    id: `e-${listingId}-${cityId}`,
    source_node_id: `n-${listingId}`,
    target_node_id: `n-${cityId}`,
  })
}

const service = () => createServiceClient()
const spend = async () => (await readCountedSpend(service())).data
const csv = async (dataset: string) => {
  const res = await exportGet(new Request(`http://localhost/x?dataset=${dataset}`))
  return { status: res.status, body: await res.text() }
}

beforeEach(() => {
  nextId = 0
  fail.clear()
  db.spend_events = []
  db.flow_nodes = []
  db.flow_edges = []
  db.listings = [
    { id: SOLO, name: 'Solo Diner', slug: 'solo-diner', category_id: FOOD },
    { id: SHARED, name: 'Shared Books', slug: 'shared-books', category_id: BOOKS },
  ]
  db.cities = [
    { id: ATLANTA, name: 'Atlanta', slug: 'atlanta' },
    { id: MACON, name: 'Macon', slug: 'macon' },
  ]
  db.categories = [
    { id: FOOD, name: 'Food Category' },
    { id: BOOKS, name: 'Books Category' },
  ]
})

describe('the bar', () => {
  it('asks for at least as many people as receipts, so words naming only people are true', () => {
    expect(AGGREGATE_MIN_CONTRIBUTORS).toBe(5)
    expect(AGGREGATE_MIN_CONTRIBUTORS).toBeGreaterThanOrEqual(AGGREGATE_MIN_TRANSACTIONS)
  })

  it.each([
    ['5 receipts from 1 person', [1, 1, 1, 1, 1], false],
    ['20 receipts from 4 people', Array.from({ length: 20 }, (_, i) => (i % 4) + 1), false],
    ['4 receipts from 4 people', [1, 2, 3, 4], false],
    ['5 receipts from 5 people', [1, 2, 3, 4, 5], true],
    ['5 deleted accounts, together one person', [0, 0, 0, 0, 0], false],
    ['4 people and one deleted account', [0, 1, 2, 3, 4], true],
  ])('%s', (_name, people, clears) => {
    expect(clearsPrivacyBar(people.map((p) => ({ person: p })))).toBe(clears)
  })
})

describe('readCountedSpend', () => {
  it('numbers people without letting an account id out', async () => {
    receipt(SHARED, ATLANTA, person(1))
    receipt(SHARED, ATLANTA, person(2))
    receipt(SHARED, ATLANTA, person(1))
    receipt(SHARED, ATLANTA, null)
    const rows = await spend()
    expect(rows.map((r) => r.person)).toEqual([1, 2, 1, DELETED_PERSON])
    expect(JSON.stringify(rows)).not.toMatch(/user_id|receipt_uploads|c0000000/)
  })

  it('never counts an opted-out receipt or its person', async () => {
    for (let i = 1; i <= 4; i++) receipt(SHARED, ATLANTA, person(i))
    receipt(SHARED, ATLANTA, person(5), 1000, true)
    const rows = await spend()
    expect(rows).toHaveLength(4)
    expect(communityTotals(rows)).toBeNull()
    expect(publishableIds(rows).businesses.size).toBe(0)
  })
})

describe('businesses, cities and connections', () => {
  it('publishes only the business with enough people, however much the other took in', async () => {
    for (let i = 0; i < 9; i++) receipt(SOLO, MACON, person(1), 99_900)
    for (let i = 1; i <= 5; i++) receipt(SHARED, ATLANTA, person(i))
    const ids = publishableIds(await spend())
    const businesses = await readTopNodes(service(), 'business', ids, 10)
    const cities = await readTopNodes(service(), 'city', ids, 10)
    const edges = await readTopEdges(service(), ids, 50)
    expect(businesses.data.map((n) => n.entity_id)).toEqual([SHARED])
    expect(cities.data.map((n) => n.entity_id)).toEqual([ATLANTA])
    expect(edges.data.map((e) => e.id)).toEqual([`e-${SHARED}-${ATLANTA}`])
  })

  it('holds a connection its own people do not clear, even between two that do', async () => {
    // Shared Books clears in Atlanta. Macon clears through Solo Diner. The five
    // receipts Shared Books has in Macon are all from one person.
    for (let i = 1; i <= 5; i++) receipt(SHARED, ATLANTA, person(i))
    for (let i = 1; i <= 5; i++) receipt(SOLO, MACON, person(i))
    for (let i = 0; i < 5; i++) receipt(SHARED, MACON, person(1), 50_000)
    const ids = publishableIds(await spend())
    expect(ids.businesses.size).toBe(2)
    expect(ids.cities.size).toBe(2)
    const edges = await readTopEdges(service(), ids, 50)
    expect(edges.error).toBeNull()
    expect(edges.data.map((e) => e.id).sort()).toEqual(
      [`e-${SHARED}-${ATLANTA}`, `e-${SOLO}-${MACON}`].sort()
    )
  })

  it('takes a total away when deleted accounts leave too few people', async () => {
    for (let i = 1; i <= 5; i++) receipt(SHARED, ATLANTA, person(i))
    expect(publishableIds(await spend()).businesses.has(SHARED)).toBe(true)
    db.spend_events![0]!.receipt_uploads = null
    expect(publishableIds(await spend()).businesses.has(SHARED)).toBe(true)
    db.spend_events![1]!.receipt_uploads = null
    expect(publishableIds(await spend()).businesses.has(SHARED)).toBe(false)
  })
})

describe('the Latest list', () => {
  it('names only a business that clears both bars, newest first', async () => {
    for (let i = 1; i <= 5; i++) receipt(SHARED, ATLANTA, person(i))
    for (let i = 0; i < 9; i++) receipt(SOLO, MACON, person(1))
    db.spend_events!.forEach((r, i) => {
      r.created_at = `2026-12-${String(i + 10).padStart(2, '0')}T00:00:00Z`
    })
    const rows = await spend()
    expect(communityTotals(rows)).not.toBeNull()
    const latest = latestPublishable(rows, publishableIds(rows).businesses)
    // Solo Diner has the newest nine receipts, all from one person.
    expect(latest.map((r) => r.listing_id)).toEqual(Array(5).fill(SHARED))
    expect(latest.map((r) => r.created_at.slice(8, 10))).toEqual(['14', '13', '12', '11', '10'])
  })

  it('is what the map page lists from', async () => {
    const { readFileSync } = await import('node:fs')
    expect(readFileSync('app/(public)/flow-map/page.tsx', 'utf8')).toContain(
      'latestPublishable(totals ? spendData : [], publishable.businesses)'
    )
  })
})

describe('the data export', () => {
  it('lists only what clears both bars', async () => {
    for (let i = 0; i < 9; i++) receipt(SOLO, MACON, person(1), 99_900)
    for (let i = 1; i <= 5; i++) receipt(SHARED, ATLANTA, person(i))
    const businesses = await csv('businesses')
    expect(businesses.status).toBe(200)
    expect(businesses.body).toContain('Shared Books')
    expect(businesses.body).not.toContain('Solo Diner')
    const cities = await csv('cities')
    expect(cities.body).toContain('Atlanta')
    expect(cities.body).not.toContain('Macon')
  })

  it.each(['spend_events', 'flow_nodes'])(
    'answers with an error, never a shorter report, when %s fails',
    async (table) => {
      for (let i = 1; i <= 5; i++) receipt(SHARED, ATLANTA, person(i))
      fail.add(table)
      expect((await csv('businesses')).status).toBe(500)
    }
  )
})

describe('/account/community-spend', () => {
  const page = async () =>
    renderToStaticMarkup(
      createElement('div', null, (await CommunitySpendPage()) as ReactElement)
    )

  it('holds a category whose receipts are one person, even while the totals show', async () => {
    receipt(SOLO, MACON, person(1), 98_765)
    for (let i = 1; i <= 5; i++) receipt(SHARED, ATLANTA, person(i))
    const html = await page()
    expect(html).toContain('Books Category')
    expect(html).not.toContain('Food Category')
    expect(html).not.toContain('Solo Diner')
  })

  it('shows no figure at all when one person sent every receipt', async () => {
    for (let i = 0; i < 12; i++) receipt(SHARED, ATLANTA, person(1))
    const html = await page()
    expect(html).toContain(`Totals Show at ${AGGREGATE_MIN_CONTRIBUTORS} Shoppers`)
    expect(html).not.toContain('$')
    expect(html).not.toContain('Shared Books')
  })
})
