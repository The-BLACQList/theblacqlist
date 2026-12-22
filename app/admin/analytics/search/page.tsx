import { Download } from 'lucide-react'
import { AdminEmpty, AdminTable } from '@/components/admin/AdminKit'
import { SECTION } from '@/components/admin/adminClasses'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { requireAdmin } from '@/lib/admin/guard'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/server'
import { SearchFilters } from './_components/SearchFilters'

interface Props {
  searchParams: Promise<{ period?: string; city?: string }>
}

const VALID_PERIODS = ['7d', '30d', '90d'] as const
type Period = (typeof VALID_PERIODS)[number]

const PERIOD_DAYS: Record<Period, number> = { '7d': 7, '30d': 30, '90d': 90 }

const PLAIN_TABLE = {
  table: 'w-full text-sm min-w-[480px]',
  panel: 'rounded-xl border border-charcoal/10 bg-white overflow-x-auto',
  head: 'px-4 py-2.5 font-subhead text-xs text-charcoal-soft uppercase tracking-wide',
  cell: 'px-4 py-2.5',
  row: 'hover:bg-[#f9f9fb]',
}
const PLAIN_EMPTY = 'rounded-xl border border-charcoal/10 bg-white overflow-hidden'
const RANK = 'font-body text-xs text-charcoal-faint look-new:text-sm look-new:text-charcoal'
const NUMBER =
  'font-body text-sm text-charcoal-soft look-new:font-subhead look-new:tabular-nums look-new:text-charcoal'

function SectionHeading({ children }: { children: React.ReactNode }) {
  return <h2 className={`${SECTION} mb-3`}>{children}</h2>
}

export default async function SearchAnalyticsPage({ searchParams }: Props) {
  await requireAdmin()
  const { period: periodParam, city: cityParam } = await searchParams

  const period: Period = VALID_PERIODS.includes(periodParam as Period)
    ? (periodParam as Period)
    : '30d'
  const citySlug = typeof cityParam === 'string' && cityParam.length > 0 ? cityParam : null

  const now = new Date()
  const since = new Date(now.getTime() - PERIOD_DAYS[period] * 24 * 60 * 60 * 1000).toISOString()

  const supabase = await createClient()
  const service = createServiceClient()

  // Resolve city slug → city_id
  const cityRow = citySlug
    ? await service.from('cities').select('id, name').eq('slug', citySlug).maybeSingle()
    : null
  const cityId = cityRow?.data?.id ?? null

  // Only zero-result searches are logged (ticket 142, founder 2026-10-20), so
  // this page reads search_events directly and has no "top queries" table: it
  // would show the same rows under a wrong name. The two RPCs this page used to
  // try first (get_top_search_queries_filtered, get_zero_result_queries) were
  // never defined in any migration, so every load errored into this path anyway.
  let zeroQuery = service
    .from('search_events')
    .select('query, created_at')
    .eq('result_count', 0)
    .gte('created_at', since)
  if (cityId) zeroQuery = zeroQuery.eq('city_id', cityId)

  const [zeroResult, citiesResult] = await Promise.all([
    zeroQuery.limit(5000),
    supabase.from('cities').select('slug, name').order('name'),
  ])

  type ZeroQueryRow = { query: string; count: number; last_searched: string }
  const byQuery: Record<string, { count: number; last: string }> = {}
  for (const row of zeroResult.data ?? []) {
    const seen = byQuery[row.query]
    if (!seen) byQuery[row.query] = { count: 1, last: row.created_at }
    else {
      seen.count++
      if (row.created_at > seen.last) seen.last = row.created_at
    }
  }
  const zeroQueries: ZeroQueryRow[] = Object.entries(byQuery)
    .map(([query, { count, last }]) => ({ query, count, last_searched: last }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 50)
  const loadFailed = Boolean(zeroResult.error)

  const cities = citiesResult.data ?? []

  const exportParams = new URLSearchParams()
  exportParams.set('period', period)
  if (citySlug) exportParams.set('city', citySlug)

  return (
    <div className="space-y-8">
      <PageHeader
        title="Search Analytics"
        sub="Searches that found nothing: the gaps in the directory. Logged without who searched, and deleted after 90 days."
        back={{ href: '/admin/analytics', label: 'Analytics' }}
        plain={{ back: 'small' }}
      />

      {/* Filters */}
      <SearchFilters cities={cities} period={period} city={citySlug ?? ''} />

      {/* Zero-result queries */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <SectionHeading>
            Zero-Result Queries, Last {PERIOD_DAYS[period]} Days
            {cityRow?.data ? ` · ${cityRow.data.name}` : ''}
          </SectionHeading>
          <a
            href={`/api/admin/analytics/search/export?table=zero&${exportParams.toString()}`}
            className="inline-flex items-center gap-1.5 font-subhead text-xs font-semibold text-charcoal-soft hover:text-brand-black transition-colors look-new:min-h-11 look-new:min-w-11 look-new:text-sm look-new:text-amber"
            aria-label="Download zero-result queries as CSV"
          >
            <Download className="size-3" aria-hidden="true" /> CSV
          </a>
        </div>
        {loadFailed ? (
          <p
            role="alert"
            className="rounded-xl border border-charcoal/10 bg-white overflow-hidden font-body text-sm text-charcoal-soft text-center py-8 px-4 look-new:rounded-2xl look-new:border-[#E7E6EB] look-new:text-left look-new:text-base look-new:text-charcoal"
          >
            Couldn&apos;t load search data. Refresh the page to try again.
          </p>
        ) : zeroQueries.length === 0 ? (
          <AdminEmpty
            heading="h3"
            compact
            title="No Empty Searches"
            body="Every search in this period found something."
            plain="No zero-result searches in this period."
            plainBox={PLAIN_EMPTY}
            plainBody="font-body text-sm text-charcoal-soft text-center py-8 px-4"
          />
        ) : (
          <AdminTable
            caption={`Zero-result search queries in the last ${PERIOD_DAYS[period]} days, sorted by frequency`}
            showCaption={false}
            rows={zeroQueries.map((r, i) => ({ ...r, rank: i + 1 }))}
            rowKey={(r) => r.query}
            rowClass={(r) => (r.count > 10 ? 'bg-amber-50 look-new:bg-white' : '')}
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
                  'font-subhead text-sm text-brand-black max-w-xs truncate look-new:max-w-none look-new:whitespace-normal look-new:text-ink',
                cell: (r) => (
                  <>
                    <span title={r.query}>
                      {r.query.length > 80 ? `${r.query.slice(0, 80)}…` : r.query}
                    </span>
                    {r.count > 10 && (
                      <span className="ml-2 font-body text-[10px] text-amber-700 font-semibold look-new:inline-flex look-new:min-h-[26px] look-new:items-center look-new:rounded-full look-new:bg-[#ECEBEF] look-new:px-2.5 look-new:font-subhead look-new:text-[13px] look-new:font-medium look-new:text-ink">
                        <span className="look-new:hidden">High frequency</span>
                        <span className="hidden look-new:inline">Searched Often</span>
                      </span>
                    )}
                  </>
                ),
              },
              {
                key: 'count',
                head: 'Count',
                align: 'right',
                cell: (r) => <span className={NUMBER}>{r.count.toLocaleString()}</span>,
              },
              {
                key: 'last',
                head: 'Last Searched',
                align: 'right',
                hideBelow: 'md',
                cell: (r) => (
                  <span className={NUMBER}>
                    {new Date(r.last_searched).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                    })}
                  </span>
                ),
              },
            ]}
          />
        )}
      </div>
    </div>
  )
}
