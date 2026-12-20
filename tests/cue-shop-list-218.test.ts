// =============================================================================
// Ticket 218: Cue's Shop My List. The matcher, the grouping, the guard, the
// daily limit, the list call's fallback to raw lines, the stream route
// (5 lines in, 5 rows out, nothing on the list stored) and the page's copy.
// The catalog and the database are faked; no model runs.
// =============================================================================

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import type Anthropic from '@anthropic-ai/sdk'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { claimsPurchase, namesUnknownProduct } from '@/lib/ai/cue/guard'
import { CUE_LIST_CHECKS_PER_DAY, listChecksPerDay } from '@/lib/ai/cue/limits'
import { listParams, queriesFrom, rawQueries, understandList } from '@/lib/ai/cue/listAgent'
import type { CueModelCall } from '@/lib/ai/cue/loop'
import {
  decodeListEvent,
  encodeListEvent,
  groupCounts,
  groupRows,
  matchLine,
  shipsHeader,
  shipsSubtotal,
  summaryLine,
  wordSet,
  type CatalogItem,
  type ListEvent,
  type ListProduct,
  type ListRow,
  type MatchContext,
} from '@/lib/ai/cue/shopList'
import { matchListInput } from '@/lib/ai/cue/tools'

import { GROUP_COPY, ITEM_COPY, LIST_COPY, LIST_STATES, OPEN_COPY } from '@/components/marketplace/list/copy'

// ─── Fixtures ────────────────────────────────────────────────────────────────

const STORE = '11111111-1111-4111-8111-111111111111'
const OTHER_STORE = '22222222-2222-4222-8222-222222222222'
const HOME = { lat: 33.749, lng: -84.388 }

function item(
  id: string,
  over: Partial<Omit<ListProduct, 'tags'>> & {
    words?: string
    type?: string
    stockists?: Array<[string, string | null]>
    pickupPoint?: { lat: number; lng: number } | null
  } = {}
): CatalogItem {
  const { words, type, stockists, pickupPoint, ...product } = over
  const name = product.name ?? id
  const brand = product.brand ?? 'Some Brand'
  return {
    product: {
      kind: 'seller',
      id,
      slug: id,
      name,
      brand,
      department: 'pantry',
      imageUrl: null,
      how: 'ships',
      priceCents: 1200,
      lowCents: null,
      highCents: null,
      variants: [{ id: `${id}-v1`, label: null, priceCents: 1200, available: 5 }],
      shop: { id: `shop-${brand}`, name: brand, href: `/vendors/${brand}`, hours: null },
      ...product,
    },
    nameWords: wordSet(words ?? name, brand),
    otherWords: wordSet(type ?? null),
    stockists: new Map(stockists ?? []),
    pickupPoint: pickupPoint ?? null,
    pickup: pickupPoint != null,
  }
}

/** One of each: ships, at a store, near, out of reach, and a vague family. */
const CATALOG: CatalogItem[] = [
  item('sauce', { name: 'Test Sauce', brand: 'Test Brand 212' }),
  item('mug', {
    kind: 'directory',
    name: 'Diner Mug',
    brand: 'Corner Diner',
    how: 'stores',
    priceCents: null,
    lowCents: 1500,
    highCents: 1800,
    variants: [],
    shop: null,
    stockists: [[STORE, '2026-12-01T00:00:00Z']],
  }),
  item('scorecard', {
    kind: 'directory',
    name: 'Golf Scorecard Holder',
    brand: 'Fairway Goods',
    how: 'stores',
    priceCents: null,
    variants: [],
    shop: null,
    stockists: [[OTHER_STORE, null]],
  }),
  item('candle', { name: 'Honey Candle', brand: 'Hive House', how: 'pickup', pickupPoint: { lat: 33.75, lng: -84.39 } }),
  item('sourdough', { name: 'Sourdough Bread', brand: 'Rise Bakery', type: 'bread' }),
  item('rye', { name: 'Rye Bread', brand: 'Rise Bakery', type: 'bread' }),
]

const CTX: MatchContext = { storeIds: new Set([STORE]), point: HOME }
const q = (index: number, line: string, vague = false) => ({ index, line, phrases: [line], vague })

// ─── Matching ────────────────────────────────────────────────────────────────

