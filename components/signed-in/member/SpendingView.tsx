import Link from 'next/link'
import { ArrowRight, Plus } from 'lucide-react'

import { Card } from '@/components/signed-in/kit/Card'
import { EmptyState } from '@/components/signed-in/kit/EmptyState'
import { Notice } from '@/components/signed-in/kit/Notice'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { StatTile, type Stat } from '@/components/signed-in/kit/StatTile'
import { FOCUS_RING } from '@/components/account/refresh/look'
import {
  PERSONAL_SPEND_MONTHS,
  formatDollars,
  formatDollarsExact,
  type CategoryBucket,
  type MonthBucket,
  type PersonalSpendTotals,
} from '@/lib/spend/personal-spend'

import { BTN_PRIMARY, BTN_SECONDARY, PAGE, TEXT_LINK } from './look'
import { ShareBar } from './ShareBar'
import { ThinNote } from './ThinNote'

const NEW = '/account/receipts/new'
const LIST = '/account/receipts'

const plural = (n: number, one: string, many: string) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`

/**
 * The tiles grid: two across on a phone, three on desktop. With an odd count
 * the last tile spans the phone row, so nothing sits alone half-width.
 */
export function TileRow({ stats }: { stats: Stat[] }) {
  if (!stats.length) return null
  return (
    <div
      data-kit="stat-grid"
      className={`grid grid-cols-2 gap-3 md:gap-4 ${stats.length >= 3 ? 'md:grid-cols-3' : ''} [&>*:last-child:nth-child(odd)]:col-span-2 md:[&>*:last-child:nth-child(odd)]:col-span-1`}
    >
      {stats.map((s) => (
        <StatTile key={s.label} {...s} />
      ))}
    </div>
  )
}

/**
 * Ticket 421: My Spending on the Data template. Shown only while
 * FEATURE_SIGNED_IN_REFRESH is on; the page keeps today's markup otherwise.
 * Same figures as today (approved receipts only, the 12-month window, the
 * category split); tiles are StatTiles, bars are Ink on the outlined track
 * with every value written as text (rules 22, 23). Empty shows one card and
 * no zero tiles (rule 40).
 */
export function SpendingView({
  totals,
  months,
  categories,
  monthsWithSpend,
  averagePerActiveMonth,
  busiestMonth,
}: {
  totals: PersonalSpendTotals
  months: MonthBucket[]
  categories: CategoryBucket[]
  monthsWithSpend: number
  averagePerActiveMonth: number
  busiestMonth: MonthBucket | null
}) {
  const nothing = totals.approvedReceiptCount === 0 && totals.pendingReceiptCount === 0
  const header = (
    <PageHeader
      eyebrow="My Account"
      title="My Spending"
      sub="Where your support has gone."
      actions={
        nothing ? undefined : (
          <Link href={NEW} className={BTN_PRIMARY}>
            <Plus className="size-4" aria-hidden="true" />
            Add a Receipt
          </Link>
        )
      }
    />
  )
  const privateNote = (
    <p className="font-body text-base text-charcoal">
      This page is private to you. Figures cover approved receipts only, and include receipts you
      excluded from the community aggregate.
    </p>
  )

  if (totals.approvedReceiptCount === 0) {
    const pending = totals.pendingReceiptCount
    return (
      <div className={PAGE} data-testid="spending-view" data-state="empty">
        {header}
        {pending > 0 ? (
          <EmptyState
            title="Nothing Approved Yet"
            body={`You have ${plural(pending, 'receipt', 'receipts')} waiting for review. Your breakdown shows here once ${pending === 1 ? "it's" : "they're"} approved.`}
            actions={
              <Link href={LIST} className={BTN_SECONDARY}>
                View My Receipts
              </Link>
            }
          />
        ) : (
          <EmptyState
            title="No Spending Tracked Yet"
            body="Add a receipt from a Black-owned business and it shows up here, by month and by category, once it's approved."
            actions={
              <Link href={NEW} className={BTN_PRIMARY}>
                <Plus className="size-4" aria-hidden="true" />
                Add Your First Receipt
              </Link>
            }
          />
        )}
        {privateNote}
      </div>
    )
  }

  const thin = totals.approvedReceiptCount === 1
  const maxMonth = Math.max(...months.map((m) => m.amountCents), 0)

  const stats: Stat[] = [
    {
      label: 'Counted Spend',
      value: formatDollars(totals.approvedAmountCents),
      sub: `${plural(totals.approvedReceiptCount, 'approved receipt', 'approved receipts')}, all time`,
    },
    {
      label: 'Businesses Supported',
      value: totals.businessCount,
      sub: 'Matched to a listing on The BLACQList',
    },
  ]
  // A month average needs a month with spend in the window; without one the
  // tile would only say "—", so it is left out.
  if (averagePerActiveMonth > 0) {
    stats.push({
      label: 'Average Month',
      value: formatDollars(averagePerActiveMonth),
      sub: `Across ${plural(monthsWithSpend, 'month', 'months')} with spend, last ${PERSONAL_SPEND_MONTHS} months`,
    })
  }

  return (
    <div className={PAGE} data-testid="spending-view" data-state={thin ? 'thin' : 'filled'}>
      {header}

      <section aria-labelledby="spending-totals" className="flex flex-col gap-4">
        <h2 id="spending-totals" className="sr-only">
          Your Totals
        </h2>
        <TileRow stats={stats} />
        {thin && <ThinNote text="One receipt counted so far." href={NEW} label="Add Another Receipt" />}
      </section>

      {totals.pendingReceiptCount > 0 && (
        <Notice
          action={
            <Link href={LIST} className={TEXT_LINK}>
              View My Receipts
            </Link>
          }
        >
          {plural(totals.pendingReceiptCount, 'receipt is', 'receipts are')} still waiting for review
          and {totals.pendingReceiptCount === 1 ? "isn't" : "aren't"} counted above.
        </Notice>
      )}

      <Card
        title="By Month"
        titleId="spending-by-month"
        sub={`Counted spend in each of the last ${PERSONAL_SPEND_MONTHS} months.`}
      >
        {maxMonth === 0 ? (
          <p className="font-body text-base text-charcoal">
            Your counted receipts are all older than {PERSONAL_SPEND_MONTHS} months, so there&rsquo;s
            nothing to chart in this window. The totals above still include them.
          </p>
        ) : (
          <>
            <table className="w-full border-collapse" data-testid="spending-months">
              <caption className="sr-only">
                Counted spend by month for the last {PERSONAL_SPEND_MONTHS} months
              </caption>
              <thead className="sr-only">
                <tr>
                  <th scope="col">Month</th>
                  <th scope="col">Amount</th>
                </tr>
              </thead>
              <tbody>
                {months.map((m) => (
                  <tr key={m.key}>
                    <th
                      scope="row"
                      className="w-[1%] whitespace-nowrap py-2 pr-3 text-left align-middle font-subhead text-sm font-normal text-charcoal"
                    >
                      {m.label}
                    </th>
                    <td className="py-2 align-middle">
                      <div className="flex items-center gap-3">
                        <div className="min-w-0 flex-1">
                          <ShareBar pct={(m.amountCents / maxMonth) * 100} />
                        </div>
                        <span className="w-[5.5rem] shrink-0 text-right font-subhead text-sm text-ink tabular-nums">
                          {formatDollarsExact(m.amountCents)}
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {busiestMonth && (
              <p className="mt-4 border-t border-[#E7E6EB] pt-4 font-body text-base text-charcoal">
                Your biggest month was {busiestMonth.label} at{' '}
                {formatDollarsExact(busiestMonth.amountCents)}.
              </p>
            )}
          </>
        )}
      </Card>

      <Card title="By Category" titleId="spending-by-category">
        <ul className="flex flex-col gap-4" data-testid="spending-categories">
          {categories.map((c) => {
            const share =
              totals.approvedAmountCents > 0
                ? Math.round((c.amountCents / totals.approvedAmountCents) * 100)
                : 0
            return (
              <li key={c.key} className="flex flex-col gap-2">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <p className="min-w-0 break-words font-subhead text-base font-semibold text-ink">
                    {c.name}
                  </p>
                  <p className="whitespace-nowrap font-subhead text-base text-ink tabular-nums">
                    {formatDollarsExact(c.amountCents)}
                    <span className="text-charcoal"> · {share}%</span>
                  </p>
                </div>
                <ShareBar pct={share} />
                <p className="font-subhead text-sm text-charcoal">
                  {plural(c.receiptCount, 'receipt', 'receipts')}
                </p>
              </li>
            )
          })}
        </ul>
        <p className="mt-5 border-t border-[#E7E6EB] pt-4 font-body text-base text-charcoal">
          Receipts you entered by business name, without picking a listing on The BLACQList, are
          grouped under &ldquo;Not matched to a business.&rdquo; They still count toward your
          total.
        </p>
      </Card>

      <Link
        href="/account/community-spend"
        className={`flex min-h-11 items-center gap-4 rounded-2xl border border-[#E7E6EB] bg-white p-5 transition-colors hover:border-[#85838A] ${FOCUS_RING}`}
      >
        <span className="min-w-0 flex-1">
          <span className="block font-subhead text-base font-semibold text-ink">See The Collective</span>
          <span className="block font-body text-base text-charcoal">
            How spending on The BLACQList adds up across everyone.
          </span>
        </span>
        <ArrowRight className="size-5 shrink-0 text-ink" aria-hidden="true" />
      </Link>

      {privateNote}
    </div>
  )
}
