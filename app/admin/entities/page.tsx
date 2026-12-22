import type { Metadata } from 'next'

import { AdminStatusBadge } from '@/components/admin/AdminStatusBadge'
import { ENTITY_TYPE_LABEL, LOCATION_TYPE_LABEL } from '@/components/discovery/facetConstants'
import {
  adminEntitiesHref,
  isSearchableAdminQuery,
  parseAdminEntityParams,
  type AdminEntityRawParams,
} from '@/lib/admin/entitySearch'
import { requireAdmin } from '@/lib/admin/guard'
import { escapeLikePattern } from '@/lib/db/like'
import { createServiceClient } from '@/lib/supabase/server'

import { EntityQueueControls } from './_components/EntityQueueControls'
import { AdminEmpty, AdminPager, AdminTable, AdminTabs } from '@/components/admin/AdminKit'
import { CELL } from '@/components/admin/adminClasses'
import {
  QueueRows,
  QueueTabs,
  queueCounts,
  queueEyebrow,
  ReviewLink,
} from '@/components/admin/refresh/QueueShell'
import { OPEN_KEYS } from '@/components/admin/refresh/QueueList'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'

export const metadata: Metadata = { title: 'Entities' }

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

interface PageProps {
  searchParams: Promise<AdminEntityRawParams>
}

const STATUS_TABS = [
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'published', label: 'Published' },
  { value: 'rejected', label: 'Rejected' },
  // Ticket 155: jobs past their closing date. Off the board, page still up.
  { value: 'closed', label: 'Closed' },
]

const PAGE_SIZE = 25

