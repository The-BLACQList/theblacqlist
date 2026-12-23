'use server'

/**
 * Tell Us Your Day on Plan Your Day (ticket 414, founder 12-20).
 *
 * Checks, in order. Every "no" sends the member back to the plain Build My
 * Day, which the planner runs with the choices already on the page:
 *   1. the words are 1 to 300 characters after trimming, and the day is a
 *      date with a From, an Until after it and up to 4 Busy times
 *   2. FEATURE_ACCOUNT_REFRESH and FEATURE_PLAN_AI are on (read here, at
 *      request time)
 *   3. signed in
 *   4. the AI kill switch is off
 *   5. rate limit per member: 5 a minute, 20 a day (bucket 'ai_plan_day')
 *   6. paid calls only: the monthly AI ceiling (withinMonthlyCeiling)
 *   7. paid calls only: Tell Us Your Day's own share, 20% of the monthly budget
 *
 * Mock mode (no key, no ceiling) skips 6 and 7 the way generate() does: it
 * costs nothing. It still writes the audit row, with provider 'mock'.
 *
 * The model only picks from the member's own planner places for that date (by
 * code, checked against what was offered). The day reaches it as clock times
 * only: Busy is only ever "Busy". The page builds the times with buildDay and
 * writes every word shown.
 *
 * Nothing the member typed is stored or logged. The audit row keeps the agent,
 * the model and the outcome code only. There is no console call here on
 * purpose; please keep it that way.
 */

import { cookies } from 'next/headers'
import { interestsKey, picksFor } from '@/lib/account/forYouReads'
import { loadPlanDay } from '@/lib/account/dayPlanData'
import { PLAN_NEAR_COOKIE, readPlanNear } from '@/lib/account/planNear'
import { fromHHMM, fromUntil, type TravelMode } from '@/lib/account/dayPlanner'
import { PLAN_AGENT, PLAN_PROMPT_VERSION } from '@/lib/ai/agents'
import { callAnthropic, ProviderCallError, type TokenUsage } from '@/lib/ai/anthropic'
import { stripLinks } from '@/lib/ai/guide'
import { aiKillSwitchOn, resolveProvider } from '@/lib/ai/provider'
import { sanitizeForPrompt } from '@/lib/ai/sanitize'
import {
  PLAN_AI_MAX_INPUT,
  PLAN_AI_PER_DAY,
  PLAN_AI_PER_MINUTE,
  PLAN_SYSTEM_PROMPT,
  buildPlanPrompt,
  mockPlanAnswer,
  parsePlanAnswer,
  tellUsYourDaySchema,
  withinPlanBudget,
} from '@/lib/ai/dayPlan'
import { countAgentAttemptsThisMonth, monthlyCallBudget, monthlyCeilingUsd, withinMonthlyCeiling } from '@/lib/ai/spend'
import { isFeatureEnabled } from '@/lib/env'
import { ALL_INTERESTS, INTERESTS_METADATA_KEY, readSavedInterests } from '@/lib/onboarding/interests'
import { checkRateLimit } from '@/lib/security/rate-limit'
import { createClient, createServiceClient } from '@/lib/supabase/server'

export type TellUsYourDayResult =
  | {
      kind: 'plan'
      /** From, in minutes from midnight, only when the member said when. */
      start: number | null
      /** Until (1440 is Midnight), only when the member said. */
      until: number | null
      mode: TravelMode | null
      /** Planner place ids to use first, best first. */
      prefer: string[]
    }
  /** Build the day the plain way. `sign_in` asks the member to sign in again. */
  | { kind: 'fallback'; reason: 'sign_in' | 'unavailable' }

const FALLBACK: TellUsYourDayResult = { kind: 'fallback', reason: 'unavailable' }

function tokenColumns(usage: TokenUsage | null): { request_tokens?: number; response_tokens?: number } {
  return usage ? { request_tokens: usage.inputTokens, response_tokens: usage.outputTokens } : {}
}

