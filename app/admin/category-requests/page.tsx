import Link from 'next/link'
import type { Metadata } from 'next'

import { requireAdmin } from '@/lib/admin/guard'
import { createServiceClient } from '@/lib/supabase/server'
import { AdminEmpty, AdminPager, AdminReviewCard, AdminTabs } from '@/components/admin/AdminKit'
import { AdminStatusBadge } from '@/components/admin/AdminStatusBadge'
import {
  QueueRows,
  QueueTabs,
  queueCounts,
  queueEyebrow,
} from '@/components/admin/refresh/QueueShell'
import { MOVE_KEYS } from '@/components/admin/refresh/QueueList'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import {
  CategoryRequestActions,
  type CategoryOption,
} from '@/components/admin/CategoryRequestActions'

export const metadata: Metadata = { title: 'Category Requests' }

// Where "suggest a new category" on /add-business lands (ticket 126). The page
// already sits in the closest group; the team adds the category, moves the page
// to one that fits, or declines. The owner is emailed either way. The sidebar
// pill counts `pending`.

type RequestStatus = 'pending' | 'approved' | 'declined'

const STATUS_TABS: { value: RequestStatus; label: string }[] = [
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'declined', label: 'Declined' },
]

function isStatus(value: string): value is RequestStatus {
  return value === 'pending' || value === 'approved' || value === 'declined'
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

interface PageProps {
  searchParams: Promise<{ status?: string; page?: string }>
}

export default async function AdminCategoryRequestsPage({ searchParams }: PageProps) {
  await requireAdmin()
  const { status: rawStatus = 'pending', page = '1' } = await searchParams
  const status: RequestStatus = isStatus(rawStatus) ? rawStatus : 'pending'

  const pageNum = Math.max(1, parseInt(page) || 1)
  const limit = 25
  const offset = (pageNum - 1) * limit

  const serviceClient = createServiceClient()

  const [{ data: requests, count }, { data: categoryRows }] = await Promise.all([
    serviceClient
      .from('category_requests')
      .select(
        'id, listing_id, owner_words, proposed_name, parent_category_id, status, created_category_id, reviewed_at, created_at',
        { count: 'exact' }
      )
      .eq('status', status)
      .order('created_at', { ascending: status === 'pending' })
      .range(offset, offset + limit - 1),
    serviceClient
      .from('categories')
      .select('id, name, parent_id')
      .eq('is_active', true)
      .order('name', { ascending: true }),
  ])

  const counts = await queueCounts(
    STATUS_TABS.map((t) => t.value),
    (s) =>
      serviceClient
        .from('category_requests')
        .select('id', { count: 'exact', head: true })
        .eq('status', s)
  )

  const rows = requests ?? []
  const totalPages = Math.ceil((count ?? 0) / limit)

  const categories = categoryRows ?? []
  const categoryName = new Map(categories.map((c) => [c.id, c.name]))
  const options: CategoryOption[] = categories.map((c) => ({
    id: c.id,
    name: c.name,
    groupId: c.parent_id,
  }))

  const listingIds = [...new Set(rows.map((r) => r.listing_id))]
  const { data: listingRows } = listingIds.length
    ? await serviceClient
        .from('listings')
        .select('id, name, category_id, deleted_at')
        .in('id', listingIds)
    : { data: [] }
  const listings = new Map((listingRows ?? []).map((l) => [l.id, l]))

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={queueEyebrow()}
        title="Category Requests"
        sub="New categories owners asked for when nothing fit. Oldest first. Every decision emails the owner."
      />

      <QueueTabs hints={MOVE_KEYS}>
        <AdminTabs
          label="Request Status"
          current={`/admin/category-requests?status=${status}`}
          tabs={STATUS_TABS.map(({ value, label }) => ({
            label,
            href: `/admin/category-requests?status=${value}`,
            count: counts[value],
          }))}
        />
      </QueueTabs>

      <QueueRows>
        {rows.length === 0 ? (
          <AdminEmpty
            title={`No ${STATUS_TABS.find((t) => t.value === status)?.label ?? ''} Requests`}
            plain={
              status === 'pending'
                ? 'No requests waiting. When an owner suggests a new category on Get Listed, it lands here.'
                : `No ${status} requests.`
            }
            body={
              status === 'pending'
                ? 'When an owner suggests a new category on Get Listed, it lands here.'
                : undefined
            }
          />
        ) : (
          <ul className="flex flex-col gap-3 look-new:m-0 look-new:list-none look-new:p-0">
            {rows.map((r) => {
              const listing = listings.get(r.listing_id)
              const currentId = listing?.category_id ?? null
              const current = currentId ? categoryName.get(currentId) : null
              const savedUnder = r.parent_category_id
                ? categoryName.get(r.parent_category_id)
                : null
              const endedIn = r.created_category_id ? categoryName.get(r.created_category_id) : null
              return (
                <AdminReviewCard
                  key={r.id}
                  title={
                    <p className="font-headline text-base text-brand-black look-new:text-[20px] look-new:font-medium look-new:leading-[1.25] look-new:text-ink">
                      {r.proposed_name}
                    </p>
                  }
                  pills={<AdminStatusBadge status={r.status} />}
                  actions={
                    status === 'pending' &&
                    listing &&
                    !listing.deleted_at && (
                      <CategoryRequestActions
                        requestId={r.id}
                        proposedName={r.proposed_name}
                        currentCategoryId={currentId}
                        categories={options}
                      />
                    )
                  }
                >
                  <p className="mt-2 max-w-xl whitespace-pre-wrap font-body text-sm text-charcoal look-new:text-base look-new:text-ink">
                    &ldquo;{r.owner_words}&rdquo;
                  </p>
                  <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 font-body text-xs look-new:items-baseline look-new:gap-y-2 look-new:font-subhead look-new:text-sm">
                    <dt className="text-charcoal-soft look-new:text-charcoal">Business</dt>
                    <dd className="min-w-0 text-brand-black">
                      {listing && !listing.deleted_at ? (
                        <Link
                          href={`/admin/entities/${listing.id}`}
                          className="underline decoration-amber-gold underline-offset-2 hover:text-amber look-new:inline-flex look-new:min-h-11 look-new:items-center look-new:font-semibold look-new:text-amber look-new:decoration-current look-new:underline-offset-4"
                        >
                          {listing.name}
                        </Link>
                      ) : (
                        'Deleted page'
                      )}
                    </dd>
                    <dt className="text-charcoal-soft look-new:text-charcoal">Saved under</dt>
                    <dd className="text-brand-black">{savedUnder ?? 'No category'}</dd>
                    {currentId !== r.parent_category_id && (
                      <>
                        <dt className="text-charcoal-soft look-new:text-charcoal">In now</dt>
                        <dd className="text-brand-black">{current ?? 'No category'}</dd>
                      </>
                    )}
                    {/* Decline moves the page too (ticket 314); older declines left it. */}
                    {(status === 'approved' || r.created_category_id) && (
                      <>
                        <dt className="text-charcoal-soft look-new:text-charcoal">Moved to</dt>
                        <dd className="text-brand-black">{endedIn ?? 'Category removed'}</dd>
                      </>
                    )}
                    <dt className="text-charcoal-soft look-new:text-charcoal">
                      {status === 'pending' ? 'Asked' : 'Reviewed'}
                    </dt>
                    <dd className="text-brand-black tabular-nums">
                      {formatDate(
                        status === 'pending' ? r.created_at : (r.reviewed_at ?? r.created_at)
                      )}
                    </dd>
                  </dl>
                </AdminReviewCard>
              )
            })}
          </ul>
        )}
      </QueueRows>

      <AdminPager
        page={pageNum}
        pages={totalPages}
        total={count}
        href={(page) => `/admin/category-requests?status=${status}&page=${page}`}
        plain="below"
      />
    </div>
  )
}
