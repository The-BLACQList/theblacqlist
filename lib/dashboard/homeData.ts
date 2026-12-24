import 'server-only'

import type { createClient } from '@/lib/supabase/server'
import { countListingEvents } from '@/lib/analytics/listingEvents'
import { pagePeriodCounts } from '@/lib/analytics/pageCounts'
import { summarizeInsights } from '@/lib/analytics/advanced'
import { dailySeries, type DailySeries } from '@/lib/dashboard/home'
import { ANALYTICS_EVENTS } from '@/lib/analytics/constants'
import { OWNER_SHARE_SOURCE } from '@/lib/dashboard/shareCard'

type Client = Awaited<ReturnType<typeof createClient>>

export interface HomeSnapshot {
  views: number
  taps: number
  saves: number
  series: DailySeries
}

const DAYS = 30

/**
 * The last 30 days for Business Home (ticket 253). Totals come from the same
 * live counts as Insights, taps included storefront clicks, so the two pages
 * agree. The small trend lines come from the nightly rollup. Call it only for
 * plans with analytics: Free gets a locked preview and no reads.
 */
export async function loadHomeSnapshot(
  supabase: Client,
  listingId: string,
  now: Date = new Date()
): Promise<HomeSnapshot> {
  const since = new Date(now.getTime() - DAYS * 86_400_000)
  const sinceIso = since.toISOString()
  const nowIso = now.toISOString()
  const [counts, insights, daily] = await Promise.all([
    pagePeriodCounts(listingId, sinceIso, nowIso),
    supabase.rpc('owner_listing_insights', {
      p_listing_id: listingId,
      p_since: sinceIso,
      p_until: nowIso,
    }),
    supabase
      .from('entity_analytics_daily')
      .select('snapshot_date, page_views, cta_clicks, saves')
      .eq('listing_id', listingId)
      .gte('snapshot_date', sinceIso.slice(0, 10))
      .order('snapshot_date', { ascending: true }),
  ])
  const storefront = insights.error ? 0 : summarizeInsights(insights.data ?? []).storefront.clicks
  return {
    views: counts.views,
    taps: counts.taps + storefront,
    saves: counts.saves,
    series: dailySeries(daily.data ?? [], DAYS, now),
  }
}

/** Published reviews on the page with no owner reply yet. 0 on a failed read. */
async function countReviewsToAnswer(supabase: Client, listingId: string): Promise<number> {
  const { count, error } = await supabase
    .from('reviews')
    .select('id', { count: 'exact', head: true })
    .eq('listing_id', listingId)
    .eq('status', 'published')
    .is('owner_response', null)
  return error ? 0 : (count ?? 0)
}

const WEEK_MS = 7 * 86_400_000

/**
 * The review count for Needs You and the greeting (ticket 487). Plans that can
 * reply count reviews with no reply yet. Free can't reply, so an unanswered
 * count would never clear: it counts reviews published in the last 7 days.
 */
export async function countReviewsForOwner(
  supabase: Client,
  listingId: string,
  canReply: boolean,
  now: Date = new Date()
): Promise<number> {
  if (canReply) return countReviewsToAnswer(supabase, listingId)
  const { count, error } = await supabase
    .from('reviews')
    .select('id', { count: 'exact', head: true })
    .eq('listing_id', listingId)
    .eq('status', 'published')
    .gte('published_at', new Date(now.getTime() - WEEK_MS).toISOString())
    .lt('published_at', now.toISOString())
  return error ? 0 : (count ?? 0)
}

/**
 * Has the owner shared this page from the dashboard? The caller checks ownership
 * first (listingEvents.ts). A failed read counts as not shared, so the worst case
 * is the card showing once more. A yes or no on the owner's own action, never a
 * figure, so it runs on every plan (ticket 359).
 */
export async function hasOwnerShared(listingId: string): Promise<boolean> {
  const { count, error } = await countListingEvents(listingId)
    .eq('event_name', ANALYTICS_EVENTS.SHARE_INITIATED)
    .eq('properties->>source', OWNER_SHARE_SOURCE)
  return !error && (count ?? 0) > 0
}
