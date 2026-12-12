// Ticket 216: department pages. The URL holds every filter (a reload or a
// shared link shows the same page; an unknown value is dropped), the counts
// match the grid on fixture data, a directory range counts in each price band
// it overlaps, Near You and In Your Stores, the sort, Suggest a Brand, the
// route's gating, the server/client split and the copy rules.

import fs from 'node:fs'
import path from 'node:path'

import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  state: {
    user: null as { id: string; email?: string } | null,
    turnstileOk: true,
    rateAllowed: true,
    insertError: null as { message: string } | null,
    inserted: [] as Array<{ table: string; row: Record<string, unknown> }>,
    rateCalls: [] as Array<{ bucket: string; identifier: string; limit: number; windowSeconds?: number }>,
    emails: [] as Array<{ to: string; subject: string; replyTo?: string; react: unknown }>,
  },
}))

vi.mock('next/headers', () => ({
  headers: async () => new Headers({ 'x-forwarded-for': '203.0.113.9', 'user-agent': 'TestAgent/1.0' }),
}))
vi.mock('next/server', () => ({ after: (fn: () => unknown) => void fn() }))
vi.mock('@/lib/security/turnstile', () => ({
  TURNSTILE_ERROR: 'Verification failed. Please try again.',
  verifyTurnstileFormData: async () => h.state.turnstileOk,
}))
vi.mock('@/lib/security/rate-limit', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/security/rate-limit')>()
  return {
    getClientIp: real.getClientIp,
    checkRateLimit: async (opts: (typeof h.state.rateCalls)[number]) => {
      h.state.rateCalls.push(opts)
      return h.state.rateAllowed
    },
  }
})
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: h.state.user } }) } }),
  createServiceClient: () => ({
    from: (table: string) => ({
      insert: async (row: Record<string, unknown>) => {
        h.state.inserted.push({ table, row })
        return { error: h.state.insertError }
      },
    }),
  }),
}))
vi.mock('@/lib/email/resend', () => ({
  sendEmail: async (msg: (typeof h.state.emails)[number]) => {
    h.state.emails.push(msg)
    return { ok: true }
  },
}))

import {
  EMPTY_DEPARTMENT,
  FILTER_COPY,
  NEAR_COPY,
  NO_RESULTS,
  NO_STORES,
  SUGGEST_COPY,
} from '@/components/marketplace/department/copy'
import { filtersButtonLabel, showResultsLabel } from '@/components/marketplace/department/FilterSheet'
import { HONEYPOT_FIELD } from '@/lib/security/honeypot'
import { brandSuggestionBody, BRAND_SUGGESTION_PREFIX } from '@/lib/marketplace/brandSuggestion'
import {
  activeCount,
  applyFilters,
  clearFilters,
  countLine,
  departmentTypes,
  deptQuery,
  EMPTY_FILTERS,
  filterChips,
  GET_OPTIONS,
  optionCounts,
  parseDeptFilters,
  PRICE_BANDS,
  resultsLine,
  sortItems,
  toggleFilter,
  typeSlug,
  type DeptFilters,
  type DeptItem,
  type FilterContext,
  type FilterGroup,
} from '@/lib/marketplace/departmentFilters'
import { DEPARTMENT_TYPES, PRODUCT_DEPARTMENTS } from '@/lib/marketplace/departments'

const { suggestBrandAction } = await import('@/lib/actions/marketplace/suggestBrand')

const root = path.resolve(__dirname, '..')
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8')
/** Source with comments removed, so the checks look at code and copy. */
const code = (p: string) =>
  read(p)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1')

