// =============================================================================
// Ticket 303: a restricted or banned account can't post
// =============================================================================
// Every write path a person posts through asks assertCanPost right after the
// sign-in check. Here the standing check says "can't post" and each action
// must stop with that message before it writes anything. The database's own
// backstop (restrictive policies, the listings trigger) is pinned in
// tests/migrations/account-standing.test.ts.

import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  assertCanPost: vi.fn(),
  serviceFrom: vi.fn(),
  userFrom: vi.fn(),
  rateLimit: vi.fn(async () => true),
}))

vi.mock('@/lib/account/standing', () => ({ assertCanPost: h.assertCanPost }))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'u-restricted', email: 'r@example.com' } } }) },
    from: h.userFrom,
  }),
  createServiceClient: () => ({ from: h.serviceFrom, rpc: vi.fn() }),
}))
vi.mock('@/lib/security/rate-limit', () => ({ checkRateLimit: h.rateLimit }))
vi.mock('@/lib/security/turnstile', () => ({
  TURNSTILE_ERROR: 'captcha',
  verifyTurnstileFormData: vi.fn(async () => true),
}))
vi.mock('@/lib/env', async (orig) => ({
  ...(await orig<typeof import('@/lib/env')>()),
  isFeatureEnabled: () => true,
}))
vi.mock('@/lib/email/resend', () => ({ sendEmail: vi.fn(async () => {}) }))
vi.mock('@/lib/analytics/server', () => ({ trackServerEvent: vi.fn(async () => {}) }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))

import { ACCOUNT_CANT_POST_ERROR } from '@/lib/account/standingRules'
import { createReviewAction } from '@/lib/actions/reviews/createReview'
import { createClaimAction } from '@/lib/actions/claims/createClaim'
import { createListingAction } from '@/lib/actions/listings/createListing'
import { sendMessageAction } from '@/lib/actions/messaging/sendMessage'
import { startConversationAction } from '@/lib/actions/messaging/startConversation'

function form(fields: Record<string, string> = {}): FormData {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) fd.set(k, v)
  return fd
}

beforeEach(() => {
  vi.clearAllMocks()
  h.assertCanPost.mockResolvedValue(ACCOUNT_CANT_POST_ERROR)
})

describe('a restricted account is stopped before any write', () => {
  const cases: Array<[string, () => Promise<unknown>]> = [
    ['createReviewAction', () => createReviewAction(null, form({ listing_id: 'x', rating: '5' }))],
    ['createClaimAction', () => createClaimAction(null, form({ listing_id: 'x' }))],
    ['createListingAction', () => createListingAction(null, form({ entity_type: 'business', name: 'Shop' }))],
    ['sendMessageAction', () => sendMessageAction(null, form({ conversation_id: 'x', body: 'hi' }))],
    ['startConversationAction', () => startConversationAction(null, form({ listing_id: 'x', body: 'hi' }))],
  ]

  for (const [name, run] of cases) {
    it(`${name} returns the can't-post message`, async () => {
      expect(await run()).toEqual({ error: ACCOUNT_CANT_POST_ERROR })
      expect(h.assertCanPost).toHaveBeenCalledWith('u-restricted')
      expect(h.serviceFrom).not.toHaveBeenCalled()
      expect(h.userFrom).not.toHaveBeenCalled()
      expect(h.rateLimit).not.toHaveBeenCalled()
    })
  }
})
