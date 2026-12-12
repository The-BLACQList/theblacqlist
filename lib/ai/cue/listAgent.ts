import type Anthropic from '@anthropic-ai/sdk'

import { CUE_LIST_MAX_TOKENS } from './limits'
import type { CueModelCall } from './loop'
import { cueListMessage, cueListSystem } from './prompt'
import type { LineQuery } from './shopList'
import { matchListInput, MATCH_LIST_TOOL, type MatchListInput } from './tools'

// =============================================================================
// Ticket 218: Cue reads a shopper's list. One model call, forced to match_list,
// turns each line into search phrases and a "vague" flag. Matching itself is
// ours (shopList.ts), against our catalog only, so nothing the model writes
// ever reaches the page: no names, no prices, no claims.
//
// Any failure falls back to the shopper's own words, line by line, so a list
// check never fails because the model did.
// =============================================================================

export type ListMode = 'model' | 'raw'

export interface ListUnderstanding {
  queries: LineQuery[]
  /** 'raw': the model wasn't used or failed, and each line is its own phrase. */
  mode: ListMode
  usage: { inputTokens: number; outputTokens: number }
}

const NO_USAGE = { inputTokens: 0, outputTokens: 0 }

/** Each line as its own phrase: the mock provider and every failure. */
export function rawQueries(lines: readonly string[]): LineQuery[] {
  return lines.map((line, index) => ({ index, line, phrases: [line], vague: false }))
}

/**
 * The model's phrases, one row per line in the shopper's order. A line the
 * model skipped keeps its own words; the line itself is always tried last.
 */
export function queriesFrom(lines: readonly string[], input: MatchListInput): LineQuery[] {
  const byIndex = new Map(input.lines.map((l) => [l.i, l]))
  return lines.map((line, index) => {
    const got = byIndex.get(index)
    const phrases = [...new Set([...(got?.words ?? []).map((w) => w.trim()).filter(Boolean), line])]
    return { index, line, phrases, vague: got?.vague === true }
  })
}

export function listParams(model: string, lines: readonly string[]): Anthropic.MessageStreamParams {
  return {
    model,
    max_tokens: CUE_LIST_MAX_TOKENS,
    system: cueListSystem(),
    tools: [MATCH_LIST_TOOL],
    tool_choice: { type: 'tool', name: 'match_list' },
    messages: [cueListMessage(lines)],
  }
}

/**
 * The list as search phrases. `call` null: the mock provider, raw lines.
 * Never throws; an aborted call also comes back raw, and the caller checks
 * its own signal.
 */
export async function understandList(args: {
  lines: readonly string[]
  call: CueModelCall | null
  model: string
  signal: AbortSignal
}): Promise<ListUnderstanding> {
  const raw: ListUnderstanding = { queries: rawQueries(args.lines), mode: 'raw', usage: NO_USAGE }
  if (!args.call) return raw
  let message: Anthropic.Message
  try {
    message = await args.call(listParams(args.model, args.lines), () => {}, args.signal)
  } catch {
    return raw
  }
  const usage = {
    inputTokens: message.usage?.input_tokens ?? 0,
    outputTokens: message.usage?.output_tokens ?? 0,
  }
  const block = message.content.find(
    (b): b is Anthropic.ToolUseBlock => b.type === 'tool_use' && b.name === 'match_list'
  )
  const parsed = matchListInput.safeParse(block?.input)
  if (!parsed.success) return { ...raw, usage }
  return { queries: queriesFrom(args.lines, parsed.data), mode: 'model', usage }
}