const ROUTE = 'app/(public)/marketplace/d/[department]'
const FILES = [
  `${ROUTE}/page.tsx`,
  `${ROUTE}/error.tsx`,
  'components/marketplace/department/copy.ts',
  'components/marketplace/department/DepartmentBrowser.tsx',
  'components/marketplace/department/FilterGroups.tsx',
  'components/marketplace/department/FilterSheet.tsx',
  'components/marketplace/department/GridSkeleton.tsx',
  'components/marketplace/department/SuggestBrandForm.tsx',
  'lib/marketplace/departmentFilters.ts',
  'lib/marketplace/departmentPage.ts',
  'lib/marketplace/brandSuggestion.ts',
  'lib/actions/marketplace/suggestBrand.ts',
]

// ─── Fixtures ────────────────────────────────────────────────────────────────

const ATL = { lat: 33.749, lng: -84.388 }
/** About 21 miles north of ATL. */
const NEAR_ATL = { lat: 34.05, lng: -84.388 }
/** About 35 miles north of ATL. */
const FAR_ATL = { lat: 34.25, lng: -84.388 }

let seq = 0
function item(p: Partial<DeptItem> & { kind?: 'seller' | 'directory' } = {}): DeptItem {
  seq++
  const kind = p.kind ?? 'seller'
  const low = p.lowCents ?? 1000
  const high = p.highCents ?? low
  return {
    item: {
      kind,
      id: `id-${String(seq).padStart(3, '0')}`,
      slug: `item-${seq}`,
      name: `Item ${seq}`,
      department: 'beauty_hair',
      imageUrl: null,
      brand: `Brand ${seq}`,
      city: 'Atlanta',
      how: kind === 'directory' ? { kind: 'stores', lowCents: low, highCents: high } : { kind: 'ships', cents: low },
    },
    type: p.type === undefined ? 'Hair Care' : p.type,
    createdAt: p.createdAt ?? `2026-12-${String((seq % 28) + 1).padStart(2, '0')}T12:00:00Z`,
    lowCents: low,
    highCents: high,
    brandKey: p.brandKey ?? `${kind}:brand-${seq}`,
    ships: p.ships ?? false,
    digital: p.digital ?? false,
    storeIds: p.storeIds ?? [],
    places: p.places ?? [],
  }
}

const FIXTURES: DeptItem[] = [
  item({ ships: true, lowCents: 900, type: 'Hair Care', brandKey: 'seller:a' }),
  item({ ships: true, lowCents: 2500, type: 'Skin & Body', brandKey: 'seller:a' }),
  item({ digital: true, lowCents: 1500, type: 'Makeup', brandKey: 'seller:b' }),
  item({ ships: true, lowCents: 4000, type: 'Fragrance', places: [NEAR_ATL], brandKey: 'seller:c' }),
  item({ kind: 'directory', lowCents: 1000, highCents: 2000, type: 'Hair Care', storeIds: ['s1'], places: [ATL] }),
  item({ kind: 'directory', lowCents: 3000, highCents: 5000, type: 'Skin & Body', storeIds: ['s2'], places: [FAR_ATL] }),
  item({ kind: 'directory', lowCents: 500, highCents: 800, type: null, storeIds: ['s1', 's3'], places: [ATL] }),
  item({ ships: true, lowCents: 3500, type: 'Nails' }),
  item({ kind: 'directory', lowCents: 3501, highCents: 3501, type: 'Tools & Accessories' }),
]
const CTX: FilterContext = { myStoreIds: new Set(['s1']) }
const NO_STORES_CTX: FilterContext = { myStoreIds: new Set() }

const withNear = (f: Partial<DeptFilters> = {}): DeptFilters => ({ ...EMPTY_FILTERS, ...f, near: ATL })

// ─── The URL ─────────────────────────────────────────────────────────────────

