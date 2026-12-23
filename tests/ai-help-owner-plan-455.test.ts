// Ticket 455: AI help on an event or a job follows its owner's plan. Each is a
// listing at `tier: 'free'` that no plan is copied onto, so a Growth owner was
// told "AI help comes with Starter".

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

type Plan = { ok: true; value: string } | { ok: false; error: string }
const h = vi.hoisted(() => ({
  plan: { ok: true, value: 'growth' } as Plan,
  listing: null as Record<string, unknown> | null,
  aiOn: true,
  generate: vi.fn(),
  allowance: vi.fn(),
}))

vi.mock('server-only', () => ({}))
vi.mock('@/lib/stripe/jobPostings', () => ({ ownerPlanTier: vi.fn(async () => h.plan) }))
vi.mock('@/lib/env', async (orig) => ({
  ...(await orig<typeof import('@/lib/env')>()),
  isFeatureEnabled: (f: string) => (f === 'aiBeta' ? h.aiOn : false),
}))
vi.mock('@/lib/marketplace/entitlements', () => ({ growthIsOpen: async () => true }))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => {
    const q: Record<string, unknown> = {}
    for (const m of ['from', 'select', 'eq', 'is']) q[m] = () => q
    q.maybeSingle = async () => ({ data: h.listing, error: null })
    return q
  },
}))
vi.mock('@/lib/ai/context', () => ({ loadGenerateContext: async () => ({ listingName: 'Fair' }) }))
vi.mock('@/lib/ai/ownerName', () => ({ loadOwnerNames: async () => ({ ok: true, names: [] }) }))
vi.mock('@/lib/ai/allowance', () => ({ getWritingAllowance: h.allowance }))
vi.mock('@/lib/ai/provider', () => ({ RATE_LIMIT_PER_LISTING_24H: 10, generate: h.generate }))

import { helpTier } from '@/lib/ai/helpTier'
import { ownerItemHelp } from '@/lib/ai/itemHelpServer'
import { requestSuggestion } from '@/lib/ai/requestSuggestion'
import { ownerPlanTier } from '@/lib/stripe/jobPostings'

const page = (entity_type: string, tier = 'free') => ({ entity_type, tier })
const EVENT_ITEM = { kind: 'event', name: 'Fair', when: '', where: '', notes: '' }
const JOB_ITEM = { kind: 'job', title: 'Barber', employmentType: '', workplaceType: '', pay: '', notes: '' }

beforeEach(() => {
  h.plan = { ok: true, value: 'growth' }
  h.aiOn = true
  h.listing = { id: 'e1', ...page('event') }
  vi.mocked(ownerPlanTier).mockClear()
  h.generate.mockReset().mockResolvedValue({ ok: true, suggestionId: 's1', text: 'Hi', provider: 'mock' })
  h.allowance.mockReset().mockResolvedValue({ state: 'ready', left: 49 })
})

describe('whose plan', () => {
  it('events and jobs follow the owner; every other page its own', async () => {
    expect(await helpTier({}, 'u1', page('event'))).toEqual({ ok: true, value: 'growth' })
    expect(await helpTier({}, 'u1', page('job'))).toEqual({ ok: true, value: 'growth' })
    expect(ownerPlanTier).toHaveBeenCalledTimes(2)
    for (const type of ['business', 'creative', 'service_provider', 'vendor'])
      expect(await helpTier({}, 'u1', page(type, 'starter'))).toEqual({ ok: true, value: 'starter' })
    expect(ownerPlanTier).toHaveBeenCalledTimes(2)
  })
})

describe('what the editor shows', () => {
  const event = () => ownerItemHelp({}, 'u1', page('event'), 'event_description')
  const job = () => ownerItemHelp({}, 'u1', page('job'), 'job_description')

  it('turns help on for Growth and Premium owners', async () => {
    for (const value of ['growth', 'premium']) {
      h.plan = { ok: true, value }
      expect(await event()).toEqual({ state: 'on' })
      expect(await job()).toEqual({ state: 'on' })
    }
  })

  it('names Growth to a Starter owner, not the plan they already have', async () => {
    h.plan = { ok: true, value: 'starter' }
    expect(await event()).toEqual({ state: 'locked', plan: 'Growth' })
    expect(await job()).toEqual({ state: 'locked', plan: 'Growth' })
  })

  it('shows nothing when the plan cannot be read, or AI is off', async () => {
    h.plan = { ok: false, error: 'timeout' }
    expect(await event()).toBeNull()
    h.plan = { ok: true, value: 'growth' }
    h.aiOn = false
    vi.mocked(ownerPlanTier).mockClear()
    expect(await event()).toBeNull()
    expect(ownerPlanTier).not.toHaveBeenCalled()
  })

  it('is what both editors ask for', () => {
    const src = readFileSync(
      join(process.cwd(), 'app/dashboard/pages/[entityId]/edit/page.tsx'),
      'utf8'
    )
    for (const agent of ['event_description', 'job_description'])
      expect(src).toContain(`ownerItemHelp(supabase, owner.user.id, listing, '${agent}')`)
  })
})

describe('what the server allows', () => {
  const ask = (agentType: string, item: unknown) =>
    requestSuggestion('u1', { listingId: 'e1', agentType, item })

  it('writes for a Growth owner’s event and job, on the Growth allowance', async () => {
    expect(await ask('event_description', EVENT_ITEM)).toMatchObject({ success: true })
    h.listing = { id: 'e1', ...page('job') }
    expect(await ask('job_description', JOB_ITEM)).toMatchObject({ success: true })
    for (const [args] of h.generate.mock.calls) expect(args.monthlyQuota).toBe(50)
    expect(h.allowance).toHaveBeenCalledWith('e1', 'growth')
  })

  it('still refuses Free and Starter owners', async () => {
    for (const value of ['free', 'starter']) {
      h.plan = { ok: true, value }
      expect(await ask('event_description', EVENT_ITEM)).toMatchObject({ code: 'locked' })
    }
    expect(h.generate).not.toHaveBeenCalled()
  })

  it('does not lend a business page the owner’s other plan', async () => {
    h.listing = { id: 'b1', ...page('business', 'free') }
    expect(await ask('listing_description', undefined)).toMatchObject({ code: 'locked' })
    expect(ownerPlanTier).not.toHaveBeenCalled()
  })

  it('says try again when the plan cannot be read, never "comes with Starter"', async () => {
    h.plan = { ok: false, error: 'timeout' }
    expect(await ask('event_description', EVENT_ITEM)).toEqual({
      error: "Couldn't write a suggestion right now. Try again.",
      code: 'failed',
    })
    expect(h.generate).not.toHaveBeenCalled()
  })
})
