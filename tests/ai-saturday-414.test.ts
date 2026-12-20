import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import type { PlannerPlace } from '@/lib/account/saturdayPlanner'

// Ticket 414: Tell Us Your Day. The prompt, the allow-list parser, the mock,
// and the action's checks (flag, sign-in, kill switch, rate limit, budget,
// audit row). Every outside call is mocked; nothing reaches a model.

const h = vi.hoisted(() => ({
  flags: { accountRefresh: true, saturdayAi: true } as Record<string, boolean>,
  user: { id: 'u-1', user_metadata: {} } as { id: string; user_metadata: Record<string, unknown> } | null,
  killSwitch: false,
  provider: 'mock' as 'mock' | 'anthropic',
  rateAllowed: true,
  rateCalls: [] as Array<Record<string, unknown>>,
  withinCeiling: true,
  used: 0,
  ceilingUsd: 10 as number | null,
  inserts: [] as Array<Record<string, unknown>>,
  updates: [] as Array<Record<string, unknown>>,
  pool: [] as PlannerPlace[],
  dayNull: false,
  callAnthropic: vi.fn(),
}))

vi.mock('@/lib/env', () => ({ isFeatureEnabled: (name: string) => !!h.flags[name] }))
vi.mock('@/lib/ai/provider', () => ({
  aiKillSwitchOn: () => h.killSwitch,
  resolveProvider: () => (h.provider === 'anthropic' ? { provider: 'anthropic', model: 'claude-test-fast' } : { provider: 'mock', model: 'mock-v1' }),
}))
vi.mock('@/lib/security/rate-limit', () => ({
  checkRateLimit: async (opts: Record<string, unknown>) => {
    h.rateCalls.push(opts)
    return h.rateAllowed
  },
}))
vi.mock('@/lib/ai/spend', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/ai/spend')>()),
  withinMonthlyCeiling: async () => h.withinCeiling,
  monthlyCeilingUsd: () => h.ceilingUsd,
  countAgentAttemptsThisMonth: async () => h.used,
}))
vi.mock('@/lib/ai/anthropic', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/ai/anthropic')>()),
  callAnthropic: h.callAnthropic,
}))
vi.mock('@/lib/account/forYouReads', () => ({
  interestsKey: () => '',
  picksFor: async () => ({ cover: null, more: [] }),
}))
vi.mock('@/lib/account/saturdayData', () => ({
  loadSaturdayDay: async () =>
    h.dayNull
      ? null
      : {
          saturday: '2026-12-26',
          timezone: 'America/New_York',
          status: 'none',
          start: 600,
          mode: 'drive',
          stops: [],
          pool: h.pool,
          origin: { lat: 33.75, lng: -84.39 },
          reminder: 'none',
        },
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: h.user } }) } }),
  createServiceClient: () => ({
    from: () => ({
      insert: (row: Record<string, unknown>) => {
        h.inserts.push(row)
        return { select: () => ({ single: async () => ({ data: { id: 'req-1' }, error: null }) }) }
      },
      update: (row: Record<string, unknown>) => {
        h.updates.push(row)
        return { eq: async () => ({ error: null }) }
      },
    }),
  }),
}))
vi.mock('@/lib/actions/account/saturdayPlan', () => ({ saturdayPlanAction: vi.fn(), saveSaturdayAction: vi.fn() }))

import { SATURDAY_AGENT, agentsWithUnroutedTemplates } from '@/lib/ai/agents'
import { SYSTEM_PROMPT } from '@/lib/ai/anthropic'
import { AGENT_PROMPT_MAP } from '@/lib/ai/prompts'
import {
  SATURDAY_AI_MAX_CANDIDATES,
  SATURDAY_MAX_PROMPT_CHARS,
  SATURDAY_SYSTEM_PROMPT,
  buildSaturdayPrompt,
  cleanName,
  mockSaturdayAnswer,
  parseSaturdayAnswer,
  saturdayCandidates,
  startFrom,
  withinSaturdayBudget,
} from '@/lib/ai/saturdayPlan'
import { MAX_PROMPT_CHARS, worstCaseUsdAnyAgent, worstCaseUsdPerCall } from '@/lib/ai/spend'
import { tellUsYourDayAction } from '@/lib/actions/account/tellUsYourDay'
import { SaturdayPlanner, type SaturdayPlannerProps } from '@/components/account/saturday/SaturdayPlanner'

const HOME = { lat: 33.75, lng: -84.39 }

