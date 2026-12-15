/**
 * POST /api/cue/list: Shop My List (ticket 218). The shopper's list, checked
 * line by line against the Shop, streamed back one row at a time.
 *
 * Checks, in order. Every "no" is a single `fallback` event; the page keeps
 * the list and points to the departments:
 *   0. a same-site JSON request of reasonable size
 *   1. the input: 1 to 30 lines of up to 120 characters, and the shopper's
 *      picked store ids (My Stores, ticket 214)
 *   2. FEATURE_AI_ASSISTANT and FEATURE_MARKETPLACE_OPEN are on, and the AI
 *      kill switch is off                                          → 'off'
 *   3. 10 list checks a day per visitor: the account when signed in, else
 *      the IP (bucket 'cue_list', CUE_LIST_CHECKS_PER_DAY)          → 'limited'
 *   4. paid calls only: the monthly AI ceiling and the visitor share,
 *      exactly as /api/cue                                         → 'off'
 *
 * Then one model call (lib/ai/cue/listAgent.ts) turns the lines into search
 * phrases, and the matching runs on our own catalog (lib/ai/cue/shopList.ts).
 * Cue never buys anything and never adds to the cart: rows carry products,
 * and the shopper adds them with Add to Cart.
 *
 * Nothing on the list is stored or logged, matched or not (no gap logging,
 * Q3 B). The audit row keeps the agent, the model, token counts and an
 * outcome code only ('raw' when the lines were matched as typed). There is
 * no console call here on purpose; please keep it that way.
 */

import { z } from 'zod'

import { ASSISTANT_AGENT, GUIDE_AGENT } from '@/lib/ai/agents'
import { SERVER_ONLY_EVENTS } from '@/lib/analytics/constants'
import { trackServerEvent } from '@/lib/analytics/server'
import { visitorCallsUsed } from '@/lib/ai/assistant'
import { anthropicCueCall } from '@/lib/ai/cue/agent'
import { listChecksPerDay, CUE_LIST_MAX_LINES } from '@/lib/ai/cue/limits'
import { understandList } from '@/lib/ai/cue/listAgent'
import { cleanTurnText, CUE_LIST_PROMPT_VERSION } from '@/lib/ai/cue/prompt'
import { loadShopCatalog } from '@/lib/ai/cue/shopData'
import {
  encodeListEvent,
  LIST_CONTENT_TYPE,
  matchLine,
  type CatalogItem,
  type ListEvent,
  type ListFallback,
  type MatchContext,
} from '@/lib/ai/cue/shopList'
import { withinGuideBudget } from '@/lib/ai/guide'
import { aiKillSwitchOn, resolveProvider } from '@/lib/ai/provider'
import {
  countAgentAttemptsThisMonth,
  cueMessageUnits,
  monthlyCallBudget,
  monthlyCeilingUsd,
  withinMonthlyCeiling,
} from '@/lib/ai/spend'
import { isFeatureEnabled } from '@/lib/env'
import type { LatLng } from '@/lib/map/distance'
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit'
import { createClient, createServiceClient } from '@/lib/supabase/server'

export const maxDuration = 60
export const dynamic = 'force-dynamic'

const MAX_BODY_BYTES = 16_000
const LINE_MAX = 120
const STORES_MAX = 20

const listCheckSchema = z.strictObject({
  lines: z.array(z.string().max(LINE_MAX)).min(1).max(CUE_LIST_MAX_LINES),
  stores: z.array(z.string().uuid()).max(STORES_MAX).optional().default([]),
})

const RESPONSE_HEADERS = {
  'Content-Type': LIST_CONTENT_TYPE,
  'Cache-Control': 'no-store',
  'X-Accel-Buffering': 'no',
} as const

function fallback(reason: ListFallback): Response {
  return new Response(encodeListEvent({ type: 'fallback', reason }), { headers: RESPONSE_HEADERS })
}

/** As /api/cue: another site can't spend the budget. */
function sameSiteJson(request: Request): boolean {
  if (!(request.headers.get('content-type') ?? '').startsWith('application/json')) return false
  const origin = request.headers.get('origin')
  if (!origin) return true
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host')
  try {
    return new URL(origin).host === host
  } catch {
    return false
  }
}

type Service = ReturnType<typeof createServiceClient>

/**
 * The shopper's active picked stores, and their point for Near You: the
 * first picked store with a location. No stores, no Near You.
 */
async function shopperPlace(db: Service, ids: readonly string[]): Promise<MatchContext> {
  if (ids.length === 0) return { storeIds: new Set(), point: null }
  const { data, error } = await db.from('stores').select('id, lat, lng').in('id', ids).eq('status', 'active')
  if (error) throw new Error('stores')
  const rows = new Map((data ?? []).map((r) => [r.id, r]))
  let point: LatLng | null = null
  for (const id of ids) {
    const r = rows.get(id)
    if (r && typeof r.lat === 'number' && typeof r.lng === 'number') {
      point = { lat: r.lat, lng: r.lng }
      break
    }
  }
  return { storeIds: new Set(rows.keys()), point }
}