describe('matchLine', () => {
  it('matches a shipped item and tags it ships', () => {
    const row = matchLine(q(0, 'test sauce'), CATALOG, CTX)
    expect(row.status).toBe('matched')
    const first = (row as Extract<ListRow, { status: 'matched' }>).options[0]!
    expect(first.id).toBe('sauce')
    expect(first.tags[0]?.kind).toBe('ships')
  })

  it('puts a stocked directory item in the shopper’s store, with the brand’s date', () => {
    const row = matchLine(q(1, 'diner mug'), CATALOG, CTX) as Extract<ListRow, { status: 'matched' }>
    expect(row.status).toBe('matched')
    expect(row.options[0]!.tags[0]).toEqual({ kind: 'in_your_stores', storeId: STORE, brandUpdatedAt: '2026-12-01T00:00:00Z' })
  })

  it('tags a pickup item near the shopper as Near You', () => {
    const row = matchLine(q(2, 'honey candle'), CATALOG, CTX) as Extract<ListRow, { status: 'matched' }>
    expect(row.options[0]!.tags[0]?.kind).toBe('near_you')
  })

  it('says not_here for an item only at stores the shopper did not pick', () => {
    const row = matchLine(q(3, 'scorecard holder'), CATALOG, CTX)
    expect(row.status).toBe('not_here')
  })

  it('asks which kind for a vague line with two or more fits', () => {
    const row = matchLine(q(4, 'bread', true), CATALOG, CTX)
    expect(row.status).toBe('choices')
    const c = row as Extract<ListRow, { status: 'choices' }>
    expect(c.question).toBe('Which kind of bread?')
    expect(c.options.map((o) => o.id).sort()).toEqual(['rye', 'sourdough'])
  })

  it('says none when nothing in the catalog fits', () => {
    expect(matchLine(q(5, 'zebra polish'), CATALOG, CTX)).toEqual({ index: 5, line: 'zebra polish', status: 'none' })
  })

  it('never invents a product: every option comes from the catalog', () => {
    const ids = new Set(CATALOG.map((c) => c.product.id))
    for (const line of ['test sauce', 'diner mug', 'bread', 'honey candle']) {
      const row = matchLine(q(0, line, line === 'bread'), CATALOG, CTX)
      const options = row.status === 'matched' || row.status === 'choices' ? row.options : []
      for (const o of options) expect(ids.has(o.id)).toBe(true)
    }
  })
})

// ─── Grouping ────────────────────────────────────────────────────────────────

const FIVE = ['test sauce', 'diner mug', 'scorecard holder', 'bread', 'zebra polish']

function fiveRows(): ListRow[] {
  return FIVE.map((line, i) => matchLine(q(i, line, line === 'bread'), CATALOG, CTX))
}

describe('groupRows and the summary', () => {
  it('a 5-line list lands in groups that add up to 5', () => {
    const g = groupRows(fiveRows(), {}, new Set(), [STORE])
    const c = groupCounts(g)
    expect(c).toEqual({ stores: 1, ships: 1, near: 0, open: 3 })
    expect(c.stores + c.ships + c.near + c.open).toBe(5)
    // Ticket 407's wording: found of total, stops, ships.
    expect(summaryLine(g)).toBe('2 of 5 Found · 1 Stop Near You · 1 Can Ship to You')
  })

  it('a picked choice moves out of the open group; a removed line drops out', () => {
    const rows = fiveRows()
    const g = groupRows(rows, { 3: 0 }, new Set([4]), [STORE])
    const c = groupCounts(g)
    expect(c.ships).toBe(2)
    expect(c.open).toBe(1)
    expect(c.stores + c.ships + c.near + c.open).toBe(4)
  })

  it('one block per store, in the shopper’s order', () => {
    const g = groupRows(fiveRows(), {}, new Set(), [STORE])
    expect(g.stores.map((s) => s.storeId)).toEqual([STORE])
  })

  it('Ships to You header and subtotal', () => {
    const g = groupRows(fiveRows(), { 3: 0 }, new Set(), [STORE])
    expect(shipsHeader(g.ships)).toBe('2 shops · one cart, one payment')
    expect(shipsSubtotal(g.ships, {})).toBe(2400)
  })
})

describe('the stream format', () => {
  it('round-trips each event and rejects junk', () => {
    const events: ListEvent[] = [
      { type: 'start', total: 2 },
      { type: 'row', row: { index: 0, line: 'x', status: 'none' } },
      { type: 'done' },
      { type: 'fallback', reason: 'limited' },
    ]
    for (const e of events) expect(decodeListEvent(encodeListEvent(e).trim())).toEqual(e)
    expect(decodeListEvent('not json')).toBeNull()
    expect(decodeListEvent('{"type":"nope"}')).toBeNull()
  })
})