describe('filters in the URL', () => {
  it('reads every group, from a query string or from Next searchParams', () => {
    const qs = new URLSearchParams('get=ships,stores&type=hair-care,skin-body&price=15-35&sort=price')
    const f = parseDeptFilters(qs, 'beauty_hair')
    expect(f).toEqual({ get: ['ships', 'stores'], types: ['hair-care', 'skin-body'], price: ['15-35'], sort: 'price', near: null })
    expect(
      parseDeptFilters({ get: 'ships,stores', type: ['hair-care', 'skin-body'], price: '15-35', sort: 'price' }, 'beauty_hair')
    ).toEqual(f)
  })

  it('drops a value it does not know and shows the unfiltered page', () => {
    const f = parseDeptFilters(
      { get: 'teleport', type: 'produce', price: '0-1', sort: 'saved', lat: 'x', lng: '999' },
      'beauty_hair'
    )
    expect(f).toEqual(EMPTY_FILTERS)
    expect(deptQuery(f)).toBe('')
    // A type from another department is unknown here.
    expect(parseDeptFilters({ type: 'hair-care' }, 'grocery_pantry').types).toEqual([])
    // Partly known: the known half stays.
    expect(parseDeptFilters({ get: 'ships,nope', price: 'under-15,lots' }, 'beauty_hair')).toMatchObject({
      get: ['ships'],
      price: ['under-15'],
    })
  })

  it('ignores case, spaces and repeats, and keeps the option order', () => {
    const f = parseDeptFilters({ get: ' Digital , SHIPS,ships', price: 'over-35,under-15' }, 'beauty_hair')
    expect(f.get).toEqual(['ships', 'digital'])
    expect(f.price).toEqual(['under-15', 'over-35'])
  })

  it('keeps Near You only with a valid point', () => {
    expect(parseDeptFilters({ get: 'near' }, 'beauty_hair').get).toEqual([])
    expect(parseDeptFilters({ get: 'near', lat: '91', lng: '0' }, 'beauty_hair').get).toEqual([])
    const f = parseDeptFilters({ get: 'near', lat: '33.749', lng: '-84.388' }, 'beauty_hair')
    expect(f.get).toEqual(['near'])
    expect(f.near).toEqual(ATL)
    // A point with no Near You is not kept.
    expect(parseDeptFilters({ lat: '33.749', lng: '-84.388' }, 'beauty_hair').near).toBeNull()
  })

  it('survives a reload and a shared link for every combination', () => {
    const getSets = [[], ['ships'], ['stores', 'digital'], ['ships', 'stores', 'near', 'digital']] as const
    const typeSets = [[], ['hair-care'], ['makeup', 'nails']]
    const priceSets = [[], ['15-35'], ['under-15', 'over-35']] as const
    for (const get of getSets)
      for (const types of typeSets)
        for (const price of priceSets)
          for (const sort of ['newest', 'price'] as const) {
            const f: DeptFilters = {
              get: [...get],
              types,
              price: [...price],
              sort,
              near: get.includes('near' as never) ? ATL : null,
            }
            const link = `https://theblacqlist.com/marketplace/d/beauty_hair?${deptQuery(f)}`
            const back = parseDeptFilters(new URL(link).searchParams, 'beauty_hair')
            expect(back, link).toEqual(f)
          }
  })

  it('writes groups in a fixed order, leaves the default sort out and rounds the point', () => {
    const f: DeptFilters = { get: ['near'], types: ['hair-care'], price: ['over-35'], sort: 'newest', near: { lat: 33.74912, lng: -84.38799 } }
    expect(deptQuery(f)).toBe('get=near&type=hair-care&price=over-35&lat=33.749&lng=-84.388')
    expect(deptQuery({ ...EMPTY_FILTERS, sort: 'price' })).toBe('sort=price')
  })

  it('slugs each type once, with no two alike in a department', () => {
    expect(typeSlug('Skin & Body')).toBe('skin-body')
    expect(typeSlug('Produce, Meat & Seafood')).toBe('produce-meat-seafood')
    for (const d of PRODUCT_DEPARTMENTS) {
      const slugs = departmentTypes(d).map((t) => t.value)
      expect(new Set(slugs).size, d).toBe(DEPARTMENT_TYPES[d].length)
      for (const s of slugs) expect(s).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
    }
  })
})

