// Shop sweep, abuse and privacy (PR 2): a deleted digital file stays in
// storage while a paid order can still download it (M11), cta-click is rate
// limited and takes only a real https URL, and a seller can't store photos
// in a dispute their shop has no part in.

import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeService, type FakeQuery } from './helpers/fakeService'

const h = vi.hoisted(() => ({
  service: null as unknown,
  removed: [] as string[][],
  rateOk: true,
  tracked: [] as unknown[],
  storeCasePhotos: vi.fn(async () => ({ ok: true as const, paths: ['cases/o1/a.jpg'] })),
  saveDisputeNote: vi.fn(async () => ({ ok: true as const })),
}))

vi.mock('@/lib/supabase/server', () => ({
  createServiceClient: () => h.service,
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: null } }) } }),
}))
vi.mock('@/lib/marketplace/productImages', () => ({ ownedProduct: async () => true }))
vi.mock('@/lib/security/rate-limit', () => ({
  checkRateLimit: async () => h.rateOk,
  getClientIp: () => '203.0.113.9',
}))
vi.mock('@/lib/analytics/server', () => ({ trackServerEvent: (e: unknown) => h.tracked.push(e) }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/marketplace/orders/owned', async (orig) => ({
  ...(await orig<typeof import('@/lib/marketplace/orders/owned')>()),
  signedInUserId: async () => 'seller-1',
  ownsListing: async () => true,
}))
vi.mock('@/lib/marketplace/orders/casePhotos', () => ({
  photoFiles: () => [],
  storeCasePhotos: h.storeCasePhotos,
  removeCasePhotos: vi.fn(),
}))
vi.mock('@/lib/marketplace/orders/disputes', () => ({ saveDisputeNote: h.saveDisputeNote }))

import { deleteProductFile } from '@/lib/marketplace/productFiles'
import { POST as ctaClick } from '@/app/api/marketplace/cta-click/route'
import { disputeNoteAction } from '@/lib/actions/marketplace/buyerProtection'

const FILE = '11111111-1111-4111-8111-111111111111'
const DISPUTE = '22222222-2222-4222-8222-222222222222'
const LISTING = '33333333-3333-4333-8333-333333333333'

function withStorage(answer: (q: FakeQuery) => { data?: unknown; error?: { code?: string } | null } | undefined) {
  const fake = fakeService({ answer })
  h.service = {
    ...fake.client,
    storage: {
      from: () => ({
        remove: async (paths: string[]) => {
          h.removed.push(paths)
          return { data: null, error: null }
        },
      }),
    },
  }
  return fake
}

beforeEach(() => {
  h.removed = []
  h.rateOk = true
  h.tracked = []
  vi.clearAllMocks()
})

describe('deleteProductFile (M11)', () => {
  const answer = (grants: { data?: unknown; error?: { code?: string } | null }) => (q: FakeQuery) => {
    if (q.table === 'product_files' && q.op === 'select') {
      return { data: { id: FILE, product_id: 'p1', storage_path: `products/p1/${FILE}.pdf` } }
    }
    if (q.table === 'download_grants') return grants
    return undefined
  }

  it('removes the stored file when no order can download it', async () => {
    const fake = withStorage(answer({ data: [] }))
    expect(await deleteProductFile({ userId: 'u1', fileId: FILE })).toEqual({ ok: true, productId: 'p1' })
    const grantRead = fake.queries.find((q) => q.table === 'download_grants')!
    expect(grantRead.filters).toContainEqual(['contains', 'files', [{ id: FILE }]])
    expect(h.removed).toEqual([[`products/p1/${FILE}.pdf`]])
  })

  it('keeps the stored file while a paid order can download it', async () => {
    const fake = withStorage(answer({ data: [{ id: 'g1' }] }))
    expect((await deleteProductFile({ userId: 'u1', fileId: FILE })).ok).toBe(true)
    expect(fake.queries.some((q) => q.table === 'product_files' && q.op === 'delete')).toBe(true)
    expect(h.removed).toEqual([])
  })

  it('keeps the stored file when the grants cannot be read', async () => {
    withStorage(answer({ error: { code: '57014' } }))
    expect((await deleteProductFile({ userId: 'u1', fileId: FILE })).ok).toBe(true)
    expect(h.removed).toEqual([])
  })
})

describe('POST /api/marketplace/cta-click', () => {
  const click = (destination_url: unknown) =>
    ctaClick(
      new NextRequest('http://localhost/api/marketplace/cta-click', {
        method: 'POST',
        body: JSON.stringify({ entity_type: 'product', entity_id: 'p1', destination_url }),
      })
    )

  it('records a real https link', async () => {
    expect((await click('https://shop.example/candle')).status).toBe(200)
    expect(h.tracked).toHaveLength(1)
  })

  it('answers 429 past the limit and records nothing', async () => {
    h.rateOk = false
    expect((await click('https://shop.example/candle')).status).toBe(429)
    expect(h.tracked).toHaveLength(0)
  })

  it('refuses a link that is not a real https URL, or is too long', async () => {
    for (const bad of ['https://', 'https:// x', 'http://shop.example', 'javascript:alert(1)', `https://a.example/${'x'.repeat(2100)}`, 42]) {
      expect((await click(bad)).status).toBe(400)
    }
    expect(h.tracked).toHaveLength(0)
  })
})

describe('disputeNoteAction', () => {
  const fd = () => {
    const f = new FormData()
    f.set('dispute_id', DISPUTE)
    f.set('listing_id', LISTING)
    f.set('note', 'Tracking shows delivered.')
    return f
  }
  const answer = (part: unknown) => (q: FakeQuery) => {
    if (q.table === 'order_disputes') return { data: { order_id: 'o1' } }
    if (q.table === 'seller_orders') return { data: part }
    return undefined
  }

  it('stores no photo when the shop has no part on the disputed order', async () => {
    withStorage(answer(null))
    expect(await disputeNoteAction(null, fd())).toEqual({ error: 'Dispute not found.' })
    expect(h.storeCasePhotos).not.toHaveBeenCalled()
    expect(h.saveDisputeNote).not.toHaveBeenCalled()
  })

  it('saves the note for a shop with a part on the order', async () => {
    const fake = withStorage(answer({ id: 'so1' }))
    expect(await disputeNoteAction(null, fd())).toMatchObject({ ok: true })
    const partRead = fake.queries.find((q) => q.table === 'seller_orders')!
    expect(partRead.filters).toEqual(
      expect.arrayContaining([
        ['eq', 'order_id', 'o1'],
        ['eq', 'listing_id', LISTING],
      ])
    )
    expect(h.storeCasePhotos).toHaveBeenCalled()
  })
})
