import Link from 'next/link'

import { AdminEmpty, AdminPager, AdminTable, AdminTabs } from '@/components/admin/AdminKit'
import { ROW_ACTION } from '@/components/admin/refresh/buttons'
import { PER_PAGE, shortDate, TO_REVIEW } from '@/components/admin/refresh/ClaimsNew'
import { OPEN_KEYS, QueueBar, QueueList } from '@/components/admin/refresh/QueueList'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { statusWord } from '@/components/signed-in/kit/StatusPill'
import { Tag } from '@/components/signed-in/kit/Tag'
import { waitingTag, waitingWords } from '@/lib/admin/queueFacts'
import { countReviewsAndUpdates, reviewQueuePage } from '@/lib/admin/reviewQueue'
import { tabCounts } from '@/lib/admin/tabCounts'
import { resolveUserLabels, UNKNOWN_USER_LABEL } from '@/lib/admin/userLabel'
import { createServiceClient } from '@/lib/supabase/server'

const TABS = ['intake', 'published', 'rejected', 'removed'] as const
/** "intake" is Pending everywhere an admin reads it. */
export const reviewWord = (s: string) => (s === 'intake' ? 'Pending' : statusWord(s))

/** Ticket 428: the reviews queue, the same table as Claims. Updates (478) wait in it too. */
export async function ReviewsNew(props: { status: string; page: number }) {
  const status = TABS.find((t) => t === props.status) ?? 'intake'
  const page = props.page || 1
  const db = createServiceClient()
  const waiting = status === 'intake'
  const from = (page - 1) * PER_PAGE
  const [{ rows: items, total }, counts] = await Promise.all([
    reviewQueuePage(db, status, from, PER_PAGE),
    tabCounts(TABS, (s) => countReviewsAndUpdates(db, s)),
  ])
  const labels = await resolveUserLabels(
    db,
    items.map((r) => r.by)
  )
  const word = reviewWord(status)
  const rows = items.map((r) => ({
    ...r,
    by: r.by ? (labels[r.by] ?? UNKNOWN_USER_LABEL) : 'Anonymous',
  }))

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={TO_REVIEW}
        title="Reviews"
        sub="Reviews and updates members wrote. Publish the ones that follow the Community Guidelines."
      />
      <QueueBar
        hints={OPEN_KEYS}
        tabs={
          <AdminTabs
            label="Review Status"
            current={`/admin/reviews?status=${status}`}
            tabs={TABS.map((s) => ({
              label: reviewWord(s),
              href: `/admin/reviews?status=${s}`,
              count: counts[s],
            }))}
          />
        }
      />
      <QueueList>
        {rows.length === 0 ? (
          <AdminEmpty
            title={waiting ? 'No Reviews Waiting' : `No ${word} Reviews`}
            body={waiting ? 'New reviews and updates show here, oldest first, before they go live.' : undefined}
          />
        ) : (
          <AdminTable
            caption={`${word} Reviews, ${waiting ? 'Oldest' : 'Newest'} First`}
            rows={rows}
            rowKey={(r) => r.id}
            columns={[
              { key: 'place', head: 'Place', rowHeader: true, cell: (r) => r.place },
              { key: 'by', head: 'Written By', cell: (r) => r.by },
              {
                key: 'rating',
                head: 'Stars',
                cell: (r) => <span className="whitespace-nowrap">{r.rating} of 5</span>,
              },
              {
                key: 'words',
                head: 'Review',
                cell: (r) => (
                  <span className="grid max-w-[36ch] justify-items-start gap-1">
                    {r.isUpdate && <Tag>Update</Tag>}
                    <span className="line-clamp-2">{r.words}</span>
                  </span>
                ),
              },
              waiting
                ? {
                    key: 'waiting',
                    head: 'Waiting',
                    cell: (r) => waitingWords(r.sent),
                    cardTag: (r) => <Tag>{waitingTag(r.sent)}</Tag>,
                  }
                : { key: 'decided', head: 'Decided', cell: (r) => shortDate(r.decided) },
            ]}
            action={{
              head: 'Action',
              cell: (r) => (
                <Link
                  href={r.href}
                  aria-label={`Open ${r.place} ${r.isUpdate ? 'Update' : 'Review'} by ${r.by}`}
                  className={ROW_ACTION}
                >
                  Open
                </Link>
              ),
            }}
            footer={
              <AdminPager
                page={page}
                pages={Math.ceil(total / PER_PAGE)}
                total={total}
                href={(n) => `/admin/reviews?status=${status}&page=${n}`}
              />
            }
          />
        )}
      </QueueList>
    </div>
  )
}