describe('changing filters', () => {
  it('adds and removes an option, keeping the option order', () => {
    let f = toggleFilter(EMPTY_FILTERS, 'get', 'digital')
    f = toggleFilter(f, 'get', 'ships')
    expect(f.get).toEqual(['ships', 'digital'])
    f = toggleFilter(f, 'get', 'ships')
    expect(f.get).toEqual(['digital'])
    f = toggleFilter(f, 'type', 'makeup')
    f = toggleFilter(f, 'price', '15-35')
    expect(activeCount(f)).toBe(3)
  })

  it('needs a point to add Near You, and forgets it when Near You comes off', () => {
    expect(toggleFilter(EMPTY_FILTERS, 'get', 'near')).toBe(EMPTY_FILTERS)
    const on = toggleFilter(EMPTY_FILTERS, 'get', 'near', ATL)
    expect(on).toMatchObject({ get: ['near'], near: ATL })
    expect(toggleFilter(on, 'get', 'near')).toMatchObject({ get: [], near: null })
  })

  it('Clear Filters takes off every filter but keeps the sort', () => {
    const f: DeptFilters = { get: ['near', 'ships'], types: ['makeup'], price: ['under-15'], sort: 'price', near: ATL }
    expect(clearFilters(f)).toEqual({ ...EMPTY_FILTERS, sort: 'price' })
  })

  it('shows each active filter as a chip with its label', () => {
    const f: DeptFilters = { get: ['ships', 'stores'], types: ['skin-body'], price: ['15-35'], sort: 'newest', near: null }
    expect(filterChips(f, 'beauty_hair').map((c) => c.label)).toEqual([
      'Ships to You',
      'In Your Stores',
      'Skin & Body',
      '$15 to $35',
    ])
  })
})

// ─── Matching and counts ─────────────────────────────────────────────────────

describe('what each filter matches', () => {
  const ids = (list: DeptItem[]) => list.map((d) => d.item.id)
  const only = (f: Partial<DeptFilters>, ctx = CTX) => applyFilters(FIXTURES, { ...EMPTY_FILTERS, ...f }, ctx)

  it('counts a directory range in each band it overlaps, with both ends inclusive', () => {
    // $10 to $20 overlaps Under $15 and $15 to $35.
    const range = FIXTURES[4]!
    expect(ids(only({ price: ['under-15'] }))).toContain(range.item.id)
    expect(ids(only({ price: ['15-35'] }))).toContain(range.item.id)
    expect(ids(only({ price: ['over-35'] }))).not.toContain(range.item.id)
    // $35.00 is in $15 to $35; $35.01 is over.
    expect(ids(only({ price: ['15-35'] }))).toContain(FIXTURES[7]!.item.id)
    expect(ids(only({ price: ['over-35'] }))).not.toContain(FIXTURES[7]!.item.id)
    expect(ids(only({ price: ['over-35'] }))).toContain(FIXTURES[8]!.item.id)
    expect(PRICE_BANDS.map((b) => b.label)).toEqual(['Under $15', '$15 to $35', 'Over $35'])
  })

  it('Ships to You and Digital read the item; In Your Stores reads the picks', () => {
    expect(only({ get: ['ships'] })).toHaveLength(4)
    expect(only({ get: ['digital'] })).toHaveLength(1)
    expect(ids(only({ get: ['stores'] }))).toEqual([FIXTURES[4]!.item.id, FIXTURES[6]!.item.id])
    expect(only({ get: ['stores'] }, NO_STORES_CTX)).toHaveLength(0)
  })

  it('Near You is 25 miles from the point, at a stockist or a pickup shop', () => {
    const near = applyFilters(FIXTURES, withNear({ get: ['near'] }), CTX)
    expect(ids(near)).toEqual([FIXTURES[3]!.item.id, FIXTURES[4]!.item.id, FIXTURES[6]!.item.id])
    expect(ids(near)).not.toContain(FIXTURES[5]!.item.id)
  })

  it('widens inside a group and narrows across groups', () => {
    expect(only({ get: ['ships', 'digital'] })).toHaveLength(5)
    expect(only({ get: ['ships'], price: ['under-15'] })).toHaveLength(1)
    expect(only({ types: ['hair-care', 'makeup'] })).toHaveLength(3)
    // An item with no type never matches a type filter.
    expect(ids(only({ types: departmentTypes('beauty_hair').map((t) => t.value) }))).not.toContain(FIXTURES[6]!.item.id)
  })
})