export async function tellUsYourDayAction(input: unknown): Promise<TellUsYourDayResult> {
  // 1. Input.
  const parsed = tellUsYourDaySchema.safeParse(input)
  if (!parsed.success) return FALLBACK
  const start = fromHHMM(parsed.data.start)
  const until = fromUntil(parsed.data.until)
  if (start === null || until === null || until <= start) return FALLBACK
  const busy = parsed.data.busy.map((b) => ({ starts: fromHHMM(b.starts), ends: fromUntil(b.ends) }))
  if (busy.some((b) => b.starts === null || b.ends === null || b.ends <= b.starts)) return FALLBACK

  // 2. Flags.
  if (!isFeatureEnabled('accountRefresh') || !isFeatureEnabled('planAi')) return FALLBACK

  try {
    // 3. Signed in.
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return { kind: 'fallback', reason: 'sign_in' }

    // 4. Kill switch.
    if (aiKillSwitchOn()) return FALLBACK

    // 5. Rate limit per member. Both windows are charged on every ask.
    const [minuteOk, dayOk] = await Promise.all([
      checkRateLimit({ bucket: 'ai_plan_day', identifier: `min:${user.id}`, limit: PLAN_AI_PER_MINUTE, windowSeconds: 60 }),
      checkRateLimit({ bucket: 'ai_plan_day', identifier: `day:${user.id}`, limit: PLAN_AI_PER_DAY, windowSeconds: 86_400 }),
    ])
    if (!minuteOk || !dayOk) return FALLBACK

    // 6. and 7. Paid calls only.
    const { provider, model } = resolveProvider(PLAN_AGENT)
    if (provider === 'anthropic') {
      if (!(await withinMonthlyCeiling())) return FALLBACK
      const ceiling = monthlyCeilingUsd()
      if (ceiling === null) return FALLBACK
      const used = await countAgentAttemptsThisMonth(PLAN_AGENT.agentType)
      if (!withinPlanBudget(used, monthlyCallBudget(ceiling))) return FALLBACK
    }

    // Emails, phone numbers, street addresses and links never reach the model.
    let words: string
    try {
      words = stripLinks(sanitizeForPrompt(parsed.data.text, PLAN_AI_MAX_INPUT))
    } catch {
      return FALLBACK
    }
    if (!words.trim()) return FALLBACK

    // The same places the page offers for that date: saves, this week's picks, nearby, events.
    const interests = readSavedInterests(user.user_metadata?.[INTERESTS_METADATA_KEY], ALL_INTERESTS.length).map((i) => i.slug)
    const picks = await picksFor(supabase, user.id, interestsKey(interests)).catch(() => ({ cover: null, more: [] }))
    // The same start as the page: where they are, when this browser shared it. The AI only sees miles.
    const near = readPlanNear((await cookies()).get(PLAN_NEAR_COOKIE)?.value)
    const day = await loadPlanDay(supabase, user.id, { date: parsed.data.date, cover: picks.cover ?? null, more: picks.more ?? [], near })
    // A date outside Today..+30 falls back to another day in loadPlanDay: refuse rather than plan the wrong one.
    if (!day || day.date !== parsed.data.date) return FALLBACK
    const built = buildPlanPrompt(words, day.pool, day.origin, {
      date: day.date,
      start,
      until,
      busy: busy.map((b) => ({ starts: b.starts!, ends: b.ends! })),
    })
    if (!built) return FALLBACK

    const service = createServiceClient()
    const { data: row, error: rowError } = await service
      .from('ai_generation_requests')
      .insert({
        listing_id: null,
        agent_type: PLAN_AGENT.agentType,
        prompt_version: PLAN_PROMPT_VERSION,
        model,
        provider,
        status: 'pending',
        created_by: null,
      })
      .select('id')
      .single()
    if (rowError || !row) return FALLBACK
    const requestId = row.id

    async function close(errorCode: string | null, usage: TokenUsage | null = null): Promise<void> {
      await service
        .from('ai_generation_requests')
        .update(
          errorCode
            ? { status: 'failed', error_message: errorCode, ...tokenColumns(usage) }
            : { status: 'completed', ...tokenColumns(usage) }
        )
        .eq('id', requestId)
    }

    let answer: string
    let usage: TokenUsage | null = null
    try {
      if (provider === 'mock') {
        answer = mockPlanAnswer(words, built.offered, day.pool)
      } else {
        const result = await callAnthropic({
          model,
          prompt: built.prompt,
          maxOutputChars: PLAN_AGENT.maxOutputChars,
          system: PLAN_SYSTEM_PROMPT,
        })
        answer = result.text
        usage = { inputTokens: result.inputTokens, outputTokens: result.outputTokens }
      }
    } catch (err) {
      await close(err instanceof ProviderCallError ? err.code : 'provider_error', err instanceof ProviderCallError ? err.usage : null)
      return FALLBACK
    }

    const checked = parsePlanAnswer(answer, built.offered, PLAN_AGENT.maxOutputChars)
    if (!checked.ok) {
      await close(`output_rejected:${checked.reason}`, usage)
      return FALLBACK
    }
    await close(null, usage)
    return { kind: 'plan', ...checked.plan }
  } catch {
    // A database outage. Deliberately drops the error: it could carry the words.
    return FALLBACK
  }
}