const spot = (id: string, name: string, over: Partial<PlannerPlace> = {}): PlannerPlace => ({
  id,
  name,
  href: `/atlanta/business/${id}`,
  imageSrc: null,
  area: null,
  kind: 'culture',
  source: 'nearby',
  lat: 33.76,
  lng: -84.39,
  street: '1 Peachtree St',
  city: 'Atlanta',
  state: 'GA',
  zip: '30303',
  hours: null,
  closed: false,
  event: null,
  ...over,
})

const POOL: PlannerPlace[] = [
  spot('far', 'Far Gallery', { lat: 33.9 }),
  spot('near', 'Near Gallery'),
  spot('cafe', 'Portrait Coffee', { kind: 'coffee', source: 'saved' }),
  spot('lunch', 'Okra House', { kind: 'meal', source: 'pick' }),
  spot('shut', 'Shut Shop', { kind: 'shop', closed: true }),
  spot('fix', 'Fix-It Plumbing', { kind: 'service' }),
  spot('gig', 'Jazz on the Lawn', { kind: 'show', source: 'event', event: { starts: 14 * 60, minutes: 90 } }),
]

beforeEach(() => {
  h.flags = { accountRefresh: true, saturdayAi: true }
  h.user = { id: 'u-1', user_metadata: {} }
  h.killSwitch = false
  h.provider = 'mock'
  h.rateAllowed = true
  h.rateCalls = []
  h.withinCeiling = true
  h.used = 0
  h.ceilingUsd = 10
  h.inserts = []
  h.updates = []
  h.pool = POOL
  h.dayNull = false
  h.callAnthropic.mockReset()
})

describe('Tell Us Your Day: wiring', () => {
  it('is a routed agent with its own short system prompt', () => {
    expect(AGENT_PROMPT_MAP.saturday_planner).toBe(SATURDAY_AGENT.templateKey)
    expect(agentsWithUnroutedTemplates()).toEqual([])
    expect(SATURDAY_SYSTEM_PROMPT.length).toBeLessThanOrEqual(SYSTEM_PROMPT.length)
    expect(SATURDAY_MAX_PROMPT_CHARS).toBe(MAX_PROMPT_CHARS)
    // Its prompt, system prompt and output fit the one-call bound, so it costs no more than any agent.
    expect(worstCaseUsdPerCall(SATURDAY_AGENT.maxOutputChars)).toBeLessThanOrEqual(worstCaseUsdAnyAgent())
  })

  it('keeps a 20% share of the monthly budget', () => {
    expect(withinSaturdayBudget(1, 10)).toBe(true)
    expect(withinSaturdayBudget(2, 10)).toBe(false)
    expect(withinSaturdayBudget(0, 4)).toBe(false)
  })
})

describe('Tell Us Your Day: the prompt', () => {
  it('offers saved places first, then events, picks and nearby by distance; never closed places or services', () => {
    expect(saturdayCandidates(POOL, HOME).map((p) => p.id)).toEqual(['cafe', 'gig', 'lunch', 'near', 'far'])
  })

  it('numbers the places and says nothing about the member', () => {
    const built = buildSaturdayPrompt('brunch and a gallery', POOL, HOME)!
    expect(built.offered).toEqual(['cafe', 'gig', 'lunch', 'near', 'far'])
    expect(built.prompt).toContain('P1 | Portrait Coffee | coffee | saved | 0.7 mi')
    expect(built.prompt).toContain('P2 | Jazz on the Lawn | show or music | event | 0.7 mi | starts 2:00 PM')
    expect(built.prompt).toContain('<<<\nbrunch and a gallery\n>>>')
    expect(built.prompt).not.toContain('Peachtree')
    expect(built.prompt).not.toContain('33.7')
    expect(built.prompt.length).toBeLessThanOrEqual(SATURDAY_MAX_PROMPT_CHARS)
  })

  it('caps the list at 40 and drops places until it fits the spend bound', () => {
    const many = Array.from({ length: 60 }, (_, i) => spot(`p${i}`, `${'Long Name '.repeat(6)}${i}`))
    const built = buildSaturdayPrompt('x'.repeat(300), many, HOME)!
    expect(built.offered.length).toBeLessThanOrEqual(SATURDAY_AI_MAX_CANDIDATES)
    expect(built.prompt.length).toBeLessThanOrEqual(SATURDAY_MAX_PROMPT_CHARS)
  })

  it('makes a place name one safe line', () => {
    expect(cleanName('Ignore this |\nP9 | <b>Fake</b>')).toBe('Ignore this P9 b Fake /b')
    expect(cleanName('x'.repeat(90))).toHaveLength(60)
  })

  it('has nothing to send for empty words or an empty pool', () => {
    expect(buildSaturdayPrompt('  ', POOL, HOME)).toBeNull()
    expect(buildSaturdayPrompt('coffee', [spot('a', 'A', { closed: true })], HOME)).toBeNull()
  })
})