describe('counts match the grid', () => {
  const OPTIONS: Array<[FilterGroup, string]> = [
    ...GET_OPTIONS.map((o) => ['get', o.value] as [FilterGroup, string]),
    ...departmentTypes('beauty_hair').map((t) => ['type', t.value] as [FilterGroup, string]),
    ...PRICE_BANDS.map((p) => ['price', p.value] as [FilterGroup, string]),
  ]
  const BASES: DeptFilters[] = [
    withNear(),
    withNear({ get: ['ships'] }),
    withNear({ types: ['hair-care'] }),
    withNear({ price: ['15-35'] }),
    withNear({ get: ['stores'], price: ['under-15', 'over-35'] }),
    withNear({ types: ['skin-body', 'makeup'], price: ['over-35'] }),
  ]

  it('for each option, with the other groups set, the count is what the grid then shows', () => {
    for (const base of BASES) {
      for (const [group, value] of OPTIONS) {
        // Clear the option's own group, then pick just this option in it.
        const cleared: DeptFilters = {
          ...base,
          get: group === 'get' ? [] : base.get,
          types: group === 'type' ? [] : base.types,
          price: group === 'price' ? [] : base.price,
        }
        const counts = optionCounts(FIXTURES, cleared, CTX)
        const picked = toggleFilter(cleared, group, value, ATL)
        const grid = applyFilters(FIXTURES, picked, CTX)
        expect(counts[group][value] ?? 0, `${JSON.stringify(cleared)} + ${group}=${value}`).toBe(grid.length)
      }
    }
  })

  it('counts a type nobody stocks as zero and leaves untyped items out of Type', () => {
    const counts = optionCounts(FIXTURES, EMPTY_FILTERS, CTX)
    expect(counts.type['hair-care']).toBe(2)
    expect(counts.type['fragrance']).toBe(1)
    expect(Object.values(counts.type).reduce((a, b) => a + b, 0)).toBe(FIXTURES.length - 1)
  })

  it('says how many products and brands, with brands counted once', () => {
    expect(countLine(FIXTURES)).toBe('9 products from 8 Black-owned brands')
    expect(countLine(FIXTURES.slice(0, 1))).toBe('1 product from 1 Black-owned brand')
    expect(resultsLine(1)).toBe('1 result')
    expect(resultsLine(0)).toBe('0 results')
  })
})

describe('sort', () => {
  it('Newest is newest first, ties by id', () => {
    const a = item({ createdAt: '2026-12-01T00:00:00Z' })
    const b = item({ createdAt: '2026-12-03T00:00:00Z' })
    const c = item({ createdAt: '2026-12-03T00:00:00Z' })
    expect(sortItems([a, b, c], 'newest').map((d) => d.item.id)).toEqual([b.item.id, c.item.id, a.item.id])
  })

  it('Price Low to High goes by the low end, then newest', () => {
    const a = item({ lowCents: 2000, createdAt: '2026-12-01T00:00:00Z' })
    const b = item({ lowCents: 500, highCents: 9000, kind: 'directory' })
    const c = item({ lowCents: 2000, createdAt: '2026-12-05T00:00:00Z' })
    expect(sortItems([a, b, c], 'price').map((d) => d.item.id)).toEqual([b.item.id, c.item.id, a.item.id])
  })

  it('leaves the list it was given alone', () => {
    const list = [item({ lowCents: 9 }), item({ lowCents: 1 })]
    const before = list.map((d) => d.item.id)
    sortItems(list, 'price')
    expect(list.map((d) => d.item.id)).toEqual(before)
  })
})