export async function POST(request: Request): Promise<Response> {
  // 0. and 1. Input.
  if (!sameSiteJson(request)) return fallback('error')
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) return fallback('error')
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return fallback('error')
  }
  const parsed = listCheckSchema.safeParse(body)
  if (!parsed.success) return fallback('error')

  // 2. Flags and the kill switch.
  if (!isFeatureEnabled('aiAssistant') || !isFeatureEnabled('marketplaceOpen')) return fallback('off')
  if (aiKillSwitchOn()) return fallback('off')

  // 3. The daily limit, per account or per IP.
  let userId: string | null = null
  try {
    const auth = await createClient()
    userId = (await auth.auth.getUser()).data.user?.id ?? null
  } catch {
    userId = null
  }
  const allowed = await checkRateLimit({
    bucket: 'cue_list',
    identifier: userId ? `user:${userId}` : `ip:${getClientIp(request.headers)}`,
    limit: listChecksPerDay(),
    windowSeconds: 86_400,
  })
  if (!allowed) return fallback('limited')

  const supabase = createServiceClient()
  let lines: string[]
  let catalog: CatalogItem[]
  let place: MatchContext
  let requestId: string
  let provider: 'mock' | 'anthropic'
  let model: string
  try {
    // Throws PromptRedactionError when redaction fails; the catch falls back.
    lines = parsed.data.lines.map((l) => cleanTurnText(l, LINE_MAX)).filter((l) => l !== '')
    if (lines.length === 0) return fallback('error')

    // 4. Paid calls only.
    const resolved = resolveProvider(ASSISTANT_AGENT)
    provider = resolved.provider
    model = resolved.model
    if (provider === 'anthropic') {
      if (!(await withinMonthlyCeiling())) return fallback('off')
      const ceiling = monthlyCeilingUsd()
      if (ceiling === null) return fallback('off')
      const [guideUsed, assistantUsed] = await Promise.all([
        countAgentAttemptsThisMonth(GUIDE_AGENT.agentType),
        countAgentAttemptsThisMonth(ASSISTANT_AGENT.agentType),
      ])
      if (
        !withinGuideBudget(
          visitorCallsUsed(guideUsed, assistantUsed * cueMessageUnits()),
          monthlyCallBudget(ceiling)
        )
      ) {
        return fallback('off')
      }
    }

    ;[catalog, place] = await Promise.all([
      loadShopCatalog(supabase),
      shopperPlace(supabase, parsed.data.stores),
    ])

    const { data: row, error: rowError } = await supabase
      .from('ai_generation_requests')
      .insert({
        listing_id: null,
        agent_type: ASSISTANT_AGENT.agentType,
        prompt_version: CUE_LIST_PROMPT_VERSION,
        model,
        provider,
        status: 'pending',
        created_by: null,
      })
      .select('id')
      .single()
    if (rowError || !row) return fallback('error')
    requestId = row.id
    // Ticket 369: a habit measure. No list text, no store.
    trackServerEvent({ event_name: SERVER_ONLY_EVENTS.SHOP_MY_LIST_USED, user_id: userId })
  } catch {
    // A database outage or a redaction failure. Deliberately drops the error:
    // it could carry a line of the list.
    return fallback('error')
  }

  const encoder = new TextEncoder()
  const stopped = new AbortController()
  const signal = AbortSignal.any([request.signal, stopped.signal])

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true
      const emit = (event: ListEvent): void => {
        if (!open) return
        try {
          controller.enqueue(encoder.encode(encodeListEvent(event)))
        } catch {
          open = false
        }
      }

      emit({ type: 'start', total: lines.length })
      const understood = await understandList({
        lines,
        call: provider === 'anthropic' ? anthropicCueCall() : null,
        model,
        signal,
      })
      let sent = 0
      if (!signal.aborted) {
        try {
          for (const q of understood.queries) {
            emit({ type: 'row', row: matchLine(q, catalog, place) })
            sent += 1
          }
          emit({ type: 'done' })
        } catch {
          emit({ type: 'fallback', reason: 'error' })
        }
      }

      const finished = sent === lines.length
      try {
        await supabase
          .from('ai_generation_requests')
          .update({
            status: finished ? 'completed' : 'failed',
            error_message: finished ? (understood.mode === 'raw' ? 'raw' : null) : signal.aborted ? 'aborted' : 'data_error',
            request_tokens: understood.usage.inputTokens,
            response_tokens: understood.usage.outputTokens,
          })
          .eq('id', requestId)
      } catch {
        // The row stays pending. The shopper already has their list.
      }

      if (open) {
        try {
          controller.close()
        } catch {
          // Already closed by the client going away.
        }
      }
    },
    cancel() {
      stopped.abort()
    },
  })

  return new Response(stream, { headers: RESPONSE_HEADERS })
}