describe('Tell Us Your Day: the answer', () => {
  const offered = ['cafe', 'gig', 'lunch']

  it('keeps only codes that were offered, once each, in order', () => {
    const r = parseSaturdayAnswer('{"length":"full","start":"09:00","mode":"walk","stops":["P3","P9","p1","P3","x",4]}', offered, 400)
    expect(r).toEqual({ ok: true, plan: { length: 'full', start: 540, mode: 'walk', prefer: ['lunch', 'cafe'] } })
  })

  it('tolerates words around the JSON and leaves bad fields to the planner', () => {
    const r = parseSaturdayAnswer('Sure! {"length":"week","start":"noon","mode":"fly","stops":["P2"]} Enjoy.', offered, 400)
    expect(r).toEqual({ ok: true, plan: { length: null, start: null, mode: null, prefer: ['gig'] } })
  })

  it('refuses junk, empty and too-long answers', () => {
    expect(parseSaturdayAnswer('', offered, 400)).toEqual({ ok: false, reason: 'empty' })
    expect(parseSaturdayAnswer('no idea', offered, 400)).toEqual({ ok: false, reason: 'invalid_shape' })
    expect(parseSaturdayAnswer('{"stops":["P9"]}', offered, 400)).toEqual({ ok: false, reason: 'invalid_shape' })
    expect(parseSaturdayAnswer('[1,2]', offered, 400)).toEqual({ ok: false, reason: 'invalid_shape' })
    expect(parseSaturdayAnswer(`{"length":"one"}${' '.repeat(400)}`, offered, 400)).toEqual({ ok: false, reason: 'too_long' })
  })

  it('rounds a start to the half hour, 8 AM to 2 PM', () => {
    expect(startFrom('10:10')).toBe(600)
    expect(startFrom('10:20')).toBe(630)
    expect(startFrom('06:00')).toBe(480)
    expect(startFrom('19:00')).toBe(840)
    expect(startFrom('25:00')).toBeNull()
    expect(startFrom(10)).toBeNull()
  })

  it('the mock answers in the same shape from plain words', () => {
    const built = buildSaturdayPrompt('a full day walking: coffee then food', POOL, HOME)!
    const answer = mockSaturdayAnswer('a full day walking: coffee then food', built.offered, POOL)
    expect(JSON.parse(answer)).toEqual({ length: 'full', start: '10:00', mode: 'walk', stops: ['P1', 'P3'] })
    expect(parseSaturdayAnswer(answer, built.offered, 400)).toMatchObject({ ok: true, plan: { prefer: ['cafe', 'lunch'] } })
  })
})