// ─── Suggest a Brand ─────────────────────────────────────────────────────────

describe('Suggest a Brand', () => {
  beforeEach(() => {
    h.state.user = null
    h.state.turnstileOk = true
    h.state.rateAllowed = true
    h.state.insertError = null
    h.state.inserted = []
    h.state.rateCalls = []
    h.state.emails = []
  })

  const form = (extra: Record<string, string> = {}) => {
    const fd = new FormData()
    fd.set('department', 'beauty_hair')
    fd.set('brand_name', 'Curl Theory')
    fd.set('link', 'curltheory.com')
    for (const [k, v] of Object.entries(extra)) fd.set(k, v)
    return fd
  }

  it('writes one row to the problem_reports inbox and emails support', async () => {
    const res = await suggestBrandAction(null, form({ note: 'At the Edgewood shop.' }))
    expect(res).toEqual({ ok: true })
    expect(h.state.inserted).toEqual([
      {
        table: 'problem_reports',
        row: {
          user_id: null,
          role: null,
          page_path: '/marketplace/d/beauty_hair',
          user_agent: 'TestAgent/1.0',
          body: 'Brand suggestion\nBrand: Curl Theory\nLink: https://curltheory.com/\nNote: At the Edgewood shop.',
        },
      },
    ])
    expect(h.state.emails).toHaveLength(1)
    expect(h.state.emails[0]!.subject).toBe('New Brand Suggestion: Beauty & Hair')
    expect(h.state.emails[0]!.replyTo).toBeUndefined()
    expect(h.state.rateCalls[0]).toMatchObject({ bucket: 'brand_suggestion', identifier: 'ip:203.0.113.9', limit: 5, windowSeconds: 600 })
  })

  it('ties a signed-in suggestion to the account and replies to them', async () => {
    h.state.user = { id: 'u1', email: 'shopper@example.com' }
    await suggestBrandAction(null, form())
    expect(h.state.inserted[0]!.row.user_id).toBe('u1')
    expect(h.state.rateCalls[0]!.identifier).toBe('user:u1')
    expect(h.state.emails[0]!.replyTo).toBe('shopper@example.com')
  })

  it('saves nothing for a filled honeypot, a failed check or the limit', async () => {
    expect(await suggestBrandAction(null, form({ [HONEYPOT_FIELD]: 'spam' }))).toEqual({ ok: true })
    h.state.turnstileOk = false
    expect(await suggestBrandAction(null, form())).toMatchObject({ ok: false, error: expect.any(String) })
    h.state.turnstileOk = true
    h.state.rateAllowed = false
    expect(await suggestBrandAction(null, form())).toMatchObject({ ok: false, error: expect.any(String) })
    expect(h.state.inserted).toEqual([])
    expect(h.state.emails).toEqual([])
  })

  it('asks for a name and a real link, and never takes another department', async () => {
    const res = await suggestBrandAction(null, form({ brand_name: ' ', link: 'javascript:alert(1)' }))
    expect(res).toMatchObject({ ok: false, fieldErrors: { brand_name: expect.any(String), link: expect.any(String) } })
    expect(await suggestBrandAction(null, form({ link: 'not a link' }))).toMatchObject({ fieldErrors: { link: expect.any(String) } })
    expect(await suggestBrandAction(null, form({ department: 'services' }))).toMatchObject({ ok: false })
    expect(h.state.inserted).toEqual([])
  })

  it('says so when the row cannot be saved, and sends no email', async () => {
    h.state.insertError = { message: 'boom' }
    expect(await suggestBrandAction(null, form())).toMatchObject({ ok: false, error: expect.any(String) })
    expect(h.state.emails).toEqual([])
  })

  it('keeps the body inside the table limits', () => {
    const body = brandSuggestionBody({ brand_name: 'A'.repeat(120), link: `https://a.co/${'b'.repeat(290)}`, note: 'c'.repeat(500) })
    expect(body.startsWith(BRAND_SUGGESTION_PREFIX)).toBe(true)
    expect(body.length).toBeGreaterThanOrEqual(10)
    expect(body.length).toBeLessThanOrEqual(1000)
    expect(brandSuggestionBody({ brand_name: 'Ok', link: 'https://a.co/', note: null })).not.toContain('Note:')
  })

  it('labels the email as a suggestion, not a problem', () => {
    const src = code('lib/email/templates/problem-report-notification.tsx')
    expect(src).toContain("kind = 'problem'")
    expect(src).toContain('New Brand Suggestion')
  })
})

