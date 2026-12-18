// =============================================================================
// The AI's Department and Type for imported products (founder, 2026-12-18)
// =============================================================================
// For the products guessDepartment.ts couldn't place from their words. The
// browser asks once per store read or CSV, in the background; the checklist
// fills in as the answer lands, and the import never waits on it.
//
// Checks, in order. Every "no" returns no guesses, quietly: the owner picks
// Department and Type in the editor, as before.
//   1. the owner owns the page
//   2. the AI kill switch is off
//   3. the owner's own cap: IMPORT_DEPARTMENT_PER_DAY calls in 24 hours
//   4. paid calls only: a call costs no more than every attempt is charged at,
//      the monthly ceiling has room, and these calls are under their share
//
// Mock mode (no key or no ceiling) answers with no guesses.
//
// Audit rows carry listing_id null, so they don't use up the page's own AI
// allowance (countRecentRequests), and created_by for the cap. They keep an
// outcome code only, never product text. Nothing here logs.
// =============================================================================

import 'server-only'

import { callAnthropicJson, ProviderCallError, type TokenUsage } from '@/lib/ai/anthropic'
import {
  departmentCallBudget,
  departmentCallFitsCeilingBound,
  departmentPrompt,
  IMPORT_DEPARTMENT_AGENT_TYPE,
  IMPORT_DEPARTMENT_BATCH,
  IMPORT_DEPARTMENT_JSON_SCHEMA,
  IMPORT_DEPARTMENT_MAX_TOKENS,
  IMPORT_DEPARTMENT_PER_DAY,
  IMPORT_DEPARTMENT_PROMPT_VERSION,
  IMPORT_DEPARTMENT_SYSTEM_PROMPT,
  IMPORT_DEPARTMENT_TIMEOUT_MS,
  parseDepartmentAnswer,
  type DepartmentItem,
} from '@/lib/ai/import-department'
import { aiKillSwitchOn, resolveProvider } from '@/lib/ai/provider'
import { countAgentAttemptsThisMonth, monthlyCallBudget, monthlyCeilingUsd, withinMonthlyCeiling } from '@/lib/ai/spend'
import { createServiceClient } from '@/lib/supabase/server'
import { ownerListing } from './shopifyImport'
import { AI_DEPARTMENT_MAX_ITEMS, type DepartmentGuess } from './types'


function tokenColumns(usage: TokenUsage | null): { request_tokens?: number; response_tokens?: number } {
  return usage ? { request_tokens: usage.inputTokens, response_tokens: usage.outputTokens } : {}
}

/** Calls in the last 24 hours by this owner. Fails closed: an unreadable count is over the cap. */
async function callsToday(userId: string): Promise<number> {
  const service = createServiceClient()
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
  const { count, error } = await service
    .from('ai_generation_requests')
    .select('id', { count: 'exact', head: true })
    .eq('agent_type', IMPORT_DEPARTMENT_AGENT_TYPE)
    .eq('created_by', userId)
    .gte('created_at', since)
  if (error || count === null) return Number.POSITIVE_INFINITY
  return count
}

/** One guess (or null) per item, in order. Never throws. */
export async function aiDepartmentGuesses(
  userId: string,
  listingId: string,
  items: readonly DepartmentItem[]
): Promise<Array<DepartmentGuess | null>> {
  const list = items.slice(0, AI_DEPARTMENT_MAX_ITEMS)
  const out: Array<DepartmentGuess | null> = list.map(() => null)
  try {
    const service = createServiceClient()
    if (list.length === 0 || !(await ownerListing(service, userId, listingId))) return out
    if (aiKillSwitchOn()) return out

    const { provider, model } = resolveProvider({ modelTier: 'fast' })
    if (provider === 'mock') return out

    const batches: number[] = []
    for (let start = 0; start < list.length; start += IMPORT_DEPARTMENT_BATCH) batches.push(start)
    if ((await callsToday(userId)) + batches.length > IMPORT_DEPARTMENT_PER_DAY) return out
    if (!departmentCallFitsCeilingBound() || !(await withinMonthlyCeiling())) return out
    const ceiling = monthlyCeilingUsd()
    if (ceiling === null) return out
    const used = await countAgentAttemptsThisMonth(IMPORT_DEPARTMENT_AGENT_TYPE)
    if (used + batches.length > departmentCallBudget(monthlyCallBudget(ceiling))) return out

    await Promise.all(
      batches.map(async (start) => {
        const batch = list.slice(start, start + IMPORT_DEPARTMENT_BATCH)
        const { data: row, error: rowError } = await service
          .from('ai_generation_requests')
          .insert({
            listing_id: null,
            agent_type: IMPORT_DEPARTMENT_AGENT_TYPE,
            prompt_version: IMPORT_DEPARTMENT_PROMPT_VERSION,
            model,
            provider,
            status: 'pending',
            created_by: userId,
          })
          .select('id')
          .single()
        if (rowError || !row) return
        const close = async (errorCode: string | null, usage: TokenUsage | null) => {
          await service
            .from('ai_generation_requests')
            .update(
              errorCode
                ? { status: 'failed', error_message: errorCode, ...tokenColumns(usage) }
                : { status: 'completed', ...tokenColumns(usage) }
            )
            .eq('id', row.id)
        }
        try {
          const result = await callAnthropicJson({
            model,
            system: IMPORT_DEPARTMENT_SYSTEM_PROMPT,
            prompt: departmentPrompt(batch),
            jsonSchema: IMPORT_DEPARTMENT_JSON_SCHEMA,
            maxTokens: IMPORT_DEPARTMENT_MAX_TOKENS,
            timeoutMs: IMPORT_DEPARTMENT_TIMEOUT_MS,
          })
          const usage = { inputTokens: result.inputTokens, outputTokens: result.outputTokens }
          const guesses = parseDepartmentAnswer(result.text, batch.length)
          guesses.forEach((g, n) => {
            out[start + n] = g
          })
          await close(null, usage)
        } catch (err) {
          await close(
            err instanceof ProviderCallError ? err.code : 'provider_error',
            err instanceof ProviderCallError ? err.usage : null
          )
        }
      })
    )
    return out
  } catch {
    return out
  }
}
