// =============================================================================
// Ticket 219: Saved Lists. The input checks, the stored-value readers, the
// Since line (one new stockist and one closed store on fixture data, no Cue
// call), Add List to Cart's skip rule, the rows-to-items hand-off from Shop My
// List, the sign-in hand-off in localStorage, the copy rules, and the routes
// (404 while the Shop is closed, 401 signed out, another shopper's list 404,
// 409 at the cap, 400 on bad input). RLS, the CHECKs and CASCADE are in
// tests/migrations/shopping-lists.test.ts.
// =============================================================================

import { readFileSync } from 'node:fs'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn(), createServiceClient: vi.fn() }))
vi.mock('@/lib/security/rate-limit', () => ({
  checkRateLimit: vi.fn(async () => true),
  getClientIp: () => '203.0.113.9',
}))
vi.mock('@/lib/marketplace/savedLists/server', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/marketplace/savedLists/server')>()
  return {
    ...real,
    getSavedListBriefs: vi.fn(),
    createSavedList: vi.fn(),
    updateSavedList: vi.fn(),
    deleteSavedList: vi.fn(),
    shopSavedList: vi.fn(),
    savedListCart: vi.fn(),
  }
})

import { wordSet, type CatalogItem, type ListProduct, type ListRow } from '@/lib/ai/cue/shopList'
import { itemsFromRows, savedPick, savedVariantPicks } from '@/lib/marketplace/savedLists/fromRows'
import * as server from '@/lib/marketplace/savedLists/server'
import {
  CARD_COPY,
  LISTS_COPY,
  PENDING_SAVE_KEY,
  SAVE_COPY,
  activeFor,
  createListSchema,
  dropStalePendingSave,
  readItems,
  readSnapshot,
  sinceLine,
  takePendingSave,
  updateListSchema,
  writePendingSave,
  type SavedListItem,
} from '@/lib/marketplace/savedLists/shared'
import { cartVariants, isNotAvailable, sinceCounts, snapshotOf } from '@/lib/marketplace/savedLists/since'
import { checkRateLimit } from '@/lib/security/rate-limit'
import { createClient } from '@/lib/supabase/server'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const STORE_A = id(901)
const STORE_B = id(902)
const STORE_NEW = id(903)

// ─── Fixtures ────────────────────────────────────────────────────────────────

function item(
  pid: string,
  over: Partial<Omit<ListProduct, 'tags'>> & { stockists?: string[] } = {}
): CatalogItem {
  const { stockists, ...product } = over
  const name = product.name ?? pid
  const brand = product.brand ?? 'Some Brand'
  return {
    product: {
      kind: 'seller',
      id: pid,
      slug: pid,
      name,
      brand,
      department: 'pantry',
      imageUrl: null,
      how: 'ships',
      priceCents: 1200,
      lowCents: null,
      highCents: null,
      variants: [{ id: `${pid}-v1`, label: null, priceCents: 1200, available: 5 }],
      shop: null,
      ...product,
    },
    nameWords: wordSet(name, brand),
    otherWords: wordSet(null),
    stockists: new Map((stockists ?? []).map((s) => [s, null])),
    pickupPoint: null,
    pickup: false,
  }
}

const SAUCE = id(1)
const SAUCE_TWO = id(2)
const SOAP = id(3)
const TEA = id(4)

const line = (text: string, kind: 'seller' | 'directory' | null = null, cid: string | null = null, v?: string): SavedListItem => ({
  text,
  chosen_kind: kind,
  chosen_id: cid,
  ...(v ? { chosen_variant_id: v } : {}),
})

// ─── Input ───────────────────────────────────────────────────────────────────