// ─── The guard ───────────────────────────────────────────────────────────────

describe('the Shop reply guard', () => {
  const allowed = ['Test Sauce', 'Test Brand 212']

  it('swaps a reply naming a brand no tool returned', () => {
    expect(namesUnknownProduct({ text: 'Try the Golden Crust sourdough.', allowed })).toBe(true)
  })

  it('passes a reply naming only returned items', () => {
    expect(namesUnknownProduct({ text: 'Try Test Sauce by Test Brand 212. It ships to you.', allowed })).toBe(false)
  })

  it('catches a claim that Cue bought or added anything', () => {
    expect(claimsPurchase('I added it to your cart.')).toBe(true)
    expect(claimsPurchase("I've ordered the sauce for you.")).toBe(true)
    expect(claimsPurchase('We bought these.')).toBe(true)
    expect(claimsPurchase('Tap Add to Cart to add it yourself.')).toBe(false)
  })
})

// ─── The daily limit ─────────────────────────────────────────────────────────

describe('listChecksPerDay', () => {
  it('is 10 by default, settable from 1 to 100', () => {
    expect(CUE_LIST_CHECKS_PER_DAY).toBe(10)
    expect(listChecksPerDay({})).toBe(10)
    expect(listChecksPerDay({ CUE_LIST_CHECKS_PER_DAY: '3' })).toBe(3)
    expect(listChecksPerDay({ CUE_LIST_CHECKS_PER_DAY: '0' })).toBe(10)
    expect(listChecksPerDay({ CUE_LIST_CHECKS_PER_DAY: '500' })).toBe(10)
    expect(listChecksPerDay({ CUE_LIST_CHECKS_PER_DAY: 'ten' })).toBe(10)
  })
})

// ─── Reading the list ────────────────────────────────────────────────────────

function message(content: unknown[], usage = { input_tokens: 40, output_tokens: 12 }): Anthropic.Message {
  return {
    id: 'msg_test',
    type: 'message',
    role: 'assistant',
    model: 'test',
    content,
    stop_reason: 'tool_use',
    stop_sequence: null,
    usage: { cache_creation_input_tokens: null, cache_read_input_tokens: null, ...usage },
  } as unknown as Anthropic.Message
}

describe('understandList', () => {
  const lines = ['2 jars hot sauce', 'bread']

  it('raw lines are their own phrases', () => {
    expect(rawQueries(lines)).toEqual([
      { index: 0, line: '2 jars hot sauce', phrases: ['2 jars hot sauce'], vague: false },
      { index: 1, line: 'bread', phrases: ['bread'], vague: false },
    ])
  })

  it('keeps the model’s phrases, dedupes, and always tries the line last', () => {
    const got = queriesFrom(lines, { lines: [{ i: 0, words: ['hot sauce', 'hot sauce ', 'pepper sauce'] }, { i: 1, words: ['bread'], vague: true }] })
    expect(got[0]!.phrases).toEqual(['hot sauce', 'pepper sauce', '2 jars hot sauce'])
    expect(got[1]).toEqual({ index: 1, line: 'bread', phrases: ['bread'], vague: true })
  })

  it('a line the model skipped keeps its own words', () => {
    const got = queriesFrom(lines, { lines: [{ i: 1, words: ['bread'] }] })
    expect(got[0]!.phrases).toEqual(['2 jars hot sauce'])
  })

  it('forces match_list', () => {
    const p = listParams('m', lines)
    expect(p.tool_choice).toEqual({ type: 'tool', name: 'match_list' })
    expect(p.tools?.map((t) => (t as Anthropic.Tool).name)).toEqual(['match_list'])
  })

  it('no model: raw, no tokens', async () => {
    const u = await understandList({ lines, call: null, model: 'm', signal: new AbortController().signal })
    expect(u.mode).toBe('raw')
    expect(u.usage).toEqual({ inputTokens: 0, outputTokens: 0 })
  })

  it('a failed call falls back to raw lines', async () => {
    const call: CueModelCall = async () => {
      throw new Error('down')
    }
    const u = await understandList({ lines, call, model: 'm', signal: new AbortController().signal })
    expect(u.mode).toBe('raw')
    expect(u.queries).toEqual(rawQueries(lines))
  })

  it('a bad tool input falls back to raw but keeps the tokens', async () => {
    const call: CueModelCall = async () => message([{ type: 'tool_use', id: 't1', name: 'match_list', input: { lines: [] } }])
    const u = await understandList({ lines, call, model: 'm', signal: new AbortController().signal })
    expect(u.mode).toBe('raw')
    expect(u.usage).toEqual({ inputTokens: 40, outputTokens: 12 })
  })

  it('a good tool input is used', async () => {
    const call: CueModelCall = async () =>
      message([{ type: 'tool_use', id: 't1', name: 'match_list', input: { lines: [{ i: 0, words: ['hot sauce'] }] } }])
    const u = await understandList({ lines, call, model: 'm', signal: new AbortController().signal })
    expect(u.mode).toBe('model')
    expect(u.queries[0]!.phrases).toEqual(['hot sauce', '2 jars hot sauce'])
  })
})

