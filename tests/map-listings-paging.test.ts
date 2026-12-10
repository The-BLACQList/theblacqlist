// Ticket 344: runs the real /api/map/listings route against a stand-in API that
// returns at most 1,000 rows, so the map can't quietly lose pins past the cap.
// Jobs stay off the map while the jobsOpen flag is off, as on Discover.

import { describe, it, expect, vi, beforeEach } from 'vitest'

const CAP = 1000
const uuid = (n: number) => `a0000000-0000-4000-8000-${String(n).padStart(12, '0')}`

const state = {
  rows: 0,
  jobs: 0,
  noCoords: 0,
  jobsOpen: false,
  failLaterPage: false,
}

function allRows() {
  const out: Record<string, unknown>[] = []
  const total = state.rows + state.jobs + state.noCoords
  for (let i = 0; i < total; i++) {
    const isJob = i >= state.rows && i < state.rows + state.jobs
    const hasCoords = i < state.rows + state.jobs
    out.push({
      id: uuid(i + 1),
      name: `Sample ${i + 1}`,
      slug: `sample-${i + 1}`,
      entity_type: isJob ? 'job' : 'business',
      trust_tier: 'unclaimed',
      tier: null,
      logo_path: null,
      ownership_label: 'black_owned',
      avg_rating: null,
      review_count: 0,
      is_featured: false,
      is_sponsored: false,
      cover_image_path: null,
      categories: null,
      cities: { slug: 'sample-city', name: 'Sample', states: { code: 'GA' } },
      listing_details_business: hasCoords
        ? {
            lat: 33.7,
            lng: -84.4,
            hours: null,
            price_range: null,
            address_line_1: null,
            city_text: null,
            state: null,
            zip: null,
          }
        : {
            lat: null,
            lng: null,
            hours: null,
            price_range: null,
            address_line_1: null,
            city_text: null,
            state: null,
            zip: null,
          },
    })
  }
  return out as { id: string; entity_type: string }[]
}

function query() {
  let rows = allRows()
  let after = ''
  let limit = CAP
  const chain: Record<string, unknown> = {}
  for (const m of ['select', 'eq', 'is', 'order']) chain[m] = () => chain
  chain.neq = (col: string, v: string) => {
    rows = rows.filter((r) => (r as Record<string, unknown>)[col] !== v)
    return chain
  }
  chain.gt = (_c: string, v: string) => {
    after = v
    rows = rows.filter((r) => r.id > v)
    return chain
  }
  chain.limit = (n: number) => {
    limit = n
    return chain
  }
  chain.then = (resolve: (v: unknown) => unknown) => {
    const laterPage = after !== '' && !after.startsWith('00000000')
    if (laterPage && state.failLaterPage) {
      return resolve({ data: null, error: { message: 'boom' }, count: null })
    }
    return resolve({ data: rows.slice(0, Math.min(CAP, limit)), error: null, count: rows.length })
  }
  return chain
}

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ from: query }),
}))
vi.mock('@/lib/env', async (orig) => ({
  ...(await orig<typeof import('@/lib/env')>()),
  isFeatureEnabled: (flag: string) => (flag === 'jobsOpen' ? state.jobsOpen : false),
}))

import { GET } from '@/app/api/map/listings/route'

async function features() {
  const res = await GET()
  return { status: res.status, body: await res.json() }
}

beforeEach(() => {
  state.rows = 0
  state.jobs = 0
  state.noCoords = 0
  state.jobsOpen = false
  state.failLaterPage = false
})

describe('/api/map/listings past the row cap (ticket 344)', () => {
  it.each([669, 1000, 1001, 2345])('returns all %i geocoded pins', async (n) => {
    state.rows = n
    const { status, body } = await features()
    expect(status).toBe(200)
    const ids = new Set(body.features.map((f: { properties: { id: string } }) => f.properties.id))
    expect(ids.size).toBe(n)
  })

  it('still drops rows with no coordinates, on any page', async () => {
    state.rows = 1200
    state.noCoords = 300
    const { body } = await features()
    expect(body.features).toHaveLength(1200)
  })

  it('fails the whole read, never part of the map, when a later page fails', async () => {
    state.rows = 1500
    state.failLaterPage = true
    const { status } = await features()
    expect(status).toBe(500)
  })

  it('leaves jobs off while jobs are off, and shows them when they open', async () => {
    state.rows = 10
    state.jobs = 3
    expect((await features()).body.features).toHaveLength(10)
    state.jobsOpen = true
    expect((await features()).body.features).toHaveLength(13)
  })
})
