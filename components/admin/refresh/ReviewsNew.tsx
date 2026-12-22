import Link from 'next/link'

import { AdminEmpty, AdminPager, AdminTable, AdminTabs } from '@/components/admin/AdminKit'
import { ROW_ACTION } from '@/components/admin/refresh/buttons'
import { PER_PAGE, shortDate, TO_REVIEW } from '@/components/admin/refresh/ClaimsNew'
import { OPEN_KEYS, QueueBar, QueueList } from '@/components/admin/refresh/QueueList'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { statusWord } from '@/components/signed-in/kit/StatusPill'
import { Tag } from '@/components/signed-in/kit/Tag'
import { waitingTag, waitingWords } from '@/lib/admin/queueFacts'
import { tabCounts } from '@/lib/admin/tabCounts'
import { resolveUserLabels, UNKNOWN_USER_LABEL } from '@/lib/admin/userLabel'
import { createServiceClient } from '@/lib/supabase/server'

const TABS = ['intake', 'published', 'rejected', 'removed'] as const
/** "intake" is Pending everywhere an admin reads it. */
export const reviewWord = (s: string) => (s === 'intake' ? 'Pending' : statusWord(s))

/** Ticket 428: the reviews queue, the same table as Claims. */
export async function ReviewsNew(props: { status: string; page: number }) {
  const status = TABS.find((t) => t === props.status) ?? 'intake'
  const page = props.page || 1
  const db = createServiceClient()
  const waiting = status === 'intake'
  const from = (page - 1) * PER_PAGE
  const [{ data: reviews, count }, counts] = await Promise.all([
    db
      .from('reviews')
      .select(
        'id, rating, title, body, created_at, reviewed_at, reviewer_user_id, listings(name)',
        { count: 'exact' }
      )
      .eq('status', status)
      .order(waiting ? 'created_at' : 'reviewed_at', { ascending: waiting, nullsFirst: false })
      .range(from, from + PER_PAGE - 1),
    tabCounts(TABS, (s) =>
      db.from('reviews').select('id', { count: 'exact', head: true }).eq('status', s)
    ),
  ])
  const labels = await resolveUserLabels(
    db,
    (reviews ?? []).map((r) => r.reviewer_user_id)
  )
  const word = reviewWord(status)
  const rows = (reviews ?? []).map((r) => ({
    id: r.id,
    place: (r.listings as { name: string } | null)?.name ?? 'Unknown Place',
    by: r.reviewer_user_id ? (labels[r.reviewer_user_id] ?? UNKNOWN_USER_LABEL) : 'Anonymous',
    rating: r.rating,
    words: r.title || r.body || 'Stars only',
    sent: r.created_at,
    decided: r.reviewed_at,
  }))

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={TO_REVIEW}
        title="Reviews"
        sub="Reviews members wrote. Publish the ones that follow the Community Guidelines."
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
            plain=""
            body={waiting ? 'New reviews show here, oldest first, before they go live.' : undefined}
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
                cell: (r) => <span className="line-clamp-2 max-w-[36ch]">{r.words}</span>,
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
                  href={`/admin/reviews/${r.id}`}
                  aria-label={`Open ${r.place} Review by ${r.by}`}
                  className={ROW_ACTION}
                >
                  Open
                </Link>
              ),
            }}
            footer={
              <AdminPager
                page={page}
                pages={Math.ceil((count ?? 0) / PER_PAGE)}
                total={count}
                href={(n) => `/admin/reviews?status=${status}&page=${n}`}
              />
            }
          />
        )}
      </QueueList>
    </div>
  )
}
