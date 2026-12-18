/**
 * The monthly spending ceiling. The last thing between an owner's click and a
 * paid model call.
 *
 * ── Why a count and not a sum ────────────────────────────────────────────────
 * `ai_generation_requests` has token columns, so summing real spend looks like
 * the obvious design. It undercounts in exactly the cases that matter: a call
 * that timed out after the provider started work, a crash between the call and
 * the audit update, a row still `pending`. Those rows have no token counts, and
 * each one may still be on the bill. So instead every paid attempt this month is
 * charged at the **worst case a single call can cost**, and the ceiling is a
 * number of attempts. Real spend is always at or below what this module thinks
 * it is. That is the right direction to be wrong in.
 *
 * ── The worst case is a real bound, not an estimate ──────────────────────────
 * Output is bounded by `max_tokens`, which we set from each agent's
 * `maxOutputChars`. Input is bounded by `MAX_PROMPT_CHARS`, which `generate()`
 * enforces before any call, and the fixed system prompt. Tokens per character is
 * taken as 2, well above what English text costs on the current tokenizer, so a
 * prompt full of unusual characters still fits under it.
 *
 * ── Cue is charged per message, in units ─────────────────────────────────────
 * One Cue message (ticket 169) is one audit row but up to CUE_MAX_CALLS model
 * calls, each with a far larger input than a page agent. So each Cue row is
 * charged as `cueMessageUnits()` attempts: its own worst case divided by the
 * page agents' worst case, rounded up. Its input is priced as a cache write
 * (1.25 times the input price), the dearest way those tokens can be billed.
 * The owner Cue (ticket 203) runs the same loop with the same bounds, so its
 * rows are charged the same way (`CUE_AGENT_TYPES`).
 *
 * The import's fill pass (ticket 397) is one call, but its prompt carries up to
 * 12,000 characters of the owner's site text. It is priced from its own bounds
 * (`SITE_FILL_PROMPT_MAX`, `SITE_FILL_SYSTEM`, its `maxOutputChars`) and each
 * of its rows is charged as `siteFillUnits()` attempts, the same way.
 *
 * ── It fails closed ──────────────────────────────────────────────────────────
 * No ceiling set, a ceiling that does not parse, or a counter that cannot be
 * read all mean "no paid call". The first two route to the mock provider (see
 * `resolveProvider`); the third refuses the request outright.
 *
 * This is our ceiling, not Anthropic's. The console spend limit on the Anthropic
 * account is the second line, and it should be set at or just above this one.
 */

import { createServiceClient } from '@/lib/supabase/server'
import { AI_AGENTS, ASSISTANT_AGENT, GUIDE_AGENT, ONBOARDING_AGENT, OWNER_CUE_AGENT, SITE_FILL_AGENT } from './agents'
import { maxTokensFor, SYSTEM_PROMPT } from './anthropic'
import { CUE_INPUT_CHAR_CAP, CUE_MAX_CALLS, CUE_MAX_TOKENS } from './cue/limits'
import { SITE_FILL_PROMPT_MAX, SITE_FILL_SYSTEM } from './siteFill'

/** Longest filled template `generate()` will send. Longer prompts are refused. */
export const MAX_PROMPT_CHARS = 4000

/**
 * Claude Haiku 5.5 list price, USD per million tokens, for prompts of 100K
 * tokens or fewer (ours are a few thousand at most). Re-check against
 * Anthropic's pricing page whenever the model in `MODEL_BY_TIER` changes.
 */
export const PRICE_PER_MTOK = { input: 0.1, output: 0.5 } as const

/** Deliberately generous; see the header. */
const TOKENS_PER_CHAR_BOUND = 2

/** A 5-minute cache write costs 1.25 times the input price. */
const CACHE_WRITE_MULTIPLIER = 1.25

/** The most one call by this agent can cost, in USD. */
export function worstCaseUsdPerCall(maxOutputChars: number): number {
  const inputTokens = (MAX_PROMPT_CHARS + SYSTEM_PROMPT.length) * TOKENS_PER_CHAR_BOUND
  const outputTokens = maxTokensFor(maxOutputChars)
  return (inputTokens * PRICE_PER_MTOK.input + outputTokens * PRICE_PER_MTOK.output) / 1_000_000
}

/**
 * One bound for every one-call agent: the costliest one's worst case. Cheaper
 * agents are charged as if they were the dearest, which wastes some headroom
 * and keeps the arithmetic one line long. Cue is priced on its own below.
 */
export function worstCaseUsdAnyAgent(): number {
  return Math.max(...[...AI_AGENTS, ONBOARDING_AGENT, GUIDE_AGENT].map((a) => worstCaseUsdPerCall(a.maxOutputChars)))
}