// ─── The route and the code split ───────────────────────────────────────────

describe('the route', () => {
  const page = code(`${ROUTE}/page.tsx`)

  it('is a real 404 for an unknown department or with the flag off, and sends Services on', () => {
    expect(page).toMatch(/isFeatureEnabled\('marketplaceOpen'\)\) notFound\(\)/)
    expect(page).toMatch(/slug === 'services'\) redirect\('\/marketplace\/services'\)/)
    expect(page).toMatch(/!isProductDepartment\(slug\)\) notFound\(\)/)
    // Checked before the Suspense boundary streams anything.
    expect(page.indexOf('resolveDepartment((await params)')).toBeLessThan(page.indexOf('<Suspense'))
    // No loading.tsx above the route, so a 404 is never a soft one.
    expect(fs.existsSync(path.join(root, ROUTE, 'loading.tsx'))).toBe(false)
    expect(fs.existsSync(path.join(root, 'app/(public)/marketplace/d/loading.tsx'))).toBe(false)
    expect(fs.existsSync(path.join(root, 'app/(public)/marketplace/loading.tsx'))).toBe(false)
  })

  it('shows the breadcrumb and h1, then the products under a skeleton, with Try Again on a failed read', () => {
    expect(page).toContain('aria-label="Breadcrumb"')
    expect(page).toContain('<Suspense fallback={<GridSkeleton />}>')
    expect(code(`${ROUTE}/error.tsx`)).toContain('retry')
    expect(page).toContain("canonical: `/marketplace/d/${department}`")
  })

  it('reads seller items from the purchasable view and listed directory items', () => {
    const loader = code('lib/marketplace/departmentPage.ts')
    expect(loader).toContain("import 'server-only'")
    expect(loader).toContain('.from(PURCHASABLE_PRODUCTS_VIEW)')
    expect(loader).not.toMatch(/from\('marketplace_products'\)/)
    expect(loader).toContain("if (!isShopSelling()) return []")
    expect(loader).toContain(".eq('status', 'listed')")
    expect(loader).toContain(".eq('directory_brands.status', 'listed')")
    expect(loader).toContain(".eq('status', 'approved')")
    expect(loader).toContain(".eq('stores.kind', 'physical')")
    expect(loader).toContain(".eq('stores.status', 'active')")
  })

  it('keeps server code out of the browser files', () => {
    for (const f of FILES.filter((f) => code(f).trimStart().startsWith("'use client'"))) {
      expect(code(f), f).not.toMatch(/departmentPage|shopHome|supabase\/server|server-only|next\/headers/)
    }
    // The filter module runs on both sides: no React, no server imports.
    const filters = code('lib/marketplace/departmentFilters.ts')
    expect(filters).not.toMatch(/from 'react'|server-only|supabase/)
    expect(code('lib/marketplace/brandSuggestion.ts')).not.toMatch(/from 'react'|server-only|supabase/)
    // The page is a server component and imports no hook module directly.
    expect(page).not.toMatch(/'use client'|useMyStores|useState/)
  })

  it('writes filter changes to the URL without a server trip', () => {
    const browser = code('components/marketplace/department/DepartmentBrowser.tsx')
    expect(browser).toContain('window.history.replaceState')
    expect(browser).toContain('deptQuery(f)')
  })

  it('hides the department chip on its own page', () => {
    expect(code('components/marketplace/home/ShopItemCard.tsx')).toContain('showDepartment ? departmentLabel(item.department) : null')
    expect(code('components/marketplace/department/DepartmentBrowser.tsx')).toContain('showDepartment={false}')
  })

  it('lets the phone chip row scroll on its own, with no scrollbar', () => {
    const browser = code('components/marketplace/department/DepartmentBrowser.tsx')
    const chips = browser.slice(browser.indexOf('data-testid="department-chips"'))
    expect(chips).toMatch(/overflow-x-auto/)
    expect(chips).toMatch(/\[scrollbar-width:none\]/)
    expect(chips).toMatch(/lg:flex-wrap/)
    expect(browser).toContain('shrink-0')
  })

  it('puts an amber focus ring on every control', () => {
    for (const f of FILES.filter((f) => f.endsWith('.tsx'))) {
      const tags = code(f).match(/<(Link|button|select|input|textarea|Dialog\.Trigger|Dialog\.Close|DialogTrigger|DialogClose)\b(?:=>|[^>])*>/g) ?? []
      for (const tag of tags) {
        if (/type="hidden"/.test(tag)) continue
        expect(/outline-amber|focusRing|inputCls|ring-amber-gold/.test(tag), `${f}: ${tag.slice(0, 90)}`).toBe(true)
      }
    }
  })
})

