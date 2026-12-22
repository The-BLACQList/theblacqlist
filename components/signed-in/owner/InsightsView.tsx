import Link from 'next/link'
import type { ReactNode } from 'react'
import { Share2 } from 'lucide-react'

import { OwnerShareButton } from '@/components/dashboard/OwnerShareButton'
import { Card } from '@/components/signed-in/kit/Card'
import { EmptyState } from '@/components/signed-in/kit/EmptyState'
import { Notice } from '@/components/signed-in/kit/Notice'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { StatGrid, type Stat } from '@/components/signed-in/kit/StatTile'
import { BTN_PRIMARY, BTN_SECONDARY, PAGE, TEXT_LINK } from '@/components/signed-in/member/look'
import type { InsightItem } from '@/lib/analytics/advanced'
import type { BusiestDay } from '@/lib/analytics/insightsLook'
import { PageViewsChart, type ChartPoint } from './PageViewsChart'

/**
 * Ticket 424 (Signed-In Refresh): the owner's Insights page in the new look,
 * drawn only while FEATURE_SIGNED_IN_REFRESH is on (board v3, "Insights").
 * Counts and periods only, never people, reach or causes (DR-008). The page
 * (app/dashboard/pages/[entityId]/analytics/page.tsx) reads every number; this
 * view only lays them out.
 *
 * Filled: the busiest-day card, the period tiles, the chart, All Time and
 * Storefront. Thin: no busiest day, and the tiles say changes come later.
 * Empty: the period heading and one card, no tiles (rule 40). The card says
 * the period was quiet when the page has had views before.
 */

export interface InsightsPage {
  id: string
  name: string
  status: string | null
  /** The live page's path, for Share Your Page. Null while it isn't live. */
  publicPath: string | null
  slug: string
  categoryName: string | null
  cityName: string | null
}

export interface InsightsViewProps {
  page: InsightsPage
  /** The period chips (PeriodToggle), the header's one control. */
  periodToggle: ReactNode
  /** "Last 30 Days": the e2e names this h2 exactly. */
  heading: string
  /** "30 days", "12 months": for sentences. */
  span: string
  state: 'filled' | 'thin' | 'empty'
  /**
   * Empty only: the page has had page views before this period, so the card
   * says the period was quiet instead of "no one has opened it yet".
   */
  seenBefore?: boolean
  /** The four tiles, deltas already in words. */
  stats: Stat[]
  /** Thin, on a plan that compares: say when changes will show. */
  compareLater: string | null
  busiest: BusiestDay | null
  /** Happening Now is on: the advice names it and the button goes to posts. */
  happeningNow: boolean
  chart: { title: string; points: ChartPoint[]; caption: string; markNote: string | null }
  allTime: { saves: number; reviews: number }
  storefront: {
    views: number
    clicks: number
    top: InsightItem[]
    /** The window starts before Item Clicks were recorded. */
    clicksNote: string | null
  } | null
  postings: InsightItem[]
  insightsFailed: boolean
  posts: { views: number; clicks: number } | null
  locked: { lines: string[]; href: string } | null
  explain: ReactNode
}

function Figures({ items }: { items: { label: string; value: number; sub?: string }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-4">
      {items.map((f) => (
        <div key={f.label} className="flex min-w-0 flex-col gap-1">
          <dt className="font-subhead text-sm text-charcoal">{f.label}</dt>
          <dd className="font-headline text-[30px] font-medium leading-[1.05] text-ink tabular-nums">
            {f.value.toLocaleString('en-US')}
          </dd>
          {f.sub && <dd className="font-subhead text-[13px] text-charcoal">{f.sub}</dd>}
        </div>
      ))}
    </dl>
  )
}

function views(n: number): string {
  return `${n.toLocaleString('en-US')} ${n === 1 ? 'view' : 'views'}`
}

function taps(n: number): string {
  return `${n.toLocaleString('en-US')} ${n === 1 ? 'tap' : 'taps'}`
}

