import Link from 'next/link'

import { FOCUS_RING } from '@/components/account/refresh/look'
import { AdminTable } from '@/components/admin/AdminKit'
import { Card } from '@/components/signed-in/kit/Card'
import { Disclosure } from '@/components/signed-in/kit/Disclosure'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { StatusPill } from '@/components/signed-in/kit/StatusPill'
import { PageViewsChart, type ChartPoint } from '@/components/signed-in/owner/PageViewsChart'
import type { CityCount } from '@/lib/admin/analyticsCounts'

export interface NightlyRun {
  run_date: string
  listings_processed: number
  duration_ms: number | null
  status: string
  created_at: string
}

export interface AnalyticsData {
  members: number
  places: number
  emptySearches7d: number
  topEmpty: { query: string; count: number }[]
  topPages: { id: string; name: string; city: string | null; views: number }[]
  topCities: CityCount[]
  memberWeeks: { label: string; count: number }[]
  placeWeeks: { label: string; count: number }[]
  runs: NightlyRun[]
}

const LINK = `inline-flex min-h-11 items-center font-subhead text-base font-semibold text-amber underline-offset-4 hover:underline ${FOCUS_RING}`

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="px-5 py-4 md:px-6 md:py-5">
      <dt className="font-subhead text-sm text-charcoal">{label}</dt>
      <dd className="m-0 mt-1 font-headline text-[30px] font-medium leading-[1.05] tabular-nums text-ink md:text-[36px]">
        {value.toLocaleString('en-US')}
      </dd>
    </div>
  )
}

