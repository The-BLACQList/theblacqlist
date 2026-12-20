'use server'

/**
 * Tell Us Your Day on the Saturday planner (ticket 414, founder 12-20).
 *
 * Checks, in order. Every "no" sends the member back to the plain Build My
 * Day, which the planner runs with the choices already on the page:
 *   1. the words are 1 to 300 characters after trimming
 *   2. FEATURE_ACCOUNT_REFRESH and FEATURE_SATURDAY_AI are on (read here, at
 *      request time)
 *   3. signed in
 *   4. the AI kill switch is off
 *   5. rate limit per member: 5 a minute, 20 a day (bucket 'ai_saturday')
 *   6. paid calls only: the monthly AI ceiling (withinMonthlyCeiling)
 *   7. paid calls only: Tell Us Your Day's own share, 20% of the monthly budget
 *
 * Mock mode (no key, no ceiling) skips 6 and 7 the way generate() does: it
 * costs nothing. It still writes the audit row, with provider 'mock'.
 *
 * The model only picks from the member's own planner places (by code, checked
 * against what was offered). The page builds the times with buildDay and
 * writes every word shown.
 *
 * Nothing the member typed is stored or logged. The audit row keeps the agent,
 * the model and the outcome code only. There is no console call here on
 * purpose; please keep it that way.
 */

import { interestsKey, picksFor } from '@/lib/account/forYouReads'
import { loadSaturdayDay } from '@/lib/account/saturdayData'
import type { DayLength, TravelMode } from '@/lib/account/saturdayPlanner'
import { SATURDAY_AGENT, SATURDAY_PROMPT_VERSION } from '@/lib/ai/agents'
import { callAnthropic, ProviderCallError, type TokenUsage } from '@/lib/ai/anthropic'
import { stripLinks } from '@/lib/ai/guide'
import { aiKillSwitchOn, resolveProvider } from '@/lib/ai/provider'
import { sanitizeForPrompt } from '@/lib/ai/sanitize'
import {
  SATURDAY_AI_MAX_INPUT,
  SATURDAY_AI_PER_DAY,
  SATURDAY_AI_PER_MINUTE,
  SATURDAY_SYSTEM_PROMPT,
  buildSaturdayPrompt,
  mockSaturdayAnswer,
  parseSaturdayAnswer,
  tellUsYourDaySchema,
  withinSaturdayBudget,
} from '@/lib/ai/saturdayPlan'
import { countAgentAttemptsThisMonth, monthlyCallBudget, monthlyCeilingUsd, withinMonthlyCeiling } from '@/lib/ai/spend'
import { isFeatureEnabled } from '@/lib/env'
import { INTERESTS_METADATA_KEY, readSavedInterests } from '@/lib/onboarding/interests'
import { checkRateLimit } from '@/lib/security/rate-limit'
import { createClient, createServiceClient } from '@/lib/supabase/server'

export type TellUsYourDayResult =
  | {
      kind: 'plan'
      length: DayLength | null
      /** Minutes from midnight, 8 AM to 2 PM. */
      start: number | null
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

  // 2. Flags.
  if (!isFeatureEnabled('accountRefresh') || !isFeatureEnabled('saturdayAi')) return FALLBACK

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
      checkRateLimit({ bucket: 'ai_saturday', identifier: `min:${user.id}`, limit: SATURDAY_AI_PER_MINUTE, windowSeconds: 60 }),
      checkRateLimit({ bucket: 'ai_saturday', identifier: `day:${user.id}`, limit: SATURDAY_AI_PER_DAY, windowSeconds: 86_400 }),
    ])
    if (!minuteOk || !dayOk) return FALLBACK

    // 6. and 7. Paid calls only.
    const { provider, model } = resolveProvider(SATURDAY_AGENT)
    if (provider === 'anthropic') {
      if (!(await withinMonthlyCeiling())) return FALLBACK
      const ceiling = monthlyCeilingUsd()
      if (ceiling === null) return FALLBACK
      const used = await countAgentAttemptsThisMonth(SATURDAY_AGENT.agentType)
      if (!withinSaturdayBudget(used, monthlyCallBudget(ceiling))) return FALLBACK
    }

    // Emails, phone numbers, street addresses and links never reach the model.
    let words: string
    try {
      words = stripLinks(sanitizeForPrompt(parsed.data.text, SATURDAY_AI_MAX_INPUT))
    } catch {
      return FALLBACK
    }
    if (!words.trim()) return FALLBACK

    // The same places the page offers: saves, this week's picks, nearby, events.
    const interests = readSavedInterests(user.user_metadata?.[INTERESTS_METADATA_KEY], 10).map((i) => i.slug)
    const picks = await picksFor(supabase, user.id, interestsKey(interests)).catch(() => ({ cover: null, more: [] }))
    const day = await loadSaturdayDay(supabase, user.id, { cover: picks.cover ?? null, more: picks.more ?? [] })
    if (!day) return FALLBACK
    const built = buildSaturdayPrompt(words, day.pool, day.origin)
    if (!built) return FALLBACK

    const service = createServiceClient()
    const { data: row, error: rowError } = await service
      .from('ai_generation_requests')
      .insert({
        listing_id: null,
        agent_type: SATURDAY_AGENT.agentType,
        prompt_version: SATURDAY_PROMPT_VERSION,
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
        answer = mockSaturdayAnswer(words, built.offered, day.pool)
      } else {
        const result = await callAnthropic({
          model,
          prompt: built.prompt,
          maxOutputChars: SATURDAY_AGENT.maxOutputChars,
          system: SATURDAY_SYSTEM_PROMPT,
        })
        answer = result.text
        usage = { inputTokens: result.inputTokens, outputTokens: result.outputTokens }
      }
    } catch (err) {
      await close(err instanceof ProviderCallError ? err.code : 'provider_error', err instanceof ProviderCallError ? err.usage : null)
      return FALLBACK
    }

    const checked = parseSaturdayAnswer(answer, built.offered, SATURDAY_AGENT.maxOutputChars)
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
