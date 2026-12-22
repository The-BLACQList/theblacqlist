import Link from 'next/link'

import type { PendingCounts } from '@/lib/admin/pendingCounts'
import { EmptyState } from '@/components/signed-in/kit/EmptyState'

/** One link per queue, in the rail's words (U10, U11). */
export const WAITING: { key: keyof PendingCounts; label: string; href: string }[] = [
  { key: 'entities', label: 'Pending Entities', href: '/admin/entities?status=pending' },
  { key: 'claims', label: 'Claims to Review', href: '/admin/claims' },
  { key: 'verifications', label: 'Verifications to Review', href: '/admin/verification' },
  { key: 'reports', label: 'Reports to Review', href: '/admin/reports' },
  { key: 'receipts', label: 'Receipts Pending', href: '/admin/receipts' },
  { key: 'reviews', label: 'Reviews to Approve', href: '/admin/reviews' },
  { key: 'feedback', label: 'New Feedback', href: '/admin/feedback' },
  { key: 'categoryRequests', label: 'Category Requests', href: '/admin/category-requests' },
  { key: 'reflections', label: 'New Tester Notes', href: '/admin/testers' },
]

/** "18 items are waiting for review across 7 queues." */
export function waitingLine(counts: PendingCounts): string {
  const open = WAITING.filter((w) => counts[w.key] > 0)
  const total = open.reduce((n, w) => n + counts[w.key], 0)
  if (total === 0) return 'Nothing is waiting for review.'
  return `${total.toLocaleString('en-US')} ${total === 1 ? 'item is' : 'items are'} waiting for review across ${open.length} ${open.length === 1 ? 'queue' : 'queues'}.`
}

const ON_DARK =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white focus-visible:ring-2 focus-visible:ring-[#08080A]'

/**
 * Ticket 427, Q6 and rule 8: the overview's one dark block. Gold numerals only
 * in here (rule 7). At zero it is the white empty card.
 */
export function WaitingCard({ counts }: { counts: PendingCounts }) {
  if (WAITING.every((w) => counts[w.key] <= 0)) {
    return (
      <EmptyState
        title="Nothing Is Waiting"
        body="New claims, receipts and reports show here the moment they arrive, with a gold count in the menu."
        compact
      />
    )
  }
  const { entities } = counts
  return (
    <section
      aria-labelledby="waiting-heading"
      className="rounded-2xl bg-[#08080A] p-4 text-white md:p-6"
      data-kit="waiting-card"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2
          id="waiting-heading"
          className="font-subhead text-[13px] font-semibold uppercase leading-[1.3] tracking-[0.08em] text-[#D6D5DA]"
        >
          Waiting for You
        </h2>
        <p className="font-subhead text-sm text-[#B8B7BD]">Updated just now</p>
      </div>
      <ul className="m-0 mt-3 grid list-none grid-cols-2 gap-x-3 gap-y-1 p-0 md:grid-cols-3 md:gap-x-6 md:gap-y-2">
        {WAITING.map(({ key, label, href }) => {
          const n = counts[key]
          return (
            <li key={key} className="min-w-0">
              <Link
                href={href}
                className={`group -mx-1 flex min-h-11 flex-col gap-1 rounded-xl px-1 py-2 ${ON_DARK}`}
              >
                <p
                  className={`font-subhead text-sm underline-offset-4 group-hover:underline ${n > 0 ? 'text-white' : 'text-[#B8B7BD]'}`}
                >
                  {label}
                </p>
                <p
                  className={`font-headline text-[30px] font-medium leading-[1.05] tabular-nums md:text-[36px] ${n > 0 ? 'text-[#C4A065]' : 'text-[#B8B7BD]'}`}
                >
                  {n.toLocaleString('en-US')}
                </p>
              </Link>
            </li>
          )
        })}
      </ul>
      {entities > 0 && (
        <div
          data-testid="admin-pending-alert"
          className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3"
        >
          <Link
            href="/admin/entities?status=pending"
            className={`inline-flex min-h-11 items-center rounded-full bg-white px-5 font-subhead text-base font-semibold text-ink hover:bg-[#ECEBEF] ${ON_DARK}`}
          >
            Review Submissions
          </Link>
          <p className="font-subhead text-sm text-[#D6D5DA]">
            {entities.toLocaleString('en-US')} {entities === 1 ? 'page is' : 'pages are'} waiting
            for review.
          </p>
        </div>
      )}
    </section>
  )
}