/** The most one Cue message can cost, in USD: every call at the input cap. */
export function worstCaseUsdPerCueMessage(): number {
  const inputTokens = CUE_INPUT_CHAR_CAP * TOKENS_PER_CHAR_BOUND
  const perCall =
    inputTokens * PRICE_PER_MTOK.input * CACHE_WRITE_MULTIPLIER + CUE_MAX_TOKENS * PRICE_PER_MTOK.output
  return (CUE_MAX_CALLS * perCall) / 1_000_000
}

/** How many attempts one Cue message is charged as. */
export function cueMessageUnits(): number {
  return Math.ceil(worstCaseUsdPerCueMessage() / worstCaseUsdAnyAgent())
}

/** Agents whose rows are one Cue message each, charged in units. */
export const CUE_AGENT_TYPES: readonly string[] = [ASSISTANT_AGENT.agentType, OWNER_CUE_AGENT.agentType]

/** The most one fill pass (ticket 397) can cost, in USD. */
export function worstCaseUsdPerSiteFill(): number {
  const inputTokens = (SITE_FILL_PROMPT_MAX + SITE_FILL_SYSTEM.length) * TOKENS_PER_CHAR_BOUND
  const outputTokens = maxTokensFor(SITE_FILL_AGENT.maxOutputChars)
  return (inputTokens * PRICE_PER_MTOK.input + outputTokens * PRICE_PER_MTOK.output) / 1_000_000
}

/** How many attempts one fill pass is charged as. */
export function siteFillUnits(): number {
  return Math.ceil(worstCaseUsdPerSiteFill() / worstCaseUsdAnyAgent())
}

/** This month's attempts as the ceiling counts them, with Cue and fill rows in units. */
export function chargedAttempts(allRows: number, cueRows: number, siteFillRows = 0): number {
  return (
    allRows +
    Math.max(0, cueRows) * (cueMessageUnits() - 1) +
    Math.max(0, siteFillRows) * (siteFillUnits() - 1)
  )
}

/** `AI_MONTHLY_CEILING_USD` as a positive number, or null when unset or invalid. */
export function monthlyCeilingUsd(): number | null {
  const raw = process.env.AI_MONTHLY_CEILING_USD
  if (!raw) return null
  const value = Number(raw)
  return Number.isFinite(value) && value > 0 ? value : null
}

/** Paid attempts allowed per calendar month (UTC) under the ceiling. */
export function monthlyCallBudget(ceilingUsd: number): number {
  return Math.floor(ceilingUsd / worstCaseUsdAnyAgent())
}

export function startOfMonthUtc(now: Date): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString()
}

/**
 * True when one more paid call fits under this month's ceiling.
 *
 * Counts every `provider = 'anthropic'` attempt since the first of the month,
 * whatever its status, with Cue rows charged in units (see the header). The
 * last Cue message can pass with fewer units left than it may use, and two
 * requests racing past the check together can go over; at cents per message
 * that is accepted rather than locked against.
 */
export async function withinMonthlyCeiling(now: Date = new Date()): Promise<boolean> {
  const ceiling = monthlyCeilingUsd()
  if (ceiling === null) return false

  const supabase = createServiceClient()
  const since = startOfMonthUtc(now)
  const [all, cue, fill] = await Promise.all([
    supabase
      .from('ai_generation_requests')
      .select('id', { count: 'exact', head: true })
      .eq('provider', 'anthropic')
      .gte('created_at', since),
    supabase
      .from('ai_generation_requests')
      .select('id', { count: 'exact', head: true })
      .eq('provider', 'anthropic')
      .in('agent_type', [...CUE_AGENT_TYPES])
      .gte('created_at', since),
    supabase
      .from('ai_generation_requests')
      .select('id', { count: 'exact', head: true })
      .eq('provider', 'anthropic')
      .eq('agent_type', SITE_FILL_AGENT.agentType)
      .gte('created_at', since),
  ])

  if (all.error || all.count === null || cue.error || cue.count === null) return false
  if (fill.error || fill.count === null) return false
  return chargedAttempts(all.count, cue.count, fill.count) < monthlyCallBudget(ceiling)
}

/**
 * Paid attempts by one agent since the first of the month (UTC), whatever their
 * status. The home page visitor guide (ticket 146) uses it for its own share of
 * the budget. Fails closed: an unreadable counter returns `Infinity`, which is
 * over every share.
 */
export async function countAgentAttemptsThisMonth(agentType: string, now: Date = new Date()): Promise<number> {
  const supabase = createServiceClient()
  const { count, error } = await supabase
    .from('ai_generation_requests')
    .select('id', { count: 'exact', head: true })
    .eq('provider', 'anthropic')
    .eq('agent_type', agentType)
    .gte('created_at', startOfMonthUtc(now))

  if (error || count === null) return Number.POSITIVE_INFINITY
  return count
}
