// Shop sweep, catalog and moderation (PR 3): a product's cover follows its
// first gallery photo (H2), an approved product's edits that change what it
// is go to a person while it stays live (H3), the restricted list and flag
// words (M9), a taken-down product is not found (M10), the cart catalog reads
// in chunks (M12), and brand links are https only.

import { beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeService, type FakeQuery } from './helpers/fakeService'

const h = vi.hoisted(() => ({ service: null as unknown }))

vi.mock('@/lib/supabase/server', () => ({
  createServiceClient: () => h.service,
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: null } }) } }),
}))
vi.mock('@/lib/marketplace/purchasable', async (orig) => ({
  ...(await orig<typeof import('@/lib/marketplace/purchasable')>()),
  isShopSelling: () => true,
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))

import { loadCartCatalog, IN_CHUNK } from '@/lib/marketplace/cart/catalog'
import { ownerBrandSchema } from '@/lib/marketplace/brandClaims'
import { reviewItemKind, REVIEW_KIND_LABELS, staysLiveWhileWaiting } from '@/lib/marketplace/moderation'
import { ownBucketPrefix, syncProductCover } from '@/lib/marketplace/productCover'
import { loadProductPage } from '@/lib/marketplace/productPage'
import { reviewOnSend, type ReviewInput } from '@/lib/marketplace/productReview'
import { restrictedCategoryFor, restrictedWordFlags } from '@/lib/marketplace/restricted'

const PRODUCT = '44444444-4444-4444-8444-444444444444'

beforeEach(() => {
  vi.clearAllMocks()
})

// ─── H2 ──────────────────────────────────────────────────────────────────────

describe('syncProductCover (H2)', () => {
  const photo = (kind: string, position: number, extra: Record<string, unknown> = {}) => ({
    kind,
    position,
    storage_path: `listings/l1/products/p1/${kind}${position}.jpg`,
    review_status: 'ok',
    provenance: null,
    ...extra,
  })
  const run = async (product: Record<string, unknown> | null, images: unknown[]) => {
    const fake = fakeService({
      answer: (q: FakeQuery) => {
        if (q.table === 'marketplace_products' && q.op === 'select') return { data: product }
        if (q.table === 'product_images') return { data: images }
        return undefined
      },
    })
    await syncProductCover(fake.client as never, PRODUCT)
    return fake.queries.find((q) => q.table === 'marketplace_products' && q.op === 'update')
  }

  it('sets the cover to the Main photo, ahead of a Real one placed first', async () => {
    const write = await run({ product_kind: 'physical', cover_image_url: null }, [photo('real', 0), photo('main', -1)])
    expect(write?.values).toEqual({ cover_image_url: `${ownBucketPrefix()}listings/l1/products/p1/main-1.jpg` })
    expect(write?.filters).toContainEqual(['eq', 'id', PRODUCT])
  })

  it('skips a held photo and an AI-tagged Main on a physical item', async () => {
    const write = await run({ product_kind: 'physical', cover_image_url: null }, [
      photo('main', -1, { provenance: { kind: 'generated' } }),
      photo('real', 0, { review_status: 'held' }),
      photo('real', 1),
    ])
    expect(write?.values).toEqual({ cover_image_url: `${ownBucketPrefix()}listings/l1/products/p1/real1.jpg` })
  })

  it('clears a cover that was our photo once no photo shows', async () => {
    const write = await run({ product_kind: 'physical', cover_image_url: `${ownBucketPrefix()}old.jpg` }, [])
    expect(write?.values).toEqual({ cover_image_url: null })
  })

  it('leaves a cover from somewhere else, and writes nothing when it is already right', async () => {
    expect(await run({ product_kind: 'physical', cover_image_url: 'https://cdn.example/brand.jpg' }, [])).toBeUndefined()
    const url = `${ownBucketPrefix()}listings/l1/products/p1/main-1.jpg`
    expect(await run({ product_kind: 'physical', cover_image_url: url }, [photo('main', -1)])).toBeUndefined()
  })

  it('never throws when a read fails', async () => {
    const fake = fakeService({ answer: () => ({ error: { code: '57014' } }) })
    await expect(syncProductCover(fake.client as never, PRODUCT)).resolves.toBeUndefined()
    expect(fake.queries.some((q) => q.op === 'update')).toBe(false)
  })
})

// ─── H3 + M9 ─────────────────────────────────────────────────────────────────

describe('reviewOnSend after approval (H3)', () => {
  const base: ReviewInput = {
    trust: 'trusted',
    current: 'approved',
    restricted: false,
    restrictedApprovedBefore: false,
    alreadyQueued: false,
    random: () => 0.99,
  }

  it("leaves a trusted seller's plain edit alone", () => {
    expect(reviewOnSend(base)).toEqual({ reviewStatus: 'approved', approveNow: false, queue: null })
  })

  it('queues a new department or type, and the product stays live', () => {
    const out = reviewOnSend({ ...base, categoryChanged: true })
    expect(out.reviewStatus).toBe('approved')
    expect(out.queue).toEqual({ priority: 0, details: { reason: 'category_changed' } })
  })

  it('queues a move into a restricted category first, at priority 1', () => {
    const out = reviewOnSend({ ...base, restricted: true, restrictedChanged: true, categoryChanged: true })
    expect(out.reviewStatus).toBe('approved')
    expect(out.queue).toEqual({ priority: 1, details: { reason: 'restricted_after_approval' } })
  })

  it('does not queue a restricted product again for an edit that keeps its category', () => {
    expect(reviewOnSend({ ...base, restricted: true, restrictedChanged: false }).queue).toBeNull()
  })

  it('queues new flag words at priority 1', () => {
    const out = reviewOnSend({ ...base, flags: ['cbd', 'vape'] })
    expect(out.queue).toEqual({ priority: 1, details: { reason: 'flagged_after_approval', flags: 'cbd,vape' } })
  })

  it("still looks at every new seller's edit, and never twice", () => {
    expect(reviewOnSend({ ...base, trust: 'new' }).queue?.details.reason).toBe('edited_after_approval')
    expect(reviewOnSend({ ...base, categoryChanged: true, alreadyQueued: true }).queue).toBeNull()
  })

  it("holds a trusted seller's flagged product before it goes live", () => {
    const out = reviewOnSend({ ...base, current: 'pending', flags: ['firearm'] })
    expect(out.reviewStatus).toBe('pending')
    expect(out.queue).toEqual({
      priority: 1,
      details: { reason: 'flagged_words', resubmitted: false, flags: 'firearm' },
    })
  })

  it('names each new kind and keeps the after-approval ones live', () => {
    for (const reason of ['category_changed', 'restricted_after_approval', 'flagged_after_approval', 'new_photo']) {
      const kind = reviewItemKind('product_review', { reason })
      expect(kind).toBe(reason)
      expect(staysLiveWhileWaiting(kind)).toBe(true)
      expect(REVIEW_KIND_LABELS[kind]).toMatch(/^[A-Z]/)
    }
    expect(staysLiveWhileWaiting(reviewItemKind('product_review', { reason: 'flagged_words' }))).toBe(false)
  })
})

describe('restricted list and flag words (M9)', () => {
  it('restricts Health & Wellness, Personal Care as cosmetics, Fitness gear open', () => {
    expect(restrictedCategoryFor('health_wellness', 'Personal Care')).toBe('cosmetics')
    expect(restrictedCategoryFor('health_wellness', 'Fitness')).toBeNull()
    expect(restrictedCategoryFor('health_wellness', null)).toBe('supplements')
  })

  it.each([
    ['Calming CBD Tincture', ['cbd']],
    ['Delta-8 Gummies', ['thc']],
    ['Vanilla Pre-Workout Mix', ['supplement']],
    ['Disposable Vape Pens', ['vape']],
    ['Small Batch Whiskey', ['alcohol']],
    ['Hand Forged Hunting Knife', ['knife']],
    ['9mm Ammo, 50 Rounds', ['ammo']],
    ['Shea Butter Candle', []],
    ['Hot Glue Gun for Crafts', []],
  ])('%s → %j', (name, flags) => {
    expect(restrictedWordFlags(name, null)).toEqual(flags)
  })

  it('reads the description too, once per word', () => {
    expect(restrictedWordFlags('Relief Balm', 'Made with CBD. Full spectrum cbd.')).toEqual(['cbd'])
  })
})

// ─── M10 ─────────────────────────────────────────────────────────────────────

describe('a taken-down product is not found (M10)', () => {
  const product = (over: Record<string, unknown> = {}, listing: Record<string, unknown> = {}) => ({
    id: PRODUCT,
    listing_id: 'l1',
    name: 'Candle',
    global_slug: 'shop-candle',
    approved_at: '2026-12-01T00:00:00Z',
    status: 'active',
    review_status: 'approved',
    hidden_at: null,
    listings: { id: 'l1', name: 'Shop', slug: 'shop', status: 'published', deleted_at: null, cities: null, ...listing },
    ...over,
  })
  const page = (p: unknown, seller: { suspended_at?: string | null; inform_status?: string } = {}) => {
    h.service = fakeService({
      answer: (q) => {
        if (q.table === 'marketplace_products' && q.single === 'maybe') return { data: p }
        if (q.table === 'seller_status') return { data: { suspended_at: seller.suspended_at ?? null } }
        if (q.table === 'seller_accounts') return { data: { inform_status: seller.inform_status ?? 'ok' } }
        return { data: q.single ? null : [] }
      },
    }).client
    return loadProductPage(`slug-${Math.random()}`)
  }

  it.each([
    ['hidden by reports', product({ hidden_at: '2026-12-10T00:00:00Z' })],
    ['rejected', product({ review_status: 'rejected' })],
    ['archived', product({ status: 'archived' })],
    ['shop deleted', product({}, { deleted_at: '2026-12-10T00:00:00Z' })],
    ['shop unpublished', product({}, { status: 'draft' })],
  ])('%s', async (_label, p) => {
    expect(await page(p)).toBeNull()
  })

  it('a suspended seller', async () => {
    expect(await page(product(), { suspended_at: '2026-12-10T00:00:00Z' })).toBeNull()
    expect(await page(product(), { inform_status: 'suspended' })).toBeNull()
  })

  it('a paused or sold-out item still shows as unavailable', async () => {
    expect(await page(product())).toMatchObject({ kind: 'unavailable', name: 'Candle' })
  })
})

// ─── M12 ─────────────────────────────────────────────────────────────────────

describe('loadCartCatalog reads in chunks (M12)', () => {
  it(`sends no .in() list longer than ${IN_CHUNK}`, async () => {
    const ids = Array.from({ length: 400 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`)
    const fake = fakeService({
      answer: (q) => {
        if (q.table === 'product_variants') {
          const chunk = q.filters.find((f) => f[0] === 'in')![2] as string[]
          return {
            data: chunk.map((id) => ({ id, product_id: `p-${id.slice(-3)}`, price_cents: 100, stock_mode: 'unlimited', quantity: 0, is_active: true })),
          }
        }
        return { data: [] }
      },
    })
    await loadCartCatalog(fake.client as never, ids)
    const lists = fake.queries.flatMap((q) => q.filters.filter((f) => f[0] === 'in').map((f) => (f[2] as string[]).length))
    expect(Math.max(...lists)).toBeLessThanOrEqual(IN_CHUNK)
    const variantReads = fake.queries.filter((q) => q.table === 'product_variants')
    expect(variantReads).toHaveLength(3)
    expect(variantReads.flatMap((q) => q.filters.find((f) => f[0] === 'in')![2] as string[])).toHaveLength(400)
  })
})

// ─── Brand links ─────────────────────────────────────────────────────────────

describe('brand website link', () => {
  it('takes https only', () => {
    expect(ownerBrandSchema.safeParse({ website_url: 'https://brand.example' }).success).toBe(true)
    expect(ownerBrandSchema.safeParse({ website_url: 'http://brand.example' }).success).toBe(false)
    expect(ownerBrandSchema.safeParse({ website_url: '' }).success).toBe(true)
  })
})