describe('input checks', () => {
  it('a list needs a name and 1 to 30 lines', () => {
    expect(createListSchema.safeParse({ name: 'Week', items: [line('eggs')] }).success).toBe(true)
    expect(createListSchema.safeParse({ name: '  ', items: [line('eggs')] }).success).toBe(false)
    expect(createListSchema.safeParse({ name: 'x'.repeat(61), items: [line('eggs')] }).success).toBe(false)
    expect(createListSchema.safeParse({ name: 'Week', items: [] }).success).toBe(false)
    expect(createListSchema.safeParse({ name: 'Week', items: Array.from({ length: 31 }, () => line('eggs')) }).success).toBe(false)
    expect(createListSchema.safeParse({ name: 'Week', items: [line('eggs')], profile_id: id(9) }).success).toBe(false)
  })

  it('a chosen item has a kind and a uuid, and only seller items carry a variant', () => {
    const ok = (i: unknown) => createListSchema.safeParse({ name: 'Week', items: [i] }).success
    expect(ok(line('sauce', 'seller', SAUCE, id(50)))).toBe(true)
    expect(ok(line('sauce', 'directory', SAUCE))).toBe(true)
    expect(ok({ text: 'sauce', chosen_kind: 'seller', chosen_id: null })).toBe(false)
    expect(ok({ text: 'sauce', chosen_kind: 'seller', chosen_id: 'not-a-uuid' })).toBe(false)
    expect(ok(line('sauce', 'directory', SAUCE, id(50)))).toBe(false)
  })

  it('an update changes something, and the day is 0 to 6 or null', () => {
    expect(updateListSchema.safeParse({}).success).toBe(false)
    expect(updateListSchema.safeParse({ repeatDay: 0 }).success).toBe(true)
    expect(updateListSchema.safeParse({ repeatDay: null }).success).toBe(true)
    expect(updateListSchema.safeParse({ repeatDay: 7 }).success).toBe(false)
    expect(updateListSchema.safeParse({ name: 'New' }).success).toBe(true)
  })

  it('stored values are read defensively', () => {
    expect(readItems('x')).toEqual([])
    expect(readItems([line('eggs'), { text: 1 }, line('sauce', 'seller', SAUCE)])).toEqual([
      line('eggs'),
      line('sauce', 'seller', SAUCE),
    ])
    expect(readSnapshot(null)).toBeNull()
    expect(readSnapshot({ v: 2, items: [], stores: [] })).toBeNull()
    expect(readSnapshot({ v: 1, items: ['seller:a', 3], stores: [] })).toEqual({ v: 1, items: ['seller:a'], stores: [] })
  })
})

// ─── Since ───────────────────────────────────────────────────────────────────

