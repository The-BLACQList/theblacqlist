import type { Metadata } from 'next'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { AdminEmpty, AdminTable } from '@/components/admin/AdminKit'
import { CELL, NOTE, PANEL, SECTION, STAT } from '@/components/admin/adminClasses'
import { AnalyticsNew } from '@/components/admin/refresh/AnalyticsNew'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { StatusPill, type StatusKind } from '@/components/signed-in/kit/StatusPill'
import {
  countByCity,
  countEmptySearches,
  countPlacesListed,
  getEmptySearches,
  readAll,
  readCityRows,
} from '@/lib/admin/analyticsCounts'
import { requireAdmin } from '@/lib/admin/guard'
import { isFeatureEnabled } from '@/lib/env'
import { createServiceClient } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Analytics' }

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatDuration(ms: number | null): string {
  if (ms === null) return '—'
  if (ms < 1000) return `${ms}ms`
  return `${(ms / 1000).toFixed(1)}s`
}

function weekLabel(weeksAgo: number): string {
  const d = new Date()
  d.setDate(d.getDate() - weeksAgo * 7)
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

function buildWeeklyBuckets(
  rows: { created_at: string }[],
  numWeeks: number
): { label: string; count: number }[] {
  const now = Date.now()
  const MS_PER_WEEK = 7 * 24 * 60 * 60 * 1000
  const buckets = Array.from({ length: numWeeks }, (_, i) => ({
    label: weekLabel(numWeeks - 1 - i),
    count: 0,
  }))

  for (const row of rows) {
    const ageMs = now - new Date(row.created_at).getTime()
    const weeksAgo = Math.floor(ageMs / MS_PER_WEEK)
    const idx = numWeeks - 1 - weeksAgo
    if (idx >= 0 && idx < numWeeks) {
      buckets[idx]!.count++
    }
  }
  return buckets
}

function buildPublishedWeeklyBuckets(
  rows: { published_at: string }[],
  numWeeks: number
): { label: string; count: number }[] {
  const now = Date.now()
  const MS_PER_WEEK = 7 * 24 * 60 * 60 * 1000
  const buckets = Array.from({ length: numWeeks }, (_, i) => ({
    label: weekLabel(numWeeks - 1 - i),
    count: 0,
  }))
  for (const row of rows) {
    const ageMs = now - new Date(row.published_at).getTime()
    const weeksAgo = Math.floor(ageMs / MS_PER_WEEK)
    const idx = numWeeks - 1 - weeksAgo
    if (idx >= 0 && idx < numWeeks) {
      buckets[idx]!.count++
    }
  }
  return buckets
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function StatCard({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className={`${PANEL} px-5 py-4`}>
      <p className={STAT.label}>{label}</p>
      <p className={STAT.value}>{value}</p>
      {sub && <p className={STAT.sub}>{sub}</p>}
    </div>
  )
}

function TrendBar({
  count,
  max,
  label,
  named,
}: {
  count: number
  max: number
  label: string
  /** The new look writes every fourth date, at a size people can read. */
  named: boolean
}) {
  const pct = max > 0 ? Math.round((count / max) * 100) : 0
  return (
    <div className="flex flex-col items-center gap-1 flex-1 min-w-0" title={`${label}: ${count}`}>
      <div className="w-full flex items-end justify-center" style={{ height: 56 }}>
        <div
          className="w-full bg-amber-gold/70 rounded-t-sm"
          style={{ height: `${Math.max(pct, count > 0 ? 4 : 0)}%` }}
        />
      </div>
      <span className={`font-body text-[9px] text-charcoal-faint truncate w-full text-center look-new:flex look-new:justify-center look-new:overflow-visible look-new:whitespace-nowrap look-new:font-subhead look-new:text-xs look-new:text-charcoal ${named ? '' : 'look-new:invisible'}`}>
        {label}
      </span>
    </div>
  )
}

function SectionHeading({ children }: { children: React.ReactNode }) {
  return (
    <h2 className={`${SECTION} mb-3`}>
      {children}
    </h2>
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────

const PLAIN_TABLE = {
  head: 'px-4 py-2.5 font-subhead text-xs text-charcoal-soft uppercase tracking-wide',
  cell: 'px-4 py-2.5',
  row: 'hover:bg-[#f9f9fb]',
}
const PLAIN_EMPTY = 'rounded-xl border border-charcoal/10 bg-white overflow-hidden'
const PLAIN_NO_RUNS = 'No aggregation runs yet. Run SELECT aggregate_entity_analytics() in the SQL editor.'
const RANK = 'font-body text-xs text-charcoal-faint look-new:text-sm look-new:text-charcoal'
const NUMBER =
  'font-body text-sm text-charcoal-soft look-new:font-subhead look-new:tabular-nums look-new:text-charcoal'
const QUERY =
  'font-subhead text-sm text-brand-black look-new:break-words look-new:text-ink look-new:max-md:text-base'
const JOB_KIND: Record<string, StatusKind> = { success: 'done', failed: 'no' }
const JOB_CHIP: Record<string, string> = {
  success: 'bg-green-50 text-green-700 border border-green-200',
  failed: 'bg-red-50 text-red-700 border border-red-200',
}

export default async function AdminAnalyticsPage() {
  await requireAdmin()
  // Counts across every member, so they read past row security: the admin's own
  // login sees one profile, its own. requireAdmin() above is the gate.
  const service = createServiceClient()

  const now = new Date()
  const since7d = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString()
  const since56d = new Date(now.getTime() - 56 * 24 * 60 * 60 * 1000).toISOString()
  const since90d = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000).toISOString()
  const since7dDate = since7d.slice(0, 10)

  const [
    totalUsersResult,
    recentProfilesResult,
    totalClaimsResult,
    claimsWeekResult,
    totalSavesResult,
    savesWeekResult,
    searchesWeekResult,
    pageViewsWeekResult,
    topListingsResult,
    topQueriesResult,
    jobLogResult,
    recentListingsResult,
    cityRows,
  ] = await Promise.all([
    service.from('profiles').select('id', { count: 'exact', head: true }),

    readAll<{ created_at: string }>((from, to) =>
      service
        .from('profiles')
        .select('created_at')
        .gte('created_at', since56d)
        .order('created_at', { ascending: true })
        .order('id')
        .range(from, to)
    ),

    service.from('claims').select('id', { count: 'exact', head: true }),

    service.from('claims').select('id', { count: 'exact', head: true }).gte('created_at', since7d),

    service.from('saves').select('id', { count: 'exact', head: true }),

    service.from('saves').select('id', { count: 'exact', head: true }).gte('created_at', since7d),

    service
      .from('search_events')
      .select('id', { count: 'exact', head: true })
      .gte('created_at', since7d),

    service.from('entity_analytics_daily').select('page_views').gte('snapshot_date', since7dDate),

    // New functions not yet in generated types — cast through any
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (service as any).rpc('get_top_listings_by_views', { limit_n: 10, days_back: 30 }),

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (service as any).rpc('get_top_search_queries', { limit_n: 10, days_back: 30 }),

    // analytics_job_log not yet in generated types — cast through any
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (service.from('analytics_job_log' as any) as any)
      .select('run_date, listings_processed, duration_ms, status, created_at')
      .order('created_at', { ascending: false })
      .limit(5),

    // New listings per week — last 90 days (for listing growth chart)
    readAll<{ published_at: string | null }>((from, to) =>
      service
        .from('listings')
        .select('published_at')
        .eq('status', 'published')
        .is('deleted_at', null)
        .gte('published_at', since90d)
        .not('published_at', 'is', null)
        .order('id')
        .range(from, to)
    ),

    // City leaderboard: every published listing, not the first 1,000 (ticket 427)
    readCityRows(service),
  ])

  const totalUsers = totalUsersResult.count ?? 0
  const totalClaims = totalClaimsResult.count ?? 0
  const claimsWeek = claimsWeekResult.count ?? 0
  const totalSaves = totalSavesResult.count ?? 0
  const savesWeek = savesWeekResult.count ?? 0
  const searchesWeek = searchesWeekResult.count ?? 0

  const pageViewsWeek = (pageViewsWeekResult.data ?? []).reduce(
    (sum, r) => sum + (r.page_views ?? 0),
    0
  )

  const recentProfiles = recentProfilesResult
  const weeklyBuckets = buildWeeklyBuckets(recentProfiles, 8)
  const maxWeekCount = Math.max(...weeklyBuckets.map((b) => b.count), 1)

  const topListings = ((topListingsResult.data as unknown) ?? []) as {
    listing_id: string
    listing_name: string
    city_name: string | null
    total_views: number
  }[]

  const topQueries = ((topQueriesResult.data as unknown) ?? []) as {
    query: string
    search_count: number
    avg_results: number | null
  }[]

  const jobLog = ((jobLogResult.data as unknown) ?? []) as {
    run_date: string
    listings_processed: number
    duration_ms: number | null
    status: string
    created_at: string
  }[]

  const lastJob = jobLog[0]

  // Listing growth — new listings per week over last 13 weeks
  const recentListings = recentListingsResult as { published_at: string }[]
  const listingGrowthBuckets = buildPublishedWeeklyBuckets(recentListings, 13)
  const maxListingCount = Math.max(...listingGrowthBuckets.map((b) => b.count), 1)

  const cityCounts = countByCity(cityRows)
  const totalListings = cityCounts.reduce((s, c) => s + c.count, 0)
  const cityLeaderboard = cityCounts.slice(0, 10)

  if (isFeatureEnabled('signedInRefresh')) {
    const since30d = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString()
    const [places, emptySearches7d, topEmpty] = await Promise.all([
      countPlacesListed(),
      countEmptySearches(since7d),
      getEmptySearches(since30d),
    ])
    return (
      <AnalyticsNew
        data={{
          members: totalUsers,
          places,
          emptySearches7d,
          topEmpty,
          topPages: topListings.slice(0, 5).map((l) => ({
            id: l.listing_id,
            name: l.listing_name,
            city: l.city_name,
            views: l.total_views,
          })),
          topCities: cityCounts.slice(0, 5),
          memberWeeks: weeklyBuckets,
          placeWeeks: listingGrowthBuckets,
          runs: jobLog,
        }}
      />
    )
  }

  return (
    <div className="space-y-8">
      <PageHeader title="Analytics" sub="Platform-level activity and growth metrics." />

      {/* Platform health */}
      <div>
        <SectionHeading>Platform Health</SectionHeading>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          <StatCard label="Registered Users" value={totalUsers.toLocaleString()} />
          <StatCard
            label="Total Claims"
            value={totalClaims.toLocaleString()}
            sub={`+${claimsWeek} this week`}
          />
          <StatCard
            label="Total Saves"
            value={totalSaves.toLocaleString()}
            sub={`+${savesWeek} this week`}
          />
          <StatCard label="Searches" value={searchesWeek.toLocaleString()} sub="this week" />
          <StatCard label="Page Views" value={pageViewsWeek.toLocaleString()} sub="this week" />
          <StatCard
            label="Last Aggregation"
            value={lastJob ? lastJob.run_date : '—'}
            sub={lastJob ? lastJob.status : 'no runs yet'}
          />
        </div>
      </div>

      {/* Weekly registrations chart */}
      <div>
        <SectionHeading>New Registrations — Last 8 Weeks</SectionHeading>
        <div className={`${PANEL} px-5 py-5`}>
          <div className="flex items-end gap-1 w-full">
            {weeklyBuckets.map((b, i) => (
              <TrendBar
                key={i}
                count={b.count}
                max={maxWeekCount}
                label={b.label}
                named={(weeklyBuckets.length - 1 - i) % 4 === 0}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Top content + top searches */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div>
          <SectionHeading>Top Pages by Views — Last 30 Days</SectionHeading>
          {topListings.length === 0 ? (
            <AdminEmpty
              heading="h3"
              compact
              title="No Page Views Yet"
              body="Views show here after the next nightly count."
              plain="No aggregated data yet. Run a backfill to populate."
              plainBox={PLAIN_EMPTY}
              plainBody="font-body text-sm text-charcoal-soft text-center py-8 px-4"
            />
          ) : (
            <AdminTable
              caption="Top Pages by Views"
              showCaption={false}
              rows={topListings.map((r, i) => ({ ...r, rank: i + 1 }))}
              rowKey={(r) => r.listing_id}
              plain={PLAIN_TABLE}
              columns={[
                {
                  key: 'n',
                  head: '#',
                  headClass: 'w-8',
                  cell: (r) => <span className={RANK}>{r.rank}</span>,
                },
                {
                  key: 'listing',
                  head: 'Listing',
                  rowHeader: true,
                  cell: (r) => (
                    <>
                      <p className="font-subhead text-sm text-brand-black truncate max-w-[180px] look-new:max-w-none look-new:whitespace-normal look-new:break-words look-new:text-ink look-new:max-md:text-base">
                        {r.listing_name}
                      </p>
                      {r.city_name && (
                        <p className={CELL.sub.replace(' mt-0.5', '')}>{r.city_name}</p>
                      )}
                    </>
                  ),
                },
                {
                  key: 'views',
                  head: 'Views',
                  align: 'right',
                  cell: (r) => <span className={NUMBER}>{r.total_views.toLocaleString()}</span>,
                },
              ]}
            />
          )}
        </div>

        <div>
          <SectionHeading>Top Searches — Last 30 Days</SectionHeading>
          {topQueries.length === 0 ? (
            <AdminEmpty
              heading="h3"
              compact
              title="No Searches Yet"
              body="Searches show here as people make them."
              plain="No search data yet."
              plainBox={PLAIN_EMPTY}
              plainBody="font-body text-sm text-charcoal-soft text-center py-8 px-4"
            />
          ) : (
            <AdminTable
              caption="Top Searches"
              showCaption={false}
              rows={topQueries.map((r, i) => ({ ...r, rank: i + 1 }))}
              rowKey={(r) => r.query}
              plain={PLAIN_TABLE}
              columns={[
                {
                  key: 'n',
                  head: '#',
                  headClass: 'w-8',
                  cell: (r) => <span className={RANK}>{r.rank}</span>,
                },
                {
                  key: 'query',
                  head: 'Query',
                  rowHeader: true,
                  cellClass:
                    'truncate max-w-[180px] look-new:max-w-none look-new:whitespace-normal',
                  cell: (r) => <span className={QUERY}>{r.query}</span>,
                },
                {
                  key: 'searches',
                  head: 'Searches',
                  align: 'right',
                  cell: (r) => <span className={NUMBER}>{r.search_count.toLocaleString()}</span>,
                },
                {
                  key: 'results',
                  head: 'Avg Results',
                  align: 'right',
                  hideBelow: 'md',
                  cell: (r) => <span className={NUMBER}>{r.avg_results ?? '—'}</span>,
                },
              ]}
            />
          )}
        </div>
      </div>

      {/* Aggregation job log */}
      <div>
        <SectionHeading>Aggregation Job Log — Last 5 Runs</SectionHeading>
        {jobLog.length === 0 ? (
          <AdminEmpty
            heading="h3"
            compact
            title="No Runs Yet"
            body="The nightly count has not run yet."
            plain={PLAIN_NO_RUNS}
            plainBox={PLAIN_EMPTY}
            plainBody="font-body text-sm text-charcoal-soft text-center py-8 px-4"
          />
        ) : (
          <AdminTable
            caption="Aggregation Job Log"
            showCaption={false}
            rows={jobLog}
            rowKey={(r) => r.created_at}
            plain={PLAIN_TABLE}
            columns={[
              {
                key: 'date',
                head: 'Date',
                rowHeader: true,
                cell: (r) => (
                  <span className="font-body text-sm text-brand-black look-new:font-subhead look-new:text-ink">
                    {r.run_date}
                  </span>
                ),
              },
              {
                key: 'listings',
                head: 'Listings',
                align: 'right',
                cell: (r) => (
                  <span className={NUMBER}>{r.listings_processed.toLocaleString()}</span>
                ),
              },
              {
                key: 'duration',
                head: 'Duration',
                align: 'right',
                cell: (r) => <span className={NUMBER}>{formatDuration(r.duration_ms)}</span>,
              },
              {
                key: 'status',
                head: 'Status',
                cell: (r) => (
                  <StatusPill
                    status={r.status}
                    kind={JOB_KIND[r.status] ?? 'waiting'}
                    plain={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold font-subhead ${JOB_CHIP[r.status] ?? 'bg-yellow-50 text-yellow-700 border border-yellow-200'}`}
                  />
                ),
              },
            ]}
          />
        )}
      </div>

      {/* New listings per week — last 13 weeks */}
      <div>
        <SectionHeading>New Listings per Week — Last 13 Weeks</SectionHeading>
        <div className={`${PANEL} px-5 py-5`}>
          <div className="flex items-end gap-1 w-full">
            {listingGrowthBuckets.map((b, i) => (
              <TrendBar
                key={i}
                count={b.count}
                max={maxListingCount}
                label={b.label}
                named={(listingGrowthBuckets.length - 1 - i) % 4 === 0}
              />
            ))}
          </div>
        </div>
      </div>

      {/* City leaderboard */}
      <div>
        <SectionHeading>Top Cities by Published Listings</SectionHeading>
        {cityLeaderboard.length === 0 ? (
          <AdminEmpty
            heading="h3"
            compact
            title="No Cities Yet"
            body="Cities show here once a listing is published in one."
            plain="No cities with published listings yet."
            plainBox={PLAIN_EMPTY}
            plainBody="font-body text-sm text-charcoal-soft text-center py-8 px-4"
          />
        ) : (
          <AdminTable
            caption="Top Cities by Published Listings"
            showCaption={false}
            rows={cityLeaderboard.map((r, i) => ({ ...r, rank: i + 1 }))}
            rowKey={(r) => r.slug}
            plain={PLAIN_TABLE}
            columns={[
              {
                key: 'n',
                head: '#',
                headClass: 'w-8',
                cell: (r) => <span className={RANK}>{r.rank}</span>,
              },
              {
                key: 'city',
                head: 'City',
                rowHeader: true,
                cell: (r) => <span className={QUERY}>{r.name}</span>,
              },
              {
                key: 'listings',
                head: 'Listings',
                align: 'right',
                cell: (r) => <span className={NUMBER}>{r.count.toLocaleString()}</span>,
              },
              {
                key: 'share',
                head: '% of Total',
                align: 'right',
                hideBelow: 'md',
                cell: (r) => (
                  <span className={NUMBER}>
                    {totalListings > 0 ? `${Math.round((r.count / totalListings) * 100)}%` : '—'}
                  </span>
                ),
              },
            ]}
          />
        )}
      </div>

      {/* Search analytics link */}
      <div>
        <SectionHeading>Search Analytics</SectionHeading>
        <Link href="/admin/analytics/search">
          <div className="rounded-xl border border-charcoal/10 bg-white px-5 py-4 look-new:rounded-2xl look-new:border-[#E7E6EB] look-new:hover:bg-[#F4F4F7] hover:border-amber-gold/40 hover:bg-[#fdfaf4] transition-colors flex items-center justify-between cursor-pointer">
            <div>
              <p className="font-subhead text-sm font-semibold text-brand-black look-new:text-base look-new:text-ink">
                Search Analytics
              </p>
              <p className={`${NOTE} mt-0.5`}>
                Top queries, zero-result queries, city filters, CSV export
              </p>
            </div>
            <ChevronRight className="size-4 text-charcoal-faint shrink-0" aria-hidden="true" />
          </div>
        </Link>
      </div>

      {/* Site tour totals (ticket 280). `download` because it is a file, not a page. */}
      <div>
        <SectionHeading>Site Tour</SectionHeading>
        <a href={'/api/admin/analytics/site-tour/export?period=30d'} download>
          <div className="rounded-xl border border-charcoal/10 bg-white px-5 py-4 look-new:rounded-2xl look-new:border-[#E7E6EB] look-new:hover:bg-[#F4F4F7] hover:border-amber-gold/40 hover:bg-[#fdfaf4] transition-colors flex items-center justify-between cursor-pointer">
            <div>
              <p className="font-subhead text-sm font-semibold text-brand-black look-new:text-base look-new:text-ink">
                Site Tour CSV
              </p>
              <p className={`${NOTE} mt-0.5`}>
                Daily totals by path, step and button, last 30 days
              </p>
            </div>
            <ChevronRight className="size-4 text-charcoal-faint shrink-0" aria-hidden="true" />
          </div>
        </a>
      </div>
    </div>
  )
}