function BusiestCard({
  busiest,
  span,
  happeningNow,
  pageId,
}: {
  busiest: BusiestDay
  span: string
  happeningNow: boolean
  pageId: string
}) {
  const { day, dayBefore, avg, rest } = busiest
  const what = happeningNow ? 'a new photo or a Happening Now update' : 'a new photo'
  return (
    <Card title={`${day}s Have the Most Page Views`} titleId="insights-busiest">
      <p className="max-w-[60ch] font-body text-base text-ink" data-testid="insights-busiest">
        Over the last {span}, {day}s averaged {avg.toLocaleString('en-US')} page{' '}
        {avg === 1 ? 'view' : 'views'}. Other days averaged {rest.toLocaleString('en-US')}. Post{' '}
        {what} on {dayBefore} so it is up for {day}.
      </p>
      <div className="mt-4">
        <Link
          href={happeningNow ? `/dashboard/pages/${pageId}/posts` : `/dashboard/pages/${pageId}/media`}
          className={BTN_SECONDARY}
        >
          {happeningNow ? `Post Before ${day}` : `Add a Photo Before ${day}`}
        </Link>
      </div>
    </Card>
  )
}

function EmptyInsights({
  page,
  heading,
  seenBefore,
}: {
  page: InsightsPage
  heading: string
  seenBefore: boolean
}) {
  const live = page.status === 'published' && !!page.publicPath
  if (!live) {
    return (
      <EmptyState
        heading="h3"
        title="Your Numbers Start Once Your Page Is Live"
        body="Your page isn't live yet, so no one can open it. Visits, saves and shares show here after it goes live."
        actions={
          <Link href={`/dashboard/pages/${page.id}/edit`} className={BTN_PRIMARY}>
            Finish Your Page
          </Link>
        }
      />
    )
  }
  return (
    <EmptyState
      heading="h3"
      title={seenBefore ? `No Page Views in the ${heading}` : 'Your Numbers Start with Your First Visit'}
      body={
        seenBefore
          ? 'Your page has had visits before, just none in this period. Try a longer range, or share your page to bring people back.'
          : 'Your page is live, but no one has opened it yet. Sharing the link with regulars is the fastest way to get the first visits.'
      }
      actions={
        <>
          <OwnerShareButton
            listingId={page.id}
            listingName={page.name}
            listingSlug={page.slug}
            publicPath={page.publicPath!}
            categoryName={page.categoryName}
            cityName={page.cityName}
            testId="insights-share-page"
            className={BTN_PRIMARY}
          >
            Share Your Page <Share2 className="size-4" aria-hidden="true" />
          </OwnerShareButton>
          <Link href={`/dashboard/pages/${page.id}/media`} className={TEXT_LINK}>
            Add Photos to Your Page
          </Link>
        </>
      }
    />
  )
}

