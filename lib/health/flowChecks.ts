import { createServiceClient } from '@/lib/supabase/server'
import { getEntityPageFromDB } from '@/lib/listings/entityPage'
import { collectReadErrors } from '@/lib/observability/readErrors'
import { searchListings } from '@/lib/services/search'
import { searchSchema } from '@/lib/validations/search'
import { stripe } from '@/lib/stripe/client'

/**
 * Flow checks (ticket 296): the five things a visitor touches first, checked
 * from inside the app so Vercel Bot Protection can't get in the way.
 *
 * Each check returns quickly and never writes. They run in-process rather than
 * over HTTP because a fetch from the function to theblacqlist.com goes through
 * the firewall like any other bot and gets a 429.
 *
 * - search:   the same `searchListings` the search API calls finds at least one
 *             published listing.
 * - listing:  the listing page's own loader returns that listing, and none of
 *             the page's parts failed to read (ticket 342: a part that fails
 *             still leaves a page, which is how 341 went unnoticed).
 * - signIn:   Supabase Auth, which the sign-in page posts to, answers healthy.
 * - checkout: the checkout route answers a signed-out caller with a refusal,
 *             not a crash, and the Starter monthly price is live in Stripe.
 * - claim:    the tester free-month route answers a signed-out caller with a
 *             refusal, not a crash.
 *
 * "Answers" means a status under 500. A signed-out call never reaches a write:
 * both routes check the session first.
 */

export const FLOW_CHECKS = ['search', 'listing', 'signIn', 'checkout', 'claim'] as const
export type FlowCheck = (typeof FLOW_CHECKS)[number]

export interface FlowResult {
  ok: boolean
  /** Short, fixed reason. Never data from a row, never an error message from upstream. */
  detail: string
  ms: number
}

export type FlowResults = Record<FlowCheck, FlowResult>

const TIMEOUT_MS = 8000

class FlowFail extends Error {}

function fail(detail: string): never {
  throw new FlowFail(detail)
}

async function timed(name: FlowCheck, run: () => Promise<string>, force: FlowCheck | null) {
  const start = Date.now()
  try {
    if (force === name) fail('forced failure (test)')
    const detail = await Promise.race([
      run(),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new FlowFail(`timed out after ${TIMEOUT_MS}ms`)), TIMEOUT_MS)
      ),
    ])
    return { ok: true, detail, ms: Date.now() - start }
  } catch (err) {
    const detail = err instanceof FlowFail ? err.message : 'threw'
    return { ok: false, detail, ms: Date.now() - start }
  }
}

function routeRequest(path: string): Request {
  return new Request(`https://flow-check.invalid${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{}',
  })
}

async function answers(
  path: string,
  load: () => Promise<{ POST: (r: Request) => Promise<Response> }>
) {
  const { POST } = await load()
  const res = await POST(routeRequest(path))
  if (res.status >= 500) fail(`answered ${res.status}`)
  return `answered ${res.status}`
}

/** Runs every check. `force` makes one check fail on purpose; callers only pass it outside production. */
export async function runFlowChecks(force: FlowCheck | null = null): Promise<FlowResults> {
  let listingSlug: string | null = null

  const search = await timed(
    'search',
    async () => {
      const { results, total } = await searchListings(searchSchema.parse({ limit: 1 }))
      const first = results[0]
      if (total < 1 || !first) fail('no results')
      listingSlug = first.slug
      return `${total} results`
    },
    force
  )

  const [listing, signIn, checkout, claim] = await Promise.all([
    timed(
      'listing',
      async () => {
        let slug = listingSlug
        if (!slug) {
          // Search failed: still check the page loader on its own.
          const { data } = await createServiceClient()
            .from('listings')
            .select('slug')
            .eq('status', 'published')
            .is('deleted_at', null)
            .limit(1)
            .maybeSingle()
          slug = data?.slug ?? null
        }
        if (!slug) fail('no published listing to load')
        const pageSlug: string = slug
        const { result: page, failed } = await collectReadErrors(() => getEntityPageFromDB(pageSlug))
        // Part names only (lib/observability/readErrors.ts): fixed words, never row data.
        if (failed.length > 0) fail(`page parts failed: ${failed.join(', ')}`)
        if (!page) fail('page loader returned nothing')
        return 'loaded'
      },
      force
    ),
    timed(
      'signIn',
      async () => {
        const url = process.env.NEXT_PUBLIC_SUPABASE_URL
        const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
        if (!url || !key) fail('auth not configured')
        const res = await fetch(`${url}/auth/v1/health`, {
          headers: { apikey: key },
          cache: 'no-store',
        })
        if (!res.ok) fail(`auth answered ${res.status}`)
        return 'auth healthy'
      },
      force
    ),
    timed(
      'checkout',
      async () => {
        const answered = await answers(
          '/api/stripe/create-checkout-session',
          () => import('@/app/api/stripe/create-checkout-session/route')
        )
        const { data: plan } = await createServiceClient()
          .from('plans')
          .select('stripe_price_id_monthly')
          .eq('plan_key', 'starter')
          .eq('is_active', true)
          .maybeSingle()
        if (!plan?.stripe_price_id_monthly) fail('no live Starter price in plans')
        const price = await stripe.prices.retrieve(plan.stripe_price_id_monthly)
        if (!price.active) fail('Starter price is not active in Stripe')
        return `${answered}, price live`
      },
      force
    ),
    timed(
      'claim',
      () => answers('/api/tour/claim', () => import('@/app/api/tour/claim/route')),
      force
    ),
  ])

  return { search, listing, signIn, checkout, claim }
}

export function failedChecks(results: FlowResults): FlowCheck[] {
  return FLOW_CHECKS.filter((name) => !results[name].ok)
}

export function parseForcedCheck(value: string | null): FlowCheck | null {
  return (FLOW_CHECKS as readonly string[]).includes(value ?? '') ? (value as FlowCheck) : null
}