describe('matchListInput', () => {
  it('accepts 1 to 4 phrases per line and rejects extras', () => {
    expect(matchListInput.safeParse({ lines: [{ i: 0, words: ['a'] }] }).success).toBe(true)
    expect(matchListInput.safeParse({ lines: [{ i: 0, words: ['a', 'b', 'c', 'd', 'e'] }] }).success).toBe(false)
    expect(matchListInput.safeParse({ lines: [{ i: 0, words: [] }] }).success).toBe(false)
    expect(matchListInput.safeParse({ lines: [{ i: 30, words: ['a'] }] }).success).toBe(false)
    expect(matchListInput.safeParse({ lines: [{ i: 0, words: ['a'], brand: 'x' }] }).success).toBe(false)
  })
})

// ─── Copy rules ──────────────────────────────────────────────────────────────

function strings(o: Record<string, unknown>): string[] {
  return Object.values(o).map((v) => (typeof v === 'function' ? String((v as (...a: unknown[]) => string)(2, 5)) : String(v)))
}

describe('Shop My List copy', () => {
  const all = [LIST_COPY, GROUP_COPY, ITEM_COPY, OPEN_COPY, LIST_STATES].flatMap((o) =>
    strings(o as Record<string, unknown>)
  )

  it('has no em dashes, parentheses or banned words', () => {
    for (const s of all) {
      expect(s, s).not.toMatch(/—|[()]/)
      expect(s, s).not.toMatch(/\b(verified|confirmed|all|every|only)\b|100%/i)
      expect(s, s).not.toMatch(/black-owned/i)
      expect(s, s).not.toMatch(/Cue (buys|bought|ordered|added)/i)
    }
  })

  it('uses the ticket’s wording', () => {
    expect(LIST_COPY.title).toBe('Your List, by Where You’ll Buy It')
    expect(LIST_COPY.checking).toBe('Cue is checking your list, one item at a time.')
    expect(LIST_COPY.progress(2, 5)).toBe('2 of 5 checked')
    expect(LIST_STATES.limited).toBe(
      'Cue is at its limit for today. Your list stays here. Try again tomorrow or browse by department.'
    )
    expect(OPEN_COPY.noMatch).toBe('We don’t have this one yet.')
    expect(OPEN_COPY.noMatchNote).toBe('Cue shows items from our listings.')
    expect(ITEM_COPY.addAll(3)).toBe('Add 3 to Cart')
    expect(GROUP_COPY).toEqual({ stores: 'In Your Stores', ships: 'Ships to You', near: 'Near You', open: 'We Don’t Have These Yet' })
  })

  it('the page announces progress politely and keeps loading bars still under reduced motion', () => {
    const src = readFileSync(join(process.cwd(), 'components/marketplace/list/ShopMyList.tsx'), 'utf8')
    expect(src).toMatch(/aria-live="polite"[^>]*data-testid="list-progress"/)
    expect(src).not.toMatch(/(?<!motion-safe:)animate-pulse/)
    // The list lives in the working list (215) only; the page never adds to the cart on its own.
    expect(src).not.toMatch(/useEffect\([^)]*addVariant/)
  })
})

// ─── The route ───────────────────────────────────────────────────────────────

const h = vi.hoisted(() => ({
  ai: true,
  shop: true,
  killSwitch: false,
  provider: 'mock' as 'mock' | 'anthropic',
  rateAllowed: true,
  rateCalls: [] as Array<Record<string, unknown>>,
  withinCeiling: true,
  user: null as string | null,
  catalog: [] as unknown[],
  catalogFails: false,
  storeRows: [] as Array<{ id: string; lat: number | null; lng: number | null }>,
  inserts: [] as Array<Record<string, unknown>>,
  updates: [] as Array<Record<string, unknown>>,
  writes: [] as string[],
  tracked: [] as unknown[],
  call: null as unknown,
}))

