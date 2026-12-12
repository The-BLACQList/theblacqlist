/**
 * Cue's loop (ticket 169): the model searches with tools, picks cards, then
 * writes a short reply that streams to the visitor as it is written.
 *
 * The loop itself, its bounds and its settings live in ./loop.ts, shared with
 * the owner Cue (ticket 203). This file adds the visitor's half: the search
 * tools, the cards, and the final reply check.
 *
 * ── What reaches the screen ──────────────────────────────────────────────────
 * Text streams through TextGuard, which holds back links and phone numbers.
 * The finished reply then goes through checkReply; the route sends that as
 * `done`, and the panel shows it in place of what streamed.
 *
 * Nothing here logs. Errors carry a fixed code, never content.
 */

import Anthropic, { APIError, APIUserAbortError } from '@anthropic-ai/sdk'

import type { AssistantAction, AssistantCard } from '@/lib/ai/assistant-limits'
import { SUGGEST_BUSINESS } from '@/lib/search/basicAnswer'
import { DEPARTMENT_LABELS } from '@/lib/marketplace/departments'
import type { RelatedStats } from '@/lib/search/hybrid'

import {
  checkReply,
  claimsPurchase,
  cleanReply,
  lastFullSentence,
  namesUnknownProduct,
  SWAP_NO_CARDS,
  SWAP_WITH_CARDS,
  type CueName,
} from './guard'
import { CUE_INPUT_CHAR_CAP, CUE_MAX_CALLS, CUE_MAX_TOKENS, CUE_MAX_TOOLS_PER_CALL } from './limits'
import { CueCallError, runToolLoop, type CueModelCall, type CueStop, type CueUsage } from './loop'
import type { CueEvent } from './stream'
import {
  CUE_LOOKUP_TOOLS,
  CUE_MAX_CARDS,
  CUE_SHOP_TOOLS,
  CUE_TOOLS,
  runCueTool,
  statusFor,
  turnOutput,
  type CueToolContext,
} from './tools'

export { CUE_INPUT_CHAR_CAP, CUE_MAX_CALLS, CUE_MAX_TOKENS, CUE_MAX_TOOLS_PER_CALL }
export {
  CueCallError,
  type CueCallErrorCode,
  type CueModelCall,
  type CueStop,
  type CueUsage,
} from './loop'

/** Cards shown when the loop ends early without choosing any. */
const EARLY_CARDS = 3

const TIMEOUT_MS = 20_000

/** The real call. */
export function anthropicCueCall(): CueModelCall {
  const client = new Anthropic({
    apiKey: process.env.ANTHROPIC_API_KEY,
    timeout: TIMEOUT_MS,
    maxRetries: 1,
  })
  return async (params, onText, signal) => {
    try {
      const stream = client.messages.stream(params, { signal })
      stream.on('text', (delta) => onText(delta))
      return await stream.finalMessage()
    } catch (err) {
      // Deliberately drops the error: its message can carry request content.
      if (signal.aborted || err instanceof APIUserAbortError) throw new CueCallError('aborted')
      if (err instanceof APIError) throw new CueCallError('provider_error')
      // Anything else is the SDK failing to read a streamed tool input.
      throw new CueCallError('bad_json')
    }
  }
}

/**
 * The model for the /search answer (ticket 256). CUE_SEARCH_MODEL can name
 * another Claude model to compare on the eval set, outside production only:
 * the spend ceiling (lib/ai/spend.ts) prices Haiku, so a dearer model in
 * production is a GATE-SPEND decision, made with spend.ts updated alongside.
 */
export function searchModel(
  base: string,
  env: Record<string, string | undefined> = process.env
): string {
  const override = env.CUE_SEARCH_MODEL?.trim()
  if (!override || env.VERCEL_ENV === 'production') return base
  return /^claude-[a-z0-9-]{3,60}$/.test(override) ? override : base
}

export interface CueRunResult {
  text: string
  cards: AssistantCard[]
  actions: AssistantAction[]
  stop: CueStop
  swapped: boolean
  usage: CueUsage
  calls: number
  /** Cards found by meaning, not by the words (ticket 260). */
  related: number
  /** What meaning search scored this turn, null when it didn't run (ticket 263). */
  relatedCheck: RelatedStats | null
}

