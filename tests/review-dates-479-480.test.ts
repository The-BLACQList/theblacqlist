// Tickets 479 + 480 (founder, 23 Dec 2026). 479: a review keeps the date it was
// written, and approving it again never moves the date it first went live.
// 480: no lettered disc on the review card; "Response from the Owner".

import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => {
  const state = {
    review: null as Record<string, unknown> | null,
    updates: [] as { table: string; data: Record<string, unknown> }[],
  }
  function builder(table: string) {
    const b: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'is', 'in']) b[m] = () => b
    b.update = (data: Record<string, unknown>) => {
      state.updates.push({ table, data })
      return b
    }
    b.maybeSingle = async () => ({ data: table === 'reviews' ? state.review : null, error: null })
    b.then = (resolve: (v: { error: null }) => unknown) => Promise.resolve({ error: null }).then(resolve)
    return b
  }
  return { state, client: { from: vi.fn((t: string) => builder(t)) } }
})

async function moderate(decision: 'published' | 'rejected', review: Record<string, unknown>) {
  vi.resetModules()
  vi.doMock('next/server', () => ({ after: vi.fn() }))
  vi.doMock('next/cache', () => ({ revalidatePath: vi.fn() }))
  vi.doMock('@/lib/supabase/server', () => ({ createServiceClient: () => h.client }))
  vi.doMock('@/lib/admin/guard', () => ({
    getAdminSession: async () => ({ user: { id: 'admin-1' } }),
    writeAuditLog: vi.fn(async () => {}),
  }))
  vi.doMock('@/lib/services/trust/certification', () => ({
    maybePromoteToCertified: async () => ({ promoted: false }),
  }))
  vi.doMock('@/lib/email/reviewNotices', () => ({ sendNewReviewEmail: vi.fn() }))
  h.state.updates = []
  h.state.review = {
    id: 'rev-1',
    listing_id: 'lst-1',
    listings: { slug: 'mamas-kitchen', entity_type: 'business', cities: { slug: 'atlanta' } },
    ...review,
  }
  const { moderateReviewAction } = await import('@/lib/actions/admin/moderateReview')
  const fd = new FormData()
  fd.set('review_id', 'rev-1')
  fd.set('decision', decision)
  await moderateReviewAction(null, fd)
  return h.state.updates.find((u) => u.table === 'reviews')!.data
}

describe('479: approving a review', () => {
  it('a first approval sets published_at to now', async () => {
    const before = Date.now()
    const write = await moderate('published', { status: 'intake', published_at: null })
    expect(Date.parse(write.published_at as string)).toBeGreaterThanOrEqual(before)
  })

  it('approving again keeps the date it first went live', async () => {
    const first = '2026-11-02T15:00:00.000Z'
    const write = await moderate('published', { status: 'rejected', published_at: first })
    expect(write.published_at).toBe(first)
    expect(write.reviewed_at).not.toBe(first)
  })

  it('rejecting does not touch published_at', async () => {
    const write = await moderate('rejected', { status: 'intake', published_at: null })
    expect(write).not.toHaveProperty('published_at')
  })
})

describe('479: the page shows the written date', () => {
  it('the listing query reads created_at and lists newest written first', () => {
    const src = readFileSync('lib/listings/entityPage.ts', 'utf8')
    expect(src).toMatch(/'id, rating, title, body, created_at, published_at,/)
    expect(src).toMatch(/\.order\('created_at', \{ ascending: false \}\)\s*\.limit\(10\)/)
  })

  it('both review layouts date a review by created_at first', () => {
    expect(readFileSync('components/entity-page/EntityReviewsSection.tsx', 'utf8')).toContain(
      'review.created_at ?? review.published_at'
    )
    expect(readFileSync('components/entity-page/chapters/model.ts', 'utf8')).toContain(
      'r.created_at ?? r.published_at'
    )
  })
})

describe('479: sample reviews are dated in order', () => {
  it('each seeded review is written before it goes live, and before the owner replies', async () => {
    const { buildSeedPlans } = await import('../scripts/lib/example-seed-plan')
    const reviews = buildSeedPlans(new Date('2026-12-23T12:00:00Z')).flatMap((p) => p.reviews)
    expect(reviews.length).toBeGreaterThan(0)
    for (const r of reviews) {
      expect(r.created_at).toBeTruthy()
      expect(Date.parse(r.created_at!)).toBeLessThanOrEqual(Date.parse(r.published_at!))
      if (r.owner_responded_at) {
        expect(Date.parse(r.created_at!)).toBeLessThan(Date.parse(r.owner_responded_at))
      }
    }
  })
})

describe('480: review card tidy', () => {
  const src = readFileSync('components/entity-page/EntityReviewsSection.tsx', 'utf8')
  it('has no lettered disc', () => {
    expect(src).not.toMatch(/charAt\(0\)\.toUpperCase\(\)/)
    expect(src).not.toMatch(/size-7 rounded-full bg-deep-bg/)
  })
  it('labels the reply in Title Case, "from" lowercase, in both layouts', () => {
    const chapters = readFileSync('components/entity-page/chapters/parts.tsx', 'utf8')
    for (const s of [src, chapters]) {
      expect(s).toContain('Response from the Owner')
      expect(s).not.toMatch(/Response from the owner|Response From the Owner/)
    }
  })
})