export default async function AdminEntitiesPage({ searchParams }: PageProps) {
  await requireAdmin()

  const params = parseAdminEntityParams(await searchParams)
  const { status, q, page: pageNum, entityType, locationType } = params
  const offset = (pageNum - 1) * PAGE_SIZE

  const serviceClient = createServiceClient()

  let query = serviceClient
    .from('listings')
    .select(
      'id, name, entity_type, location_type, status, trust_tier, created_at, tagline, admin_notes, categories(name)',
      { count: 'exact' }
    )
    // Was missing entirely: soft-deleted listings sat in the queue and inflated
    // every count on the page.
    .is('deleted_at', null)

  if (status !== 'all') query = query.eq('status', status)
  if (entityType) query = query.eq('entity_type', entityType)
  if (locationType) query = query.eq('location_type', locationType)

  if (isSearchableAdminQuery(q)) {
    // Server-side, not a filter over the visible 25 — the whole point is to find
    // a listing that is on page 7. At 257 published listings an ilike seq scan is
    // sub-millisecond, so no trigram index (that would be a migration for a
    // problem that does not exist).
    //
    // ⚠ Two escapes, both required. `sanitizeAdminQuery` has already removed the
    // `,()"` that would corrupt this comma-delimited .or() expression;
    // `escapeLikePattern` neutralises the `%` and `_` wildcards.
    const esc = escapeLikePattern(q)
    query = query.or(`name.ilike.%${esc}%,tagline.ilike.%${esc}%`)
  }

  const { data: listings, count } = await query
    .order('created_at', { ascending: true })
    .range(offset, offset + PAGE_SIZE - 1)

  // The same search and facets as the list, so each tab says what it will show.
  const counts = await queueCounts(
    STATUS_TABS.map((t) => t.value),
    (s) => {
      let tab = serviceClient
        .from('listings')
        .select('id', { count: 'exact', head: true })
        .is('deleted_at', null)
      if (s !== 'all') tab = tab.eq('status', s as Exclude<typeof params.status, 'all'>)
      if (entityType) tab = tab.eq('entity_type', entityType)
      if (locationType) tab = tab.eq('location_type', locationType)
      if (isSearchableAdminQuery(q)) {
        const esc = escapeLikePattern(q)
        tab = tab.or(`name.ilike.%${esc}%,tagline.ilike.%${esc}%`)
      }
      return tab
    }
  )

  const total = count ?? 0
  const totalPages = Math.ceil(total / PAGE_SIZE)
  const searching = isSearchableAdminQuery(q)

  const statusLabel = STATUS_TABS.find((t) => t.value === status)?.label ?? ''
  const listingRows = (listings ?? []).map((listing) => {
    const category = listing.categories as { name: string } | null
    return { listing, category }
  })
  const emptyLine = searching
    ? `No listings match “${q}”${status === 'all' ? '' : ` in ${status}`}.`
    : `No ${status === 'all' ? '' : `${status} `}entities found.`

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={queueEyebrow()}
        title="Entities"
        sub="Review and moderate submitted business listings."
      />

      {/* Status tabs. `All` exposes draft / unpublished / flagged / archived,
          which had no route into this page at all before. */}
      <QueueTabs hints={OPEN_KEYS}>
        <AdminTabs
          label="Entity Status"
          current={adminEntitiesHref(params, { status, page: 1 })}
          tabs={STATUS_TABS.map(({ value, label }) => ({
            label,
            // Every href goes through the builder so `q` and the facets survive
            // a tab click. This is the thing that silently regresses.
            href: adminEntitiesHref(params, { status: value as typeof params.status, page: 1 }),
            count: counts[value],
          }))}
        />
      </QueueTabs>

      <EntityQueueControls
        query={q}
        entityType={entityType ?? ''}
        locationType={locationType ?? ''}
        status={status}
      />

      <p
        aria-live="polite"
        className="font-body text-xs text-charcoal-soft look-new:font-subhead look-new:text-sm look-new:text-charcoal"
      >
        {total} {total === 1 ? 'listing' : 'listings'}
        {searching ? ` matching “${q}”` : ''}
      </p>

      {/* Table */}
      <QueueRows>
        {!listings || listings.length === 0 ? (
          <AdminEmpty
            title={
              searching ? 'No Matches' : `No ${status === 'all' ? '' : `${statusLabel} `}Entities`
            }
            plain={emptyLine}
            body={searching ? emptyLine : undefined}
          />
        ) : (
          <AdminTable
            caption={`${statusLabel} Entities`}
            rows={listingRows}
            rowKey={({ listing }) => listing.id}
            columns={[
              {
                key: 'business',
                head: 'Business Name',
                rowHeader: true,
                cell: ({ listing }) => (
                  <>
                    <p className={CELL.name}>{listing.name}</p>
                    {listing.tagline && (
                      <p className="font-body text-xs text-charcoal-soft line-clamp-1 mt-0.5 look-new:font-subhead look-new:text-sm look-new:font-normal look-new:text-charcoal">
                        {listing.tagline}
                      </p>
                    )}
                    {/* Set by createListing when step 0's site import was used (ticket 127). */}
                    {listing.admin_notes?.startsWith('Imported from ') && (
                      <p className={CELL.sub}>{listing.admin_notes}</p>
                    )}
                  </>
                ),
              },
              {
                key: 'type',
                head: 'Type',
                hideBelow: 'md',
                cell: ({ listing }) => (
                  <>
                    <span className={CELL.text}>
                      {ENTITY_TYPE_LABEL[listing.entity_type] ??
                        listing.entity_type.replace(/_/g, ' ')}
                    </span>
                    {/* The review surface the location_type correction pass
                            depends on — it has to be visible to be corrected. */}
                    <span className="block font-body text-xs text-charcoal-soft/70 mt-0.5 look-new:font-subhead look-new:text-sm look-new:text-charcoal">
                      {listing.location_type
                        ? (LOCATION_TYPE_LABEL[listing.location_type] ?? listing.location_type)
                        : 'No location type'}
                    </span>
                  </>
                ),
              },
              {
                key: 'category',
                head: 'Category',
                hideBelow: 'lg',
                cell: ({ category }) => <span className={CELL.text}>{category?.name ?? '—'}</span>,
              },
              {
                key: 'status',
                head: 'Status',
                cell: ({ listing }) => <AdminStatusBadge status={listing.status} />,
              },
              {
                key: 'submitted',
                head: 'Submitted',
                hideBelow: 'md',
                cell: ({ listing }) => (
                  <span className={CELL.text}>{formatDate(listing.created_at)}</span>
                ),
              },
            ]}
            action={{
              head: 'Review',
              cell: ({ listing }) => (
                <ReviewLink href={`/admin/entities/${listing.id}`} item={listing.name} />
              ),
            }}
            footer={
              <AdminPager
                page={pageNum}
                pages={totalPages}
                total={total}
                href={(n) => adminEntitiesHref(params, { page: n })}
              />
            }
          />
        )}
      </QueueRows>
    </div>
  )
}