vi.mock('@/lib/env', () => ({
  isFeatureEnabled: (name: string) => (name === 'aiAssistant' ? h.ai : name === 'marketplaceOpen' ? h.shop : false),
}))
vi.mock('@/lib/ai/provider', () => ({
  aiKillSwitchOn: () => h.killSwitch,
  resolveProvider: () =>
    h.provider === 'anthropic'
      ? { provider: 'anthropic', model: 'claude-test-fast' }
      : { provider: 'mock', model: 'mock-v1' },
}))
vi.mock('@/lib/security/rate-limit', () => ({
  getClientIp: (headers: Headers) => headers.get('x-forwarded-for') ?? 'unknown',
  checkRateLimit: async (args: Record<string, unknown>) => {
    h.rateCalls.push(args)
    return h.rateAllowed
  },
}))
vi.mock('@/lib/ai/spend', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/ai/spend')>()),
  withinMonthlyCeiling: async () => h.withinCeiling,
  monthlyCeilingUsd: () => 10,
  countAgentAttemptsThisMonth: async () => 0,
}))
// Ticket 369: the Shop My List habit event. after() needs a request scope.
vi.mock('@/lib/analytics/server', () => ({
  trackServerEvent: (input: unknown) => {
    h.tracked.push(input)
  },
}))
vi.mock('@/lib/ai/cue/agent', () => ({
  anthropicCueCall: () => h.call,
}))
vi.mock('@/lib/ai/cue/shopData', () => ({
  loadShopCatalog: async () => {
    if (h.catalogFails) throw new Error('catalog down')
    return h.catalog
  },
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: h.user ? { id: h.user } : null } }) },
  }),
  createServiceClient: () => ({
    from: (table: string) => {
      if (table === 'stores') {
        return {
          select: () => ({
            in: () => ({ eq: async () => ({ data: h.storeRows, error: null }) }),
          }),
        }
      }
      return {
        insert: (row: Record<string, unknown>) => {
          h.inserts.push(row)
          h.writes.push(JSON.stringify(row))
          return { select: () => ({ single: async () => ({ data: { id: 'req-1' }, error: null }) }) }
        },
        update: (row: Record<string, unknown>) => {
          h.updates.push(row)
          h.writes.push(JSON.stringify(row))
          return { eq: async () => ({ error: null }) }
        },
      }
    },
  }),
}))

import { POST } from '@/app/api/cue/list/route'

function check(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request('http://localhost:3000/api/cue/list', {
    method: 'POST',
    headers: { 'content-type': 'application/json', host: 'localhost:3000', 'x-forwarded-for': '203.0.113.9', ...headers },
    body: JSON.stringify(body),
  })
}

async function read(res: Response): Promise<ListEvent[]> {
  return (await res.text())
    .split('\n')
    .filter(Boolean)
    .map((l) => decodeListEvent(l)!)
}