describe('the Since line', () => {
  it('one new stockist at a new store, and one store closed', () => {
    const items = [line('Hot Sauce'), line('Shea Soap', 'seller', SOAP)]
    const then = [
      item(SAUCE, { name: 'Hot Sauce', kind: 'directory', how: 'stores', stockists: [STORE_A, STORE_B] }),
      item(SOAP, { name: 'Shea Soap' }),
    ]
    const snap = snapshotOf(items, then)
    expect(snap.stores).toEqual([STORE_A, STORE_B].sort())
    expect(sinceCounts(snap, items, then)).toEqual({ newOptions: 0, storesGone: 0, notAvailable: 0 })

    // Store B closed (its stockist rows drop out of the catalog); store NEW
    // now stocks the sauce.
    const now = [
      item(SAUCE, { name: 'Hot Sauce', kind: 'directory', how: 'stores', stockists: [STORE_A, STORE_NEW] }),
      item(SOAP, { name: 'Shea Soap' }),
    ]
    const c = sinceCounts(snap, items, now)
    expect(c).toEqual({ newOptions: 1, storesGone: 1, notAvailable: 0 })
    expect(sinceLine('Dec 5, 2026', c)).toBe('Since Dec 5, 2026: 1 new option, 1 store no longer listed')
  })

  it('a new matching item counts, and a chosen item that left the Shop is not available', () => {
    const items = [line('Hot Sauce', 'seller', SAUCE)]
    const then = [item(SAUCE, { name: 'Hot Sauce' })]
    const snap = snapshotOf(items, then)
    const now = [item(SAUCE_TWO, { name: 'Hot Sauce Smoked' })]
    const c = sinceCounts(snap, items, now)
    expect(c.newOptions).toBe(1)
    expect(c.notAvailable).toBe(1)
    expect(sinceLine('Dec 5, 2026', c)).toBe('Since Dec 5, 2026: 1 new option, 1 item not available right now')
  })

  it('no change reads as such', () => {
    expect(sinceLine('Dec 5, 2026', { newOptions: 0, storesGone: 0, notAvailable: 0 })).toBe(
      'No changes since you last shopped it.'
    )
    expect(sinceLine('Dec 5, 2026', { newOptions: 2, storesGone: 3, notAvailable: 0 })).toBe(
      'Since Dec 5, 2026: 2 new options, 3 stores no longer listed'
    )
  })

  it('makes no Cue call: since.ts imports no model code', () => {
    const src = readFileSync('lib/marketplace/savedLists/since.ts', 'utf8')
    expect(src).not.toMatch(/anthropic|listAgent|cue\/loop|fetch\(/i)
  })
})

// ─── Add List to Cart ────────────────────────────────────────────────────────

describe('Add List to Cart', () => {
  const catalog = [
    item(SAUCE, {
      name: 'Hot Sauce',
      variants: [
        { id: 'sauce-small', label: 'Size: 5 oz', priceCents: 800, available: 0 },
        { id: 'sauce-big', label: 'Size: 10 oz', priceCents: 1200, available: 3 },
      ],
    }),
    item(SOAP, { name: 'Shea Soap', variants: [{ id: 'soap-v', label: null, priceCents: 900, available: null }] }),
    item(TEA, { name: 'Tea', kind: 'directory', how: 'stores' }),
  ]
  const index = new Map(catalog.map((c) => [`${c.product.kind}:${c.product.id}`, c]))

  it('adds seller lines that can be bought, skips the rest, never directory or unpicked lines', () => {
    const items = [
      line('sauce', 'seller', SAUCE, 'sauce-small'), // picked size sold out: skipped
      line('soap', 'seller', SOAP), // unlimited stock: added
      line('tea', 'directory', TEA), // at stores, not in the cart
      line('gone', 'seller', id(77)), // left the Shop: skipped
      line('eggs'),
    ]
    expect(cartVariants(items, catalog)).toEqual({ variantIds: ['soap-v'], notAvailable: 2 })
    expect(isNotAvailable(items[0]!, index)).toBe(true)
    expect(isNotAvailable(items[2]!, index)).toBe(false)
  })

  it('a line with no picked size gets the first in stock', () => {
    expect(cartVariants([line('sauce', 'seller', SAUCE)], catalog)).toEqual({ variantIds: ['sauce-big'], notAvailable: 0 })
  })
})

// ─── From Shop My List ───────────────────────────────────────────────────────

describe('rows to a saved list and back', () => {
  const p = (pid: string, kind: 'seller' | 'directory' = 'seller') => ({ ...item(pid).product, kind, tags: [] }) as ListProduct
  const rows: ListRow[] = [
    { index: 1, line: 'soap', status: 'matched', options: [p(SOAP), p(SAUCE)] },
    { index: 0, line: 'eggs', status: 'none' },
    { index: 2, line: 'tea', status: 'choices', question: 'Which kind of tea?', options: [p(TEA, 'directory'), p(SAUCE_TWO)] },
    { index: 3, line: 'removed', status: 'none' },
  ]

  it('keeps the order, drops removed lines, saves the item shown and the picked variant', () => {
    const items = itemsFromRows(rows, { 1: 1 }, new Set([3]), { [SAUCE]: 'v-sauce' })
    expect(items).toEqual([
      line('eggs'),
      line('soap', 'seller', SAUCE, 'v-sauce'),
      expect.objectContaining({ text: 'tea' }),
    ])
  })

  it('shopping it again pre-picks the saved item and variant', () => {
    const active = { id: id(70), name: 'Week', items: [line('eggs'), line('soap', 'seller', SAUCE, 'v-sauce'), line('tea', 'seller', SAUCE_TWO)] }
    expect(savedPick(rows[0]!, active)).toBe(1)
    expect(savedPick(rows[2]!, active)).toBe(1)
    expect(savedPick(rows[1]!, active)).toBeUndefined()
    expect(savedPick(rows[0]!, null)).toBeUndefined()
    expect(savedVariantPicks(active)).toEqual({ [SAUCE]: 'v-sauce' })
  })

  it('the saved list applies only while the working list is its lines', () => {
    const active = { id: id(70), name: 'Week', items: [line('eggs'), line('soap')] }
    expect(activeFor(active, ['eggs', 'soap'])).toBe(active)
    expect(activeFor(active, ['eggs', 'soap', 'tea'])).toBeNull()
    expect(activeFor(active, ['soap', 'eggs'])).toBeNull()
  })
})

// ─── Sign-in hand-off ────────────────────────────────────────────────────────

describe('a save waiting on sign-in', () => {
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

  it('comes back once, with every line', () => {
    const items = [line('eggs'), line('soap', 'seller', SOAP, id(51)), line('tea'), line('rice'), line('beans')]
    writePendingSave({ name: 'My List', items }, 1_000)
    expect(takePendingSave(2_000)).toEqual({ name: 'My List', items })
    expect(takePendingSave(2_000)).toBeNull()
  })

  it('expires after a day and drops a bad value', () => {
    writePendingSave({ name: 'My List', items: [line('eggs')] }, 0)
    expect(takePendingSave(24 * 60 * 60 * 1000 + 1)).toBeNull()
    expect(ls.has(PENDING_SAVE_KEY)).toBe(false)
    ls.set(PENDING_SAVE_KEY, '{nope')
    expect(takePendingSave()).toBeNull()
  })

  it('clears a save older than a day without waiting for sign-in, and keeps a fresh one', () => {
    const DAY = 24 * 60 * 60 * 1000
    writePendingSave({ name: 'My List', items: [line('eggs')] }, 0)
    dropStalePendingSave(DAY - 1)
    expect(ls.has(PENDING_SAVE_KEY)).toBe(true)
    dropStalePendingSave(DAY + 1)
    expect(ls.has(PENDING_SAVE_KEY)).toBe(false)
    // No time on it, or unreadable: stale.
    ls.set(PENDING_SAVE_KEY, JSON.stringify({ v: 1, name: 'My List', items: [] }))
    dropStalePendingSave(1)
    expect(ls.has(PENDING_SAVE_KEY)).toBe(false)
    ls.set(PENDING_SAVE_KEY, '{nope')
    dropStalePendingSave(1)
    expect(ls.has(PENDING_SAVE_KEY)).toBe(false)
  })
})

// ─── Copy ────────────────────────────────────────────────────────────────────

describe('copy rules', () => {
  const strings = (o: Record<string, unknown>): string[] =>
    Object.values(o).map((v) => (typeof v === 'function' ? (v as (...a: unknown[]) => string)(2, 'Week') : String(v)))
  const all = [...strings(SAVE_COPY), ...strings(LISTS_COPY), ...strings(CARD_COPY)]

  it('never says verified, confirmed, all, every, only, 100%, uses no em dash or parentheses', () => {
    for (const s of all) {
      expect(s).not.toMatch(/\b(verified|confirmed|all|every|only)\b|100%|—|[()]|Cue buys/i)
    }
  })

  it('buttons and titles are Title Case', () => {
    const titles = [
      SAVE_COPY.save, SAVE_COPY.update, SAVE_COPY.saveNow, SAVE_COPY.seeLists, SAVE_COPY.createAccount,
      SAVE_COPY.signIn, SAVE_COPY.notNow, SAVE_COPY.nameLabel, LISTS_COPY.title, LISTS_COPY.shopAgain,
      LISTS_COPY.addToCart, LISTS_COPY.viewCart, LISTS_COPY.seeItems, LISTS_COPY.editTitle, LISTS_COPY.noRepeat,
      LISTS_COPY.saveChanges, LISTS_COPY.deleteConfirm, LISTS_COPY.keep, LISTS_COPY.emptyTitle, LISTS_COPY.emptyAction,
      CARD_COPY.heading, CARD_COPY.reorder, CARD_COPY.seeLists,
    ]
    const small = new Set(['a', 'an', 'the', 'to', 'of', 'on', 'in', 'with', 'and', 'or', 'for'])
    for (const t of titles) {
      t.split(' ').forEach((w, i) => {
        if (i > 0 && small.has(w)) return
        expect(w[0], `${t}: ${w}`).toBe(w[0]!.toUpperCase())
      })
    }
  })

  it('the signed-out prompt is the drawn wording', () => {
    expect(SAVE_COPY.signInBody(5)).toBe(
      'Sign in to save this list and shop it again next week. Your 5 items stay right here while you sign in.'
    )
    expect([SAVE_COPY.createAccount, SAVE_COPY.signIn, SAVE_COPY.notNow]).toEqual(['Create Free Account', 'Sign In', 'Not Now'])
  })

  it('the privacy page names saved lists while the Shop is open', () => {
    for (const p of ['app/(public)/privacy/page.tsx', 'app/(public)/privacy/upcoming/page.tsx']) {
      expect(readFileSync(p, 'utf8')).toContain("shopLists={isFeatureEnabled('marketplaceOpen')}")
    }
  })
})

// ─── Server helpers ──────────────────────────────────────────────────────────

describe('server helpers keep to the owner', () => {
  /** A chain that records .eq() filters and answers with `result`. */
  function chain(result: unknown) {
    const eqs: Array<[string, unknown]> = []
    const q: Record<string, unknown> = {}
    for (const m of ['update', 'delete', 'select']) q[m] = () => q
    q.eq = (col: string, v: unknown) => {
      eqs.push([col, v])
      return q
    }
    q.maybeSingle = async () => result
    q.then = (res: (v: unknown) => unknown) => Promise.resolve(result).then(res)
    return { db: { from: () => q } as never, eqs }
  }

  it("another shopper's list is NOT_FOUND on delete and update", async () => {
    const real = await vi.importActual<typeof import('@/lib/marketplace/savedLists/server')>(
      '@/lib/marketplace/savedLists/server'
    )
    const del = chain({ data: [], error: null })
    await expect(real.deleteSavedList(del.db, 'user-2', id(70))).rejects.toMatchObject({ code: 'NOT_FOUND' })
    expect(del.eqs).toContainEqual(['profile_id', 'user-2'])
    const upd = chain({ data: null, error: null })
    await expect(real.updateSavedList(upd.db, 'user-2', id(70), { name: 'Mine' })).rejects.toMatchObject({ code: 'NOT_FOUND' })
    expect(upd.eqs).toContainEqual(['profile_id', 'user-2'])
  })
})

// ─── Routes ──────────────────────────────────────────────────────────────────

function signedIn(userId: string | null) {
  const auth = { getUser: async () => ({ data: { user: userId ? { id: userId } : null } }) }
  vi.mocked(createClient).mockResolvedValue({ auth } as never)
}

const req = (method: string, body?: unknown) =>
  new Request('http://localhost/api/x', {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
const params = (v: string) => ({ params: Promise.resolve({ id: v }) })

describe('routes', () => {
  afterEach(() => vi.unstubAllEnvs())

  const routes = async () => ({
    lists: await import('@/app/api/marketplace/lists/route'),
    one: await import('@/app/api/marketplace/lists/[id]/route'),
    shop: await import('@/app/api/marketplace/lists/[id]/shop/route'),
    cart: await import('@/app/api/marketplace/lists/[id]/cart/route'),
  })

  it('every route 404s while the Shop is closed', async () => {
    vi.stubEnv('FEATURE_MARKETPLACE_OPEN', '')
    signedIn('user-1')
    const r = await routes()
    for (const res of [
      await r.lists.GET(),
      await r.lists.POST(req('POST', { name: 'Week', items: [line('eggs')] })),
      await r.one.PATCH(req('PATCH', { name: 'x' }), params(id(70))),
      await r.one.DELETE(req('DELETE'), params(id(70))),
      await r.shop.POST(req('POST'), params(id(70))),
      await r.cart.GET(req('GET'), params(id(70))),
    ]) {
      expect(res.status).toBe(404)
    }
  })

  describe('with the Shop open', () => {
    beforeEach(() => {
      vi.stubEnv('FEATURE_MARKETPLACE_OPEN', 'true')
      vi.mocked(server.createSavedList).mockReset()
      vi.mocked(server.deleteSavedList).mockReset()
      vi.mocked(server.shopSavedList).mockReset()
    })

    it('signed out: 401 everywhere, nothing read', async () => {
      signedIn(null)
      const r = await routes()
      for (const res of [
        await r.lists.GET(),
        await r.lists.POST(req('POST', { name: 'Week', items: [line('eggs')] })),
        await r.one.DELETE(req('DELETE'), params(id(70))),
        await r.shop.POST(req('POST'), params(id(70))),
      ]) {
        expect(res.status).toBe(401)
      }
      expect(server.createSavedList).not.toHaveBeenCalled()
    })

    it('400 on bad input or a bad id', async () => {
      signedIn('user-1')
      const r = await routes()
      expect((await r.lists.POST(req('POST', { name: '', items: [] }))).status).toBe(400)
      expect((await r.one.PATCH(req('PATCH', {}), params(id(70)))).status).toBe(400)
      expect((await r.one.DELETE(req('DELETE'), params('nope'))).status).toBe(400)
    })

    it('saves for the signed-in shopper, and 409 at the cap', async () => {
      signedIn('user-1')
      const r = await routes()
      vi.mocked(server.createSavedList).mockResolvedValueOnce({ id: id(70), name: 'Week', itemCount: 1 })
      const ok = await r.lists.POST(req('POST', { name: 'Week', items: [line('eggs')] }))
      expect(await ok.json()).toEqual({ data: { list: { id: id(70), name: 'Week', itemCount: 1 } } })
      expect(vi.mocked(server.createSavedList).mock.calls[0]![1]).toBe('user-1')
      vi.mocked(server.createSavedList).mockRejectedValueOnce(new server.SavedListsError('FULL'))
      expect((await r.lists.POST(req('POST', { name: 'Week', items: [line('eggs')] }))).status).toBe(409)
    })

    it("another shopper's list answers 404", async () => {
      signedIn('user-2')
      const r = await routes()
      vi.mocked(server.deleteSavedList).mockRejectedValueOnce(new server.SavedListsError('NOT_FOUND'))
      vi.mocked(server.shopSavedList).mockRejectedValueOnce(new server.SavedListsError('NOT_FOUND'))
      expect((await r.one.DELETE(req('DELETE'), params(id(70)))).status).toBe(404)
      expect((await r.shop.POST(req('POST'), params(id(70)))).status).toBe(404)
      expect(vi.mocked(server.deleteSavedList).mock.calls[0]!.slice(1)).toEqual(['user-2', id(70)])
    })

    it('429 when the rate limit says no', async () => {
      signedIn('user-1')
      vi.mocked(checkRateLimit).mockResolvedValueOnce(false)
      const r = await routes()
      expect((await r.lists.GET()).status).toBe(429)
    })
  })
})