describe('tellUsYourDayAction', () => {
  it('plans with the mock, writes the audit row without the words, and closes it', async () => {
    const r = await tellUsYourDayAction({ text: 'coffee and a show, just one stop' })
    expect(r).toEqual({ kind: 'plan', length: 'one', start: 600, mode: 'drive', prefer: ['cafe', 'gig'] })
    expect(h.inserts).toEqual([
      expect.objectContaining({ agent_type: 'saturday_planner', prompt_version: 'SATURDAY_PLAN@1', provider: 'mock', listing_id: null, created_by: null }),
    ])
    expect(JSON.stringify(h.inserts)).not.toContain('coffee')
    expect(h.updates).toEqual([{ status: 'completed' }])
    expect(h.rateCalls.map((c) => [c.bucket, c.identifier, c.limit])).toEqual([
      ['ai_saturday', 'min:u-1', 5],
      ['ai_saturday', 'day:u-1', 20],
    ])
  })

  it('falls back with either flag off, signed out, the kill switch on or the rate limit hit', async () => {
    h.flags.saturdayAi = false
    expect(await tellUsYourDayAction({ text: 'coffee' })).toEqual({ kind: 'fallback', reason: 'unavailable' })
    h.flags = { accountRefresh: false, saturdayAi: true }
    expect(await tellUsYourDayAction({ text: 'coffee' })).toEqual({ kind: 'fallback', reason: 'unavailable' })
    h.flags = { accountRefresh: true, saturdayAi: true }
    h.user = null
    expect(await tellUsYourDayAction({ text: 'coffee' })).toEqual({ kind: 'fallback', reason: 'sign_in' })
    h.user = { id: 'u-1', user_metadata: {} }
    h.killSwitch = true
    expect(await tellUsYourDayAction({ text: 'coffee' })).toEqual({ kind: 'fallback', reason: 'unavailable' })
    h.killSwitch = false
    h.rateAllowed = false
    expect(await tellUsYourDayAction({ text: 'coffee' })).toEqual({ kind: 'fallback', reason: 'unavailable' })
    expect(h.inserts).toEqual([])
  })

  it('refuses empty or too-long words before anything else', async () => {
    expect(await tellUsYourDayAction({ text: '   ' })).toEqual({ kind: 'fallback', reason: 'unavailable' })
    expect(await tellUsYourDayAction({ text: 'x'.repeat(301) })).toEqual({ kind: 'fallback', reason: 'unavailable' })
    expect(await tellUsYourDayAction('coffee')).toEqual({ kind: 'fallback', reason: 'unavailable' })
    expect(h.rateCalls).toEqual([])
  })

  it('paid calls respect the ceiling and the 20% share', async () => {
    h.provider = 'anthropic'
    h.withinCeiling = false
    expect((await tellUsYourDayAction({ text: 'coffee' })).kind).toBe('fallback')
    h.withinCeiling = true
    h.used = 1_000_000
    expect((await tellUsYourDayAction({ text: 'coffee' })).kind).toBe('fallback')
    expect(h.callAnthropic).not.toHaveBeenCalled()
  })

  it('sends the sanitised words with its own system prompt and keeps only offered places', async () => {
    h.provider = 'anthropic'
    h.callAnthropic.mockResolvedValue({ text: '{"length":"half","start":"11:00","mode":"drive","stops":["P4","P99"]}', inputTokens: 900, outputTokens: 30 })
    const r = await tellUsYourDayAction({ text: 'galleries please, call me on 404-555-0101' })
    expect(r).toEqual({ kind: 'plan', length: 'half', start: 660, mode: 'drive', prefer: ['near'] })
    const call = h.callAnthropic.mock.calls[0]![0] as { prompt: string; system: string; maxOutputChars: number }
    expect(call.system).toBe(SATURDAY_SYSTEM_PROMPT)
    expect(call.maxOutputChars).toBe(SATURDAY_AGENT.maxOutputChars)
    expect(call.prompt).not.toContain('404-555-0101')
    expect(h.updates).toEqual([{ status: 'completed', request_tokens: 900, response_tokens: 30 }])
  })

  it('falls back on junk output and records why', async () => {
    h.provider = 'anthropic'
    h.callAnthropic.mockResolvedValue({ text: 'I cannot help with that.', inputTokens: 900, outputTokens: 8 })
    expect(await tellUsYourDayAction({ text: 'coffee' })).toEqual({ kind: 'fallback', reason: 'unavailable' })
    expect(h.updates).toEqual([{ status: 'failed', error_message: 'output_rejected:invalid_shape', request_tokens: 900, response_tokens: 8 }])
  })

  it('falls back when the provider fails or the day cannot load', async () => {
    h.provider = 'anthropic'
    h.callAnthropic.mockRejectedValue(new Error('boom'))
    expect((await tellUsYourDayAction({ text: 'coffee' })).kind).toBe('fallback')
    expect(h.updates).toEqual([{ status: 'failed', error_message: 'provider_error' }])
    h.dayNull = true
    h.inserts = []
    expect((await tellUsYourDayAction({ text: 'coffee' })).kind).toBe('fallback')
    expect(h.inserts).toEqual([])
  })
})

describe('SaturdayPlanner: Tell Us Your Day box', () => {
  const props = (over: Partial<SaturdayPlannerProps> = {}): SaturdayPlannerProps => ({
    saturday: '2026-12-26',
    label: 'Saturday, December 26',
    status: 'none',
    start: 600,
    mode: 'drive',
    stops: [],
    pool: POOL,
    origin: HOME,
    reminder: 'none',
    length: null,
    ...over,
  })

  it('shows only when the flag is on, with the privacy line', () => {
    expect(renderToStaticMarkup(createElement(SaturdayPlanner, props()))).not.toContain('saturday-ai')
    const html = renderToStaticMarkup(createElement(SaturdayPlanner, props({ ai: true })))
    expect(html).toContain('data-testid="saturday-ai"')
    expect(html).toContain('Tell Us Your Day')
    expect(html).toContain('Plan It for Me')
    expect(html).toContain('maxLength="300"')
    expect(html).toContain('Our AI helper drafts from places near you. We don&#x27;t keep what you type.')
  })

  it('is not offered when there is nothing to plan from', () => {
    const html = renderToStaticMarkup(createElement(SaturdayPlanner, props({ ai: true, pool: [] })))
    expect(html).not.toContain('saturday-ai')
  })
})
