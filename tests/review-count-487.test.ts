// Ticket 487: Free owners can't reply to reviews, so their review count is what
// is new this week, not every review without a reply.

import { describe, expect, it, vi } from 'vitest'

import { fakeService } from './helpers/fakeService'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn(), createServiceClient: vi.fn() }))

import { countReviewsForOwner } from '@/lib/dashboard/homeData'

const NOW = new Date('2026-12-23T15:00:00Z')

async function run(canReply: boolean, error: { message: string } | null = null) {
  const fake = fakeService({ answer: () => ({ count: 2, error }) })
  const count = await countReviewsForOwner(fake.client as never, 'p1', canReply, NOW)
  return { count, q: fake.queries[0]! }
}

describe('countReviewsForOwner', () => {
  it('Free: published in the last 7 days, answered or not', async () => {
    const { count, q } = await run(false)
    expect(count).toBe(2)
    expect(q.table).toBe('reviews')
    expect(q.filters).toEqual([
      ['eq', 'listing_id', 'p1'],
      ['eq', 'status', 'published'],
      ['gte', 'published_at', '2026-12-16T15:00:00.000Z'],
      ['lt', 'published_at', '2026-12-23T15:00:00.000Z'],
    ])
  })

  it('Starter and up: every published review with no reply yet, whatever its age', async () => {
    const { q } = await run(true)
    expect(q.filters).toEqual([
      ['eq', 'listing_id', 'p1'],
      ['eq', 'status', 'published'],
      ['is', 'owner_response', null],
    ])
  })

  it('counts nothing on a failed read', async () => {
    expect((await run(false, { message: 'x' })).count).toBe(0)
    expect((await run(true, { message: 'x' })).count).toBe(0)
  })
})
