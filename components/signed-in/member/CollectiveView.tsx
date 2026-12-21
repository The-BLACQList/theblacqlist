import Link from 'next/link'
import { Plus } from 'lucide-react'

import { Card } from '@/components/signed-in/kit/Card'
import { EmptyState } from '@/components/signed-in/kit/EmptyState'
import { Notice } from '@/components/signed-in/kit/Notice'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import type { Stat } from '@/components/signed-in/kit/StatTile'
import { AGGREGATE_MIN_TRANSACTIONS, type CommunityTotals } from '@/lib/spend/aggregate-privacy'
import { formatDollars } from '@/lib/spend/personal-spend'

import { BTN_PRIMARY, BTN_SECONDARY, PAGE } from './look'
import { ShareBar } from './ShareBar'
import { TileRow } from './SpendingView'

/** One named row the page already publishes (at or over the threshold). */
export interface CollectiveRow {
  entity_id: string
  name: string
  total_amount_cents: number
  transaction_count: number
}

const NEW = '/account/receipts/new'

const receipts = (n: number) => `${n.toLocaleString('en-US')} ${n === 1 ? 'receipt' : 'receipts'}`

function TopList({ id, title, rows }: { id: string; title: string; rows: CollectiveRow[] }) {
  if (!rows.length) return null
  const top = rows[0]?.total_amount_cents ?? 0
  return (
    <Card title={title} titleId={id}>
      <ol className="flex flex-col gap-4" data-testid={id}>
        {rows.map((r, i) => (
          <li key={r.entity_id} className="flex gap-3">
            <span className="w-5 shrink-0 pt-0.5 text-right font-subhead text-sm text-charcoal tabular-nums">
              {i + 1}
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <p className="min-w-0 break-words font-subhead text-base font-semibold text-ink">
                  {r.name}
                </p>
                <p className="whitespace-nowrap font-subhead text-base text-ink tabular-nums">
                  {formatDollars(r.total_amount_cents)}
                </p>
              </div>
              <ShareBar pct={top > 0 ? (r.total_amount_cents / top) * 100 : 0} />
              <p className="font-subhead text-sm text-charcoal">{receipts(r.transaction_count)}</p>
            </div>
          </li>
        ))}
      </ol>
    </Card>
  )
}

/**
 * Ticket 421: The Collective on the Data template. Shown only while
 * FEATURE_SIGNED_IN_REFRESH is on; the page keeps today's markup otherwise.
 * The page does every read and every threshold check, unchanged: `totals` is
 * null below AGGREGATE_MIN_TRANSACTIONS counted receipts, and the top lists
 * hold only rows at or over it. This view never sums or counts on its own.
 * Today's dark hero becomes two StatTiles (the Data template has no dark
 * block); bars are Ink on the outlined track, scaled to each list's top row,
 * with every value written as text (rules 22, 23).
 */
export function CollectiveView({
  totals,
  topBusinesses,
  topCities,
  topCategories,
}: {
  totals: CommunityTotals | null
  topBusinesses: CollectiveRow[]
  topCities: CollectiveRow[]
  topCategories: CollectiveRow[]
}) {
  const header = (
    <PageHeader
      eyebrow="My Account"
      title="The Collective"
      sub="Community totals showing how people on The BLACQList support the businesses on the list. No personal data is attached to these totals."
      actions={
        totals ? (
          <Link href={NEW} className={BTN_PRIMARY}>
            <Plus className="size-4" aria-hidden="true" />
            Add a Receipt
          </Link>
        ) : undefined
      }
    />
  )
  const privacy = (
    <Notice>
      All totals are aggregated. Individual receipts are never shown publicly. Users who opt out
      are excluded from community totals.
    </Notice>
  )

  if (!totals) {
    return (
      <div className={PAGE} data-testid="collective-view" data-state="empty">
        {header}
        <EmptyState
          title={`Totals Show at ${AGGREGATE_MIN_TRANSACTIONS} Receipts`}
          body={`That means ${AGGREGATE_MIN_TRANSACTIONS} counted receipts from everyone together. Add one from a business on the list to help build The Collective.`}
          actions={
            <Link href={NEW} className={BTN_PRIMARY}>
              <Plus className="size-4" aria-hidden="true" />
              Add a Receipt
            </Link>
          }
        />
        {privacy}
      </div>
    )
  }

  const hasBreakdowns = topBusinesses.length > 0 || topCities.length > 0 || topCategories.length > 0
  const stats: Stat[] = [
    {
      label: 'Total Spent by The Collective',
      value: formatDollars(totals.amountCents),
      sub: 'Counted receipts from everyone, all time',
    },
    {
      label: 'Counted Receipts',
      value: totals.receipts,
      sub: 'Submitted by our community, all time',
    },
  ]

  return (
    <div className={PAGE} data-testid="collective-view" data-state={hasBreakdowns ? 'filled' : 'thin'}>
      {header}

      <section aria-labelledby="collective-totals">
        <h2 id="collective-totals" className="sr-only">
          Community Totals
        </h2>
        <TileRow stats={stats} />
      </section>

      {hasBreakdowns ? (
        <div className="grid grid-cols-1 gap-4 md:gap-6 lg:grid-cols-2 [&>*]:min-w-0">
          <TopList id="collective-businesses" title="Top Businesses" rows={topBusinesses} />
          <TopList id="collective-cities" title="Top Cities" rows={topCities} />
          <TopList id="collective-categories" title="Top Categories" rows={topCategories} />
        </div>
      ) : (
        <EmptyState
          title="No Breakdowns Yet"
          body={`Spend breaks down by business, city, and category once an approved receipt is matched to a business on The BLACQList, and once ${AGGREGATE_MIN_TRANSACTIONS} or more transactions are behind that business or city. A receipt that wasn't matched, or that sits below the threshold, still counts toward the total above.`}
          actions={
            <Link href="/account/receipts" className={BTN_SECONDARY}>
              View Your Receipts
            </Link>
          }
        />
      )}

      {privacy}
    </div>
  )
}