export function InsightsView(props: InsightsViewProps) {
  const { page, state, heading, span } = props
  const empty = state === 'empty'
  const allTimeShown = !empty || props.allTime.saves > 0 || props.allTime.reviews > 0
  const storefront = props.storefront

  return (
    <div className={PAGE} data-testid="insights-page" data-state={state}>
      <PageHeader
        eyebrow={`My Business · ${page.name}`}
        title="Insights"
        sub="How members find your page and what they do there."
        actions={props.periodToggle}
      />

      {!empty && props.busiest && (
        <BusiestCard
          busiest={props.busiest}
          span="30 days"
          happeningNow={props.happeningNow}
          pageId={page.id}
        />
      )}

      {/* The period heading stays in Empty too: it names the range the chips chose (TA-16). */}
      <section aria-labelledby="insights-period" className="flex flex-col gap-3">
        <div>
          <h2
            id="insights-period"
            className="font-headline text-[24px] font-medium leading-[1.2] text-ink"
          >
            {heading}
          </h2>
          {!empty && props.compareLater && (
            <p className="mt-1 font-body text-base text-charcoal">{props.compareLater}</p>
          )}
        </div>
        {empty ? (
          <EmptyInsights page={page} heading={heading} seenBefore={!!props.seenBefore} />
        ) : (
          <StatGrid stats={props.stats} />
        )}
      </section>

      {!empty && (
        <Card title={props.chart.title} titleId="insights-chart">
          <PageViewsChart
            points={props.chart.points}
            caption={props.chart.caption}
            markNote={props.chart.markNote}
          />
        </Card>
      )}

      {(allTimeShown || storefront) && (
        <div className="grid gap-6 md:grid-cols-2">
          {allTimeShown && (
            <Card
              title="All Time"
              titleId="insights-all-time"
              sub="Saves is how many saves the page has now. It drops when someone unsaves."
            >
              <Figures
                items={[
                  { label: 'Saves', value: props.allTime.saves },
                  { label: 'Reviews', value: props.allTime.reviews },
                ]}
              />
            </Card>
          )}
          {storefront && !empty && (
            <Card
              title="Storefront"
              titleId="insights-storefront"
              sub={`Last ${span}. Item clicks are also inside Taps on Your Page.`}
            >
              <Figures
                items={[
                  { label: 'Item Views', value: storefront.views },
                  { label: 'Item Clicks', value: storefront.clicks },
                ]}
              />
              <h3 className="mt-5 font-subhead text-base font-semibold text-ink">Top Items</h3>
              {storefront.clicks > 0 && storefront.top.length > 0 ? (
                <ol className="mt-2 flex flex-col divide-y divide-[#E7E6EB]">
                  {storefront.top.map((item, i) => (
                    <li
                      key={item.id}
                      className="flex min-h-11 items-center justify-between gap-3 py-2 font-body text-base text-ink"
                    >
                      <span className="min-w-0 truncate">
                        {i + 1}. {item.name}
                      </span>
                      <span className="shrink-0 text-charcoal tabular-nums">{views(item.views)}</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-2 font-body text-base text-charcoal">
                  Top items show after your first clicks.
                </p>
              )}
              {storefront.clicksNote && (
                <p className="mt-3 font-subhead text-[13px] text-charcoal">{storefront.clicksNote}</p>
              )}
            </Card>
          )}
        </div>
      )}

      {!empty && props.postings.length > 0 && (
        <Card
          title={props.postings.some((p) => p.kind === 'job') ? 'Events and Jobs' : 'Events'}
          titleId="insights-postings"
          sub={`Last ${span}. Posted from this page. Taps count the website, call and directions links on each one.`}
        >
          <ul className="flex flex-col divide-y divide-[#E7E6EB]">
            {props.postings.map((item) => (
              <li
                key={item.id}
                className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 font-body text-base text-ink"
              >
                <span className="min-w-0 truncate">{item.name}</span>
                <span className="shrink-0 text-charcoal tabular-nums">
                  {views(item.views)} · {taps(item.clicks)}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {props.insightsFailed && (
        <Notice>Storefront, event and job numbers could not load right now. Try again in a minute.</Notice>
      )}

      {!empty && props.posts && (
        <Card title="Happening Now" titleId="insights-posts" sub={`Last ${span}.`}>
          <Figures
            items={[
              { label: 'Post Views', value: props.posts.views, sub: 'On your page' },
              { label: 'Post Clicks', value: props.posts.clicks },
            ]}
          />
        </Card>
      )}

      {!empty && props.explain}

      {props.locked && (
        <Card title="Advanced Analytics Comes with Growth" titleId="insights-locked">
          <ul className="flex list-disc flex-col gap-1 pl-5 font-body text-base text-ink">
            {props.locked.lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <div className="mt-4">
            <Link href={props.locked.href} className={BTN_SECONDARY}>
              See Plans
            </Link>
          </div>
        </Card>
      )}
    </div>
  )
}

/** Free plan: no page views (DR-008 keeps the lock), in the new look. */
export function InsightsLocked({ page, href }: { page: { name: string }; href: string }) {
  return (
    <div className={PAGE} data-testid="insights-page" data-state="locked">
      <PageHeader eyebrow={`My Business · ${page.name}`} title="Insights" />
      <EmptyState
        title="Analytics Is a Paid Feature"
        body="Upgrade to Starter or above to see page views, taps, saves, shares and how they change by day."
        actions={
          <Link href={href} className={BTN_PRIMARY}>
            View Upgrade Options
          </Link>
        }
      />
    </div>
  )
}
