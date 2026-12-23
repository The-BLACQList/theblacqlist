import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { requireOwner } from '@/lib/dashboard/guard'
import { SERVER_ONLY_EVENTS } from '@/lib/analytics/constants'
import { isFeatureEnabled } from '@/lib/env'
import { canAccess } from '@/lib/stripe/features'
import { getPlanAvailability, isTierOpen } from '@/lib/stripe/availability'
import {
  advancedPreviewLines,
  canCompare,
  periodChange,
  summarizeInsights,
} from '@/lib/analytics/advanced'
import { getWritingAllowance } from '@/lib/ai/allowance'
import { pagePeriodCounts } from '@/lib/analytics/pageCounts'
import { bucketTrend, periodsFor, resolvePeriod } from '@/lib/analytics/periods'
import {
  busiestWeekday,
  dayShort,
  dayTitle,
  deltaWords,
  ITEM_CLICKS_SINCE,
  lastThirtyDays,
  padDaily,
} from '@/lib/analytics/insightsLook'
import { buildEntityUrl } from '@/lib/listings/url'
import { InsightsLocked, InsightsView } from '@/components/signed-in/owner/InsightsView'
import type { ChartPoint } from '@/components/signed-in/owner/PageViewsChart'
import { PeriodToggle } from './_components/PeriodToggle'
import { ExplainNumbers } from './_components/ExplainNumbers'

interface Props {
  params: Promise<{ entityId: string }>
  searchParams: Promise<{ period?: string }>
}

