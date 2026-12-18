/**
 * Ticket 397: runs the import's fill pass. Server only.
 *
 * Same order as the other generations in provider.ts: kill switch, caps (fail
 * closed), provider, monthly ceiling, audit row first (`pending`, then
 * `completed` or `failed` with a fixed code), redaction (fail closed), the
 * prompt length bound, the call, the parse. Differences:
 *
 * - No suggestion row and no plan allowance. The rows go back to the import's
 *   review sheet, and nothing is saved until the owner picks them. Every plan
 *   gets it (founder pick 2026-12-18); writing help in the editor stays paid.
 * - The cap is per owner, per rolling day: the import's own read limit (five an
 *   hour) already bounds it, and this holds the paid side to a few a day.
 * - It never fails the import. Every refusal returns null and the caller keeps
 *   the tagged findings and the rules-only button.
 *
 * Nothing here logs prompt or response text.
 */

import * as Sentry from '@sentry/nextjs'
import { createServiceClient } from '@/lib/supabase/server'
import { SITE_FILL_AGENT, SITE_FILL_PROMPT_VERSION } from './agents'
import { callAnthropic, ProviderCallError, type TokenUsage } from './anthropic'
import { aiKillSwitchOn, fillTemplate, resolveProvider } from './provider'
import { PROMPT_TEMPLATES } from './prompts'
import { ownerNameTerms, rejectionCode, type PromptRedaction } from './sanitize'
import {
  buildSiteFillPromptVars,
  mockSiteFillResponse,
  parseSiteFill,
  SITE_FILL_JSON_SCHEMA,
  SITE_FILL_PROMPT_MAX,
  SITE_FILL_SYSTEM,
  type SiteFill,
  type SiteFillContext,
} from './siteFill'
import { withinMonthlyCeiling } from './spend'

/** Fill passes per owner per rolling 24 hours. */
export const SITE_FILL_PER_DAY = 10
/** The owner is waiting on the import; one try, then the rules-only rows. */
const SITE_FILL_TIMEOUT_MS = 20_000

export type SiteFillSkip =
  | 'kill_switch'
  | 'rate_limited'
  | 'paused'
  | 'no_text'
  | 'failed'
  | 'rejected'

export type SiteFillRunResult = { ok: true; fill: SiteFill } | { ok: false; skip: SiteFillSkip }

/** This owner's fill attempts in the last 24 hours. Fails closed with Infinity. */
export async function countSiteFillAttempts(ownerId: string): Promise<number> {
  try {
    const { count, error } = await createServiceClient()
      .from('ai_generation_requests')
      .select('id', { count: 'exact', head: true })
      .eq('agent_type', SITE_FILL_AGENT.agentType)
      .eq('created_by', ownerId)
      .gte('created_at', new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString())
    if (error || count === null) return Number.POSITIVE_INFINITY
    return count
  } catch {
    return Number.POSITIVE_INFINITY
  }
}

function tokenColumns(usage: TokenUsage | null): { request_tokens?: number; response_tokens?: number } {
  if (!usage) return {}
  return { request_tokens: usage.inputTokens, response_tokens: usage.outputTokens }
}

function skipped(skip: SiteFillSkip): SiteFillRunResult {
  // A breadcrumb, not an event: the import still works, and the code is all it carries.
  Sentry.addBreadcrumb({ category: 'site_import', message: `site_fill skipped: ${skip}`, level: 'info' })
  return { ok: false, skip }
}

/**
 * One fill pass for a signed-in owner. The caller has already proved
 * `ownerId` owns `listingId` (or that there is no page yet) and loaded the
 * owner's names; `ownerNames: null` means they could not be read, and nothing
 * is sent.
 */
export async function generateSiteFill(input: {
  listingId: string | null
  ownerId: string
  ownerNames: readonly string[] | null
  context: SiteFillContext
}): Promise<SiteFillRunResult> {
  const { listingId, ownerId, ownerNames, context } = input
  const agent = SITE_FILL_AGENT

  if (aiKillSwitchOn()) return skipped('kill_switch')
  if (!context.siteText.trim()) return skipped('no_text')
  if (ownerNames === null) return skipped('failed')
  if ((await countSiteFillAttempts(ownerId)) >= SITE_FILL_PER_DAY) return skipped('rate_limited')

  const { provider, model } = resolveProvider(agent)
  if (provider === 'anthropic' && !(await withinMonthlyCeiling())) return skipped('paused')
  const supabase = createServiceClient()

  const { data: requestRow, error: requestError } = await supabase
    .from('ai_generation_requests')
    .insert({
      listing_id: listingId,
      agent_type: agent.agentType,
      prompt_version: SITE_FILL_PROMPT_VERSION,
      model,
      provider,
      status: 'pending',
      created_by: ownerId,
    })
    .select('id')
    .single()
  if (requestError || !requestRow) return skipped('failed')
  const requestId = requestRow.id

  async function closeFailed(errorCode: string, usage: TokenUsage | null = null): Promise<void> {
    await supabase
      .from('ai_generation_requests')
      .update({ status: 'failed', error_message: errorCode, ...tokenColumns(usage) })
      .eq('id', requestId)
  }

  let prompt: string
  let mockRaw: string
  try {
    const redaction: PromptRedaction = { ownerNameTerms: ownerNameTerms(ownerNames, context.businessName) }
    const built = buildSiteFillPromptVars(context, redaction)
    prompt = fillTemplate(PROMPT_TEMPLATES[agent.templateKey], built.vars)
    mockRaw = mockSiteFillResponse(built.safeText, context.hasAbout, context.categories?.length ?? 0)
  } catch {
    await closeFailed('prompt_redaction_failed')
    return skipped('failed')
  }
  // The spend bound prices every fill at this length, so it is a hard limit.
  if (prompt.length > SITE_FILL_PROMPT_MAX) {
    await closeFailed('prompt_too_long')
    return skipped('failed')
  }

  let raw: string
  let usage: TokenUsage | null = null
  try {
    if (provider === 'mock') {
      raw = mockRaw
    } else {
      const result = await callAnthropic({
        model,
        prompt,
        maxOutputChars: agent.maxOutputChars,
        system: SITE_FILL_SYSTEM,
        timeoutMs: SITE_FILL_TIMEOUT_MS,
        maxRetries: 0,
        jsonSchema: SITE_FILL_JSON_SCHEMA as unknown as Record<string, unknown>,
      })
      raw = result.text
      usage = { inputTokens: result.inputTokens, outputTokens: result.outputTokens }
    }
  } catch (err) {
    await closeFailed(err instanceof ProviderCallError ? err.code : 'provider_error', err instanceof ProviderCallError ? err.usage : null)
    return skipped('failed')
  }

  const parsed = parseSiteFill(raw, context.hasAbout, context.categories ?? [])
  if (!parsed.ok) {
    await closeFailed(rejectionCode(parsed.reason), usage)
    return skipped('rejected')
  }

  await supabase
    .from('ai_generation_requests')
    .update({ status: 'completed', ...tokenColumns(usage) })
    .eq('id', requestId)
  return { ok: true, fill: parsed.fill }
}