describe('POST /api/cue/list', () => {
  beforeEach(() => {
    h.ai = true
    h.shop = true
    h.killSwitch = false
    h.provider = 'mock'
    h.rateAllowed = true
    h.rateCalls = []
    h.withinCeiling = true
    h.user = null
    h.catalog = CATALOG
    h.catalogFails = false
    h.storeRows = [{ id: STORE, lat: HOME.lat, lng: HOME.lng }]
    h.inserts = []
    h.updates = []
    h.writes = []
    h.tracked = []
    h.call = null
  })

  it('streams start, then one row per line, then done: 5 in, 5 out', async () => {
    const res = await POST(check({ lines: FIVE, stores: [STORE] }))
    expect(res.headers.get('content-type')).toContain('application/x-ndjson')
    const ev = await read(res)
    expect(ev[0]).toEqual({ type: 'start', total: 5 })
    const rows = ev.filter((e): e is Extract<ListEvent, { type: 'row' }> => e.type === 'row').map((e) => e.row)
    expect(rows.map((r) => r.index)).toEqual([0, 1, 2, 3, 4])
    expect(rows.map((r) => r.status)).toEqual(['matched', 'matched', 'not_here', 'choices', 'none'])
    expect(ev.at(-1)).toEqual({ type: 'done' })
    const c = groupCounts(groupRows(rows, {}, new Set(), [STORE]))
    expect(c.stores + c.ships + c.near + c.open).toBe(5)
  })

  it('stores nothing from the list, matched or not', async () => {
    await read(await POST(check({ lines: FIVE, stores: [STORE] })))
    expect(h.inserts).toHaveLength(1)
    expect(h.inserts[0]).toMatchObject({ prompt_version: 'cue-list-218-v1', status: 'pending', listing_id: null, created_by: null })
    expect(h.updates).toEqual([
      expect.objectContaining({ status: 'completed', error_message: 'raw', request_tokens: 0, response_tokens: 0 }),
    ])
    const written = h.writes.join(' ').toLowerCase()
    for (const word of ['sauce', 'mug', 'scorecard', 'bread', 'zebra', 'polish']) expect(written).not.toContain(word)
    // The habit event carries no list text and no store.
    expect(h.tracked).toEqual([{ event_name: 'shop_my_list_used', user_id: null }])
  })

  it('limits per account when signed in, else per IP, 10 a day', async () => {
    await read(await POST(check({ lines: ['bread'] })))
    expect(h.rateCalls[0]).toEqual({ bucket: 'cue_list', identifier: 'ip:203.0.113.9', limit: 10, windowSeconds: 86_400 })
    h.user = 'u-1'
    await read(await POST(check({ lines: ['bread'] })))
    expect(h.rateCalls[1]).toMatchObject({ identifier: 'user:u-1' })
  })

  it('the 11th check of the day says limited and writes nothing', async () => {
    h.rateAllowed = false
    expect(await read(await POST(check({ lines: FIVE })))).toEqual([{ type: 'fallback', reason: 'limited' }])
    expect(h.inserts).toHaveLength(0)
  })

  it.each([
    ['the kill switch', () => (h.killSwitch = true)],
    ['Cue off', () => (h.ai = false)],
    ['the Shop off', () => (h.shop = false)],
  ])('%s gives the off fallback', async (_n, set) => {
    set()
    expect(await read(await POST(check({ lines: FIVE })))).toEqual([{ type: 'fallback', reason: 'off' }])
    expect(h.inserts).toHaveLength(0)
  })

  it('a spent monthly ceiling gives the off fallback on paid calls', async () => {
    h.provider = 'anthropic'
    h.withinCeiling = false
    expect(await read(await POST(check({ lines: FIVE })))).toEqual([{ type: 'fallback', reason: 'off' }])
    expect(h.inserts).toHaveLength(0)
  })

  it('a paid call uses the model’s phrases and records its tokens', async () => {
    h.provider = 'anthropic'
    h.call = (async () =>
      message([
        { type: 'tool_use', id: 't1', name: 'match_list', input: { lines: [{ i: 0, words: ['test sauce'] }] } },
      ])) satisfies CueModelCall
    const ev = await read(await POST(check({ lines: ['the red one from the market'] })))
    const row = ev.find((e): e is Extract<ListEvent, { type: 'row' }> => e.type === 'row')!.row
    expect(row.status).toBe('matched')
    expect(h.updates[0]).toMatchObject({ status: 'completed', error_message: null, request_tokens: 40, response_tokens: 12 })
  })

  it('a catalog outage gives the error fallback', async () => {
    h.catalogFails = true
    expect(await read(await POST(check({ lines: FIVE })))).toEqual([{ type: 'fallback', reason: 'error' }])
  })

  it('rejects bad input and cross-site posts', async () => {
    expect(await read(await POST(check({ lines: [] })))).toEqual([{ type: 'fallback', reason: 'error' }])
    expect(await read(await POST(check({ lines: Array(31).fill('x') })))).toEqual([{ type: 'fallback', reason: 'error' }])
    expect(await read(await POST(check({ lines: ['x'], stores: ['not-a-uuid'] })))).toEqual([{ type: 'fallback', reason: 'error' }])
    expect(await read(await POST(check({ lines: ['x'] }, { origin: 'https://evil.example' })))).toEqual([
      { type: 'fallback', reason: 'error' },
    ])
  })

  it('no picked stores: nothing at a store, nothing near', async () => {
    const ev = await read(await POST(check({ lines: ['diner mug', 'honey candle'] })))
    const rows = ev.filter((e): e is Extract<ListEvent, { type: 'row' }> => e.type === 'row').map((e) => e.row)
    expect(rows.map((r) => r.status)).toEqual(['not_here', 'not_here'])
  })
})