export default async function AnalyticsPage({ params, searchParams }: Props) {
  const { entityId } = await params
  const { period: periodParam } = await searchParams

  const owner = await requireOwner()
  const supabase = await createClient()
  // Ticket 424: the new Insights view.

  const { data: listing } = await supabase
    .from('listings')
    .select(
      'id, name, slug, status, entity_type, tier, view_count, save_count, review_count, cities(slug, name), categories!listings_category_id_fkey(name)'
    )
    .eq('id', entityId)
    .eq('owner_user_id', owner.user.id)
    .is('deleted_at', null)
    .maybeSingle()

  if (!listing) notFound()

  if (!canAccess(listing.tier, 'analytics')) {
    return <InsightsLocked page={listing} href={`/dashboard/upgrade?page=${entityId}`} />
  }

  // The window comes from the plan (ticket 105): Starter reads up to 30 days,
  // Growth and Premium up to 12 months. A range the plan does not include
  // falls back to 30 days instead of reading more history than the plan holds.
  const period = resolvePeriod(periodParam, listing.tier)
  const now = new Date()
  const DAY_MS = 24 * 60 * 60 * 1_000
  const sinceDate = new Date(now.getTime() - period.days * DAY_MS)
  const sinceDateStr = sinceDate.toISOString().slice(0, 10)
  const sinceIso = sinceDate.toISOString()
  const nowIso = now.toISOString()
  // Ticket 424: the busiest-day card always reads the 30 finished days before
  // today, so the daily rows reach back at least that far.
  const thirty = lastThirtyDays(now)
  const dailyFrom = thirty.from < sinceDateStr ? thirty.from : sinceDateStr

  // Ticket 241: advanced analytics on Growth and Premium. The period before is
  // read only when the plan holds it (2 x days of history), so 12 months on
  // Growth shows no arrows rather than reading 24 months.
  const advanced = canAccess(listing.tier, 'analytics_advanced')
  const compare = advanced && canCompare(period.days, listing.tier)
  const prevSinceIso = new Date(sinceDate.getTime() - period.days * DAY_MS).toISOString()
  const marketplaceOpen = isFeatureEnabled('marketplaceOpen')
  const jobsOpen = isFeatureEnabled('jobsOpen')

  // Happening now counts (part F). Only read while the feature is on.
  const showPosts = isFeatureEnabled('happeningNow')
  const countEvent = (eventName: string) =>
    showPosts
      ? supabase
          .from('analytics_events')
          .select('id', { count: 'exact', head: true })
          .eq('entity_id', entityId)
          .eq('event_name', eventName)
          .gte('created_at', sinceIso)
      : Promise.resolve({ count: 0 })

  // The four period cards, for any window (shared with Business Home, 253).
  const pageCounts = (from: string, to: string) => pagePeriodCounts(supabase, entityId, from, to)

  // Storefront items, and the events and jobs this owner posted from the page.
  // Their rows are entity_type 'product', 'service' or another listing, which
  // the owner read policy does not cover, so they come from a function that
  // checks ownership itself and joins the real tables
  // (20261203000000_owner_listing_insights.sql). Until ticket 241 the
  // "from marketplace" count read these rows under RLS and was always 0.
  const insights = (from: string, to: string) =>
    supabase.rpc('owner_listing_insights', {
      p_listing_id: entityId,
      p_since: from,
      p_until: to,
    })

  const [
    current,
    previous,
    insightsNow,
    insightsBefore,
    dailyResult,
    writingAllowance,
    postViewsCount,
    postClicksCount,
    availability,
  ] = await Promise.all([
    pageCounts(sinceIso, nowIso),
    compare ? pageCounts(prevSinceIso, sinceIso) : Promise.resolve(null),
    insights(sinceIso, nowIso),
    compare ? insights(prevSinceIso, sinceIso) : Promise.resolve(null),

    supabase
      .from('entity_analytics_daily')
      .select('snapshot_date, page_views, cta_clicks, saves, shares')
      .eq('listing_id', entityId)
      .gte('snapshot_date', dailyFrom)
      .order('snapshot_date', { ascending: true }),

    // No "Top search queries" panel (founder 2026-10-28, ticket 143). Nothing
    // writes search_events.clicked_listing_id and owners have no RLS read on
    // it, so the panel was always empty. Bring it back with the feature.

    // Off or locked means no "Explain my numbers" card (ticket 138).
    getWritingAllowance(listing.id, listing.tier),

    // Views count each time a post is shown: the top of the page counts the
    // first post, the city strip counts every card.
    countEvent(SERVER_ONLY_EVENTS.POST_VIEW),
    countEvent(SERVER_ONLY_EVENTS.POST_CLICK),

    // Starter's locked card shows only while Growth or Premium is for sale.
    advanced ? Promise.resolve(null) : getPlanAvailability(supabase),
  ])

  const items = summarizeInsights(insightsNow.data ?? [])
  const insightsFailed = !!insightsNow.error
  const marketplaceCta = items.storefront.clicks
  const views = current.views
  const cta = current.taps + marketplaceCta
  const sh = current.shares
  const sv = current.saves

  // Arrows only when both periods really were read.
  const before =
    previous && insightsBefore && !insightsBefore.error && !insightsFailed
      ? {
          ...previous,
          cta: previous.taps + summarizeInsights(insightsBefore.data ?? []).storefront.clicks,
        }
      : null
  const changeOf = (cur: number, key: 'views' | 'cta' | 'saves' | 'shares') =>
    before ? periodChange(cur, before[key]) : null

  // Storefront numbers only while the marketplace is open and the page has
  // items; events and jobs only when the owner posted some. Nothing untracked
  // is shown as a zero.
  const showStorefront = advanced && marketplaceOpen && items.storefront.itemCount > 0
  const showPostings = advanced && items.postings.length > 0
  const showLocked =
    !advanced &&
    !!availability &&
    (isTierOpen(availability, 'growth') || isTierOpen(availability, 'premium'))

  const dailyAll = dailyResult.data ?? []
  const dailyRows = dailyAll.filter((r) => r.snapshot_date >= sinceDateStr)

  // The chart's days: from the period's first day to yesterday, the last day
  // the nightly rollup has written. A day with no row is a real zero.
  const yesterday = thirty.to
  const padded = padDaily(dailyRows, sinceDateStr, yesterday)
  const busiest = busiestWeekday(padDaily(dailyAll, thirty.from, thirty.to))
  const periodViews = padded.reduce((n, d) => n + d.page_views, 0)
  const empty = views === 0 && cta === 0 && sv === 0 && sh === 0 && periodViews === 0
  const deltas = {
    views: deltaWords(changeOf(views, 'views'), period.days),
    cta: deltaWords(changeOf(cta, 'cta'), period.days),
    saves: deltaWords(changeOf(sv, 'saves'), period.days),
    shares: deltaWords(changeOf(sh, 'shares'), period.days),
  }
  const anyDelta = Object.values(deltas).some(Boolean)
  const state = empty ? 'empty' : busiest ? 'filled' : 'thin'
  // Empty on a page that has had views before: the card says this period was
  // quiet, not that no one has opened the page yet. One row is enough.
  const seenBefore = empty
    ? ((
        await supabase
          .from('entity_analytics_daily')
          .select('snapshot_date', { count: 'exact', head: true })
          .eq('listing_id', entityId)
          .gt('page_views', 0)
      ).count ?? 0) > 0
    : false
  const COMPARE_SPAN: Record<number, string> = {
    7: 'a week',
    30: 'a month',
    90: 'three months',
    365: 'a year',
  }
  const compareLater =
    compare && !anyDelta && !insightsFailed
      ? `${state === 'thin' ? 'Your first visits. ' : ''}Changes show once there is ${COMPARE_SPAN[period.days] ?? `${period.days} days`} to compare.`
      : null

  const markDay = period.bucket === 'day' && busiest ? busiest.day : null
  const points: ChartPoint[] =
    period.bucket === 'day'
      ? padded.map((d) => {
          const title = dayTitle(d.snapshot_date)
          return {
            key: d.snapshot_date,
            title,
            short: dayShort(d.snapshot_date),
            value: d.page_views,
            mark: markDay !== null && title.startsWith(`${markDay},`),
          }
        })
      : bucketTrend(padded, period.bucket).map((p) => ({
          key: p.key,
          title: p.title,
          short: p.label,
          value: p.page_views,
        }))
  const chartTitle =
    period.bucket === 'day'
      ? 'Page Views by Day'
      : period.bucket === 'week'
        ? 'Page Views by Week'
        : 'Page Views by Month'
  const first = padded[0]?.snapshot_date ?? sinceDateStr
  const caption = `${chartTitle.replace(' by ', ' per ')}, ${dayShort(first)} to ${dayShort(yesterday)}`

  const city = listing.cities as unknown as { slug: string; name: string } | null
  const category = listing.categories as unknown as { name: string } | null
  const live = listing.status === 'published'

  return (
    <InsightsView
      page={{
        id: listing.id,
        name: listing.name,
        status: listing.status,
        publicPath: live ? buildEntityUrl(listing.entity_type, city?.slug, listing.slug) || null : null,
        slug: listing.slug,
        categoryName: category?.name ?? null,
        cityName: city?.name ?? null,
      }}
      periodToggle={
        <PeriodToggle
          period={period.key}
          options={periodsFor(listing.tier).map(({ key, label }) => ({ key, label }))}
        />
      }
      heading={period.heading}
      span={period.label}
      state={state}
      seenBefore={seenBefore}
      stats={[
        { label: 'Page Views', value: views, delta: deltas.views ?? undefined },
        {
          label: 'Taps on Your Page',
          value: cta,
          delta: deltas.cta ?? undefined,
          sub: marketplaceCta > 0 ? `${marketplaceCta.toLocaleString('en-US')} from your storefront` : undefined,
        },
        { label: 'New Saves', value: sv, delta: deltas.saves ?? undefined },
        { label: 'Shares', value: sh, delta: deltas.shares ?? undefined },
      ]}
      compareLater={compareLater}
      busiest={busiest}
      happeningNow={showPosts}
      chart={{
        title: chartTitle,
        points,
        caption,
        markNote: markDay ? `${markDay}s are the dark bars.` : null,
      }}
      allTime={{ saves: listing.save_count ?? 0, reviews: listing.review_count ?? 0 }}
      storefront={
        showStorefront
          ? {
              views: items.storefront.views,
              clicks: items.storefront.clicks,
              top: items.storefront.top,
              clicksNote:
                sinceDateStr < ITEM_CLICKS_SINCE
                  ? `Item clicks before ${dayShort(ITEM_CLICKS_SINCE)}, 2026 were never recorded.`
                  : null,
            }
          : null
      }
      postings={showPostings ? items.postings : []}
      insightsFailed={advanced && insightsFailed}
      posts={showPosts ? { views: postViewsCount.count ?? 0, clicks: postClicksCount.count ?? 0 } : null}
      locked={
        showLocked
          ? {
              lines: advancedPreviewLines({ marketplaceOpen, jobsOpen }),
              href: `/dashboard/upgrade?page=${entityId}`,
            }
          : null
      }
      explain={
        writingAllowance.state === 'ready' ? (
          <ExplainNumbers listingId={listing.id} allowance={writingAllowance} />
        ) : null
      }
    />
  )
}