/** Five rows, a name and its count, in the order they rank. */
function TopList({
  id,
  title,
  sub,
  rows,
  none,
  unit,
}: {
  id: string
  title: string
  sub: string
  rows: { key: string; name: string; note?: string | null; count: number; href?: string }[]
  none: string
  /** Read after the number by a screen reader: "searches". */
  unit: string
}) {
  return (
    <Card title={title} titleId={id} sub={sub}>
      {rows.length === 0 ? (
        <p className="font-body text-base text-charcoal">{none}</p>
      ) : (
        <ol className="m-0 -mb-3 list-none divide-y divide-[#E7E6EB] p-0">
          {rows.map((r) => (
            <li key={r.key} className="flex items-center justify-between gap-4 py-1.5">
              <span className="flex min-h-11 min-w-0 flex-col justify-center">
                {r.href ? (
                  <Link
                    href={r.href}
                    className={`inline-flex min-h-11 items-center font-subhead text-base text-ink underline-offset-4 [overflow-wrap:anywhere] hover:underline ${FOCUS_RING}`}
                  >
                    {r.name}
                  </Link>
                ) : (
                  <span className="font-subhead text-base text-ink [overflow-wrap:anywhere]">
                    {r.name}
                  </span>
                )}
                {r.note && <span className="font-subhead text-sm text-charcoal">{r.note}</span>}
              </span>
              <span className="shrink-0 font-subhead text-base font-semibold tabular-nums text-ink">
                {r.count.toLocaleString('en-US')}
                <span className="sr-only"> {unit}</span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  )
}

const points = (weeks: { label: string; count: number }[]): ChartPoint[] =>
  weeks.map((w, i) => ({
    key: `${i}-${w.label}`,
    title: `Week Ending ${w.label}`,
    short: w.label,
    value: w.count,
  }))

const seconds = (ms: number | null) =>
  ms === null ? 'Not Recorded' : `${(ms / 1000).toFixed(1)} seconds`

/**
 * Ticket 427, rule 38 (S06): every number says what it counts and for how long.
 * The board has the three stats and the three lists. The weekly charts, the
 * nightly count log and the Site Tour file are today's, kept below them.
 */
export function AnalyticsNew({ data }: { data: AnalyticsData }) {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Admin · Insights"
        title="Analytics"
        sub="Counts across The BLACQList. Each number says what it counts and for how long."
        actions={
          <Link href="/admin/analytics/search" className={LINK}>
            Search Analytics
          </Link>
        }
      />

      <dl className="m-0 grid divide-y divide-[#E7E6EB] rounded-2xl border border-[#E7E6EB] bg-white md:grid-cols-3 md:divide-x md:divide-y-0">
        <Stat label="Members · All Time" value={data.members} />
        <Stat label="Places Listed · All Time" value={data.places} />
        <Stat label="Searches With No Match · 7 Days" value={data.emptySearches7d} />
      </dl>

      <div className="grid gap-4 lg:grid-cols-3">
        <TopList
          id="empty-searches"
          title="Top Empty Searches"
          sub="Last 30 days. Places or categories to add next."
          none="No empty searches in the last 30 days."
          unit="searches"
          rows={data.topEmpty.map((q) => ({ key: q.query, name: q.query, count: q.count }))}
        />
        <TopList
          id="viewed-pages"
          title="Most Viewed Pages"
          sub="Last 30 days."
          none="No page views in the last 30 days."
          unit="page views"
          rows={data.topPages.map((p) => ({
            key: p.id,
            name: p.name,
            note: p.city,
            count: p.views,
            href: `/admin/entities/${p.id}`,
          }))}
        />
        <TopList
          id="top-cities"
          title="Top Cities by Listings"
          sub="All time."
          none="No places listed yet."
          unit="places listed"
          rows={data.topCities.map((c) => ({ key: c.slug, name: c.name, count: c.count }))}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="New Members per Week" titleId="member-weeks" sub="Last 8 weeks.">
          <PageViewsChart
            points={points(data.memberWeeks)}
            caption="New Members per Week, Last 8 Weeks"
            words={{
              step: 'Week',
              value: 'New Members',
              when: 'in the week ending',
              none: 'No new members in the last 8 weeks.',
            }}
          />
        </Card>
        <Card title="New Places per Week" titleId="place-weeks" sub="Last 13 weeks.">
          <PageViewsChart
            points={points(data.placeWeeks)}
            caption="New Places per Week, Last 13 Weeks"
            words={{
              step: 'Week',
              value: 'New Places',
              when: 'in the week ending',
              none: 'No new places in the last 13 weeks.',
            }}
          />
        </Card>
      </div>

      <Card as="div">
        <Disclosure label="Nightly Count and Site Tour File">
          <p className="font-body text-base text-charcoal">
            Page views are added up once a night. These are the last {data.runs.length || 5} runs.
          </p>
          {data.runs.length === 0 ? (
            <p className="font-body text-base text-ink">The nightly count has not run yet.</p>
          ) : (
            <AdminTable
              caption="Nightly Count"
              showCaption={false}
              rows={data.runs}
              rowKey={(r) => r.created_at}
              columns={[
                { key: 'date', head: 'Date', rowHeader: true, cell: (r) => r.run_date },
                {
                  key: 'pages',
                  head: 'Pages Counted',
                  align: 'right',
                  cell: (r) => r.listings_processed.toLocaleString('en-US'),
                },
                {
                  key: 'time',
                  head: 'Took',
                  align: 'right',
                  cell: (r) => seconds(r.duration_ms),
                },
                {
                  key: 'status',
                  head: 'Status',
                  cell: (r) => (
                    <StatusPill
                      status={r.status}
                      kind={
                        r.status === 'success' ? 'done' : r.status === 'failed' ? 'no' : 'waiting'
                      }
                    />
                  ),
                },
              ]}
            />
          )}
          <div>
            <a
              href="/api/admin/analytics/site-tour/export?period=30d"
              download
              className={LINK}
            >
              Download Site Tour CSV
            </a>
            <p className="font-body text-base text-charcoal">
              Daily totals by path, step and button, last 30 days.
            </p>
          </div>
        </Disclosure>
      </Card>
    </div>
  )
}
