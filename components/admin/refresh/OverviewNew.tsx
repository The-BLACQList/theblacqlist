import Link from 'next/link'

import { FOCUS_RING } from '@/components/account/refresh/look'
import { AdminStatusBadge } from '@/components/admin/AdminStatusBadge'
import { WaitingCard, waitingLine } from '@/components/admin/refresh/WaitingCard'
import { Card } from '@/components/signed-in/kit/Card'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { agoWords } from '@/lib/admin/ago'
import type { PendingCounts } from '@/lib/admin/pendingCounts'
import type { RecentDecision } from '@/lib/admin/recentDecisions'

const SECONDARY = `inline-flex min-h-11 items-center rounded-full border border-[#85838A] bg-white px-5 font-subhead text-base font-semibold text-ink hover:bg-[#F4F4F7] ${FOCUS_RING}`

/** Ticket 427: the C Ops Calm overview. Drawn only with the new look on. */
export function OverviewNew({
  counts,
  decisions,
}: {
  counts: PendingCounts
  decisions: RecentDecision[]
}) {
  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Admin" title="Admin Overview" sub={waitingLine(counts)} />
      <WaitingCard counts={counts} />
      <div className="grid items-stretch gap-4 lg:grid-cols-2">
        <Card title="Recent Queue Activity" titleId="activity-heading">
          {decisions.length === 0 ? (
            <p className="font-body text-base text-charcoal">No decisions yet.</p>
          ) : (
            <ul className="m-0 -mb-3 list-none divide-y divide-[#E7E6EB] p-0">
              {decisions.map((d) => (
                <li key={`${d.href}-${d.id}`} className="flex items-start gap-3 py-3">
                  <span className="w-[104px] shrink-0 pt-2">
                    <AdminStatusBadge status={d.status} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <Link
                      href={d.href}
                      className={`inline-flex min-h-11 max-w-full items-center rounded-lg font-subhead text-base font-semibold text-ink underline-offset-4 [overflow-wrap:anywhere] hover:underline ${FOCUS_RING}`}
                    >
                      {d.title}
                    </Link>
                    {d.reason && (
                      <p className="line-clamp-2 font-subhead text-sm text-charcoal [overflow-wrap:anywhere]">
                        Reason: {d.reason}
                      </p>
                    )}
                    <p className="font-subhead text-sm text-charcoal">
                      {d.by} · {agoWords(d.at)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Quick Actions" titleId="quick-heading">
          <div className="flex flex-wrap gap-3">
            <Link href="/admin/testers#links-heading" className={SECONDARY}>
              Make a Link
            </Link>
            <Link href="/admin/email-preview" className={SECONDARY}>
              Email Preview
            </Link>
          </div>
          <p className="mt-4 font-body text-base text-charcoal">
            Make a Link creates a tester sign-in link. Email Preview shows the emails The BLACQList
            sends.
          </p>
        </Card>
      </div>
    </div>
  )
}