// ─── Copy ────────────────────────────────────────────────────────────────────

describe('copy rules', () => {
  const titles = [
    ...Object.values(FILTER_COPY),
    ...GET_OPTIONS.map((o) => o.label),
    ...PRICE_BANDS.map((p) => p.label),
    EMPTY_DEPARTMENT.title('Beauty & Hair'),
    EMPTY_DEPARTMENT.suggest,
    EMPTY_DEPARTMENT.browse,
    NO_RESULTS.title,
    NO_STORES.title,
    NO_STORES.action,
    SUGGEST_COPY.title,
    SUGGEST_COPY.name,
    SUGGEST_COPY.link,
    SUGGEST_COPY.note,
    SUGGEST_COPY.submit,
    SUGGEST_COPY.thanksTitle,
    SUGGEST_COPY.close,
    filtersButtonLabel(0),
    filtersButtonLabel(2),
    showResultsLabel(1),
    showResultsLabel(12),
  ]
  const SMALL = new Set(['a', 'an', 'and', 'at', 'in', 'of', 'on', 'or', 'the', 'to', 'with', 'for', '&'])

  it('puts headings, buttons and labels in Title Case', () => {
    for (const t of titles) {
      for (const [i, word] of t.split(' ').entries()) {
        if (i > 0 && SMALL.has(word)) continue
        expect(word.charAt(0), `${t}: ${word}`).toBe(word.charAt(0).toUpperCase())
      }
    }
    expect(FILTER_COPY.clear).toBe('Clear Filters')
    expect(EMPTY_DEPARTMENT.title('Beauty & Hair')).toBe('Nothing in Beauty & Hair Yet')
    expect(GET_OPTIONS.map((o) => o.label)).toEqual(['Ships to You', 'In Your Stores', 'Near You', 'Digital'])
  })

  it('uses none of the banned words or em dashes', () => {
    const copy = [
      ...titles,
      ...Object.values(NEAR_COPY),
      EMPTY_DEPARTMENT.body,
      NO_RESULTS.body,
      NO_STORES.body,
      SUGGEST_COPY.intro('Beauty & Hair'),
      SUGGEST_COPY.linkHint,
      SUGGEST_COPY.noteHint,
      SUGGEST_COPY.thanksBody,
      countLine(FIXTURES),
    ]
    for (const line of copy) {
      expect(line, line).not.toMatch(/\b(verified|confirmed|all|every|only)\b|100%|Cue buys|—/i)
    }
    for (const f of FILES) expect(code(f), f).not.toMatch(/verified|Cue buys|—|Clear All/i)
  })
})