export async function runCue(args: {
  call: CueModelCall
  model: string
  system: Anthropic.TextBlockParam[]
  messages: Anthropic.MessageParam[]
  ctx: CueToolContext
  /** Every listed business, for the name check. */
  names: readonly CueName[]
  emit: (event: CueEvent) => void
  signal: AbortSignal
}): Promise<CueRunResult> {
  const { ctx } = args
  const loop = await runToolLoop({
    call: args.call,
    model: args.model,
    system: args.system,
    messages: args.messages,
    tools: ctx.shop ? CUE_SHOP_TOOLS : CUE_TOOLS,
    lookupTools: CUE_LOOKUP_TOOLS,
    runTool: (name, input) => runCueTool(name, input, ctx),
    statusFor: (name, input) => statusFor(name, input, ctx),
    emit: args.emit,
    signal: args.signal,
    // A visitor's question deserves a second search before "not listed"
    // (ticket 256). The owner Cue keeps the loop's default.
    effort: 'medium',
  })
  return finish({ ctx, names: args.names, ...loop })
}

function finish(args: {
  ctx: CueToolContext
  names: readonly CueName[]
  stop: CueStop
  replyParts: string[]
  usage: CueUsage
  calls: number
}): CueRunResult {
  const { ctx, stop } = args
  // Cut short before choosing cards: show the first few it found.
  if (stop !== 'end' && stop !== 'refusal' && ctx.state.shown.length === 0) {
    ctx.state.shown = [...ctx.state.seen.keys()].slice(0, Math.min(EARLY_CARDS, CUE_MAX_CARDS))
  }
  const { cards, actions } = turnOutput(ctx)
  // Searched and nothing matched the words: offer to suggest one (ticket 256).
  if (
    ctx.state.searches > 0 &&
    ctx.state.found === 0 &&
    !actions.some((a) => a.kind === 'link' && a.href === '/add-business')
  ) {
    actions.push(SUGGEST_BUSINESS)
  }

  let text = cleanReply(args.replyParts.join(' '))
  if (stop === 'refusal') text = ''
  else if (stop !== 'end') text = lastFullSentence(text)

  const allowedIds = new Set([...ctx.state.seen.keys(), ...ctx.priorIds])
  const skipNames = [
    ...[...ctx.state.seen.values()].map((e) => e.name),
    ...ctx.page.names,
    ...ctx.categories.map((c) => c.name),
    ...ctx.cities.map((c) => c.name),
  ]
  // Shop products (218): every product and brand in the catalog is a name to
  // check, and the ones search_products returned this message are allowed.
  const returned = [...ctx.state.products.values()]
  const productNames: CueName[] = (ctx.state.catalog ?? []).flatMap((c) => [
    { id: `p:${c.product.id}`, name: c.product.name },
    { id: `b:${c.product.brand.toLowerCase()}`, name: c.product.brand },
  ])
  for (const p of returned) {
    allowedIds.add(`p:${p.id}`)
    allowedIds.add(`b:${p.brand.toLowerCase()}`)
    skipNames.push(p.name, p.brand)
  }
  let swapped = false
  if (text) {
    const checked = checkReply({
      text,
      hasCards: cards.length > 0,
      names: [...args.names, ...productNames],
      allowedIds,
      skipNames,
    })
    text = checked.text
    swapped = checked.swapped
  }
  const swapLine = cards.length > 0 ? SWAP_WITH_CARDS : SWAP_NO_CARDS
  if (text && !swapped && claimsPurchase(text)) {
    text = swapLine
    swapped = true
  }
  if (text && !swapped && ctx.shop && ctx.state.catalog) {
    const allowed = [
      ...skipNames,
      ...[...ctx.state.seen.values()].map((e) => e.name),
      ...Object.values(DEPARTMENT_LABELS),
    ]
    if (namesUnknownProduct({ text, allowed })) {
      text = swapLine
      swapped = true
    }
  }
  if (!text && cards.length > 0) text = SWAP_WITH_CARDS

  const related = cards.filter((c) => c.related).length
  return {
    text,
    cards,
    actions,
    stop,
    swapped,
    usage: args.usage,
    calls: args.calls,
    related,
    relatedCheck: ctx.state.relatedCheck,
  }
}
