import type { Metadata } from 'next'
import Link from 'next/link'

import { requireAdmin } from '@/lib/admin/guard'
import { createServiceClient } from '@/lib/supabase/server'
import { marketplaceOverview } from '@/lib/admin/marketplaceOverview'
import { reviewQueueCounts } from '@/lib/marketplace/reviewQueue'
import { AdminEmpty, AdminTable } from '@/components/admin/AdminKit'
import { AdminStatusBadge } from '@/components/admin/AdminStatusBadge'
import { CELL, PANEL } from '@/components/admin/adminClasses'
import { MarketplaceRows } from '@/components/admin/marketplace/MarketplaceRows'
import { MK_SECTION } from '@/components/admin/marketplace/look'
import { Disclosure } from '@/components/signed-in/kit/Disclosure'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'

export const metadata: Metadata = { title: 'Marketplace' }

type ListingRef = { name: string; slug: string } | null

const VIEW_LINK =
  'font-subhead text-amber inline-flex min-h-11 min-w-11 items-center md:justify-end text-sm font-semibold underline-offset-4 hover:text-amber hover:underline'

function ListingLink({ listing }: { listing: ListingRef }) {
  if (!listing) return null
  return (
    <Link
      href={`/vendors/${listing.slug}`}
      className="hover:text-charcoal inline-flex min-h-11 items-center font-subhead text-sm text-charcoal underline underline-offset-4"
      target="_blank"
    >
      {listing.name}
    </Link>
  )
}

interface RecentRow {
  id: string
  name: string
  status: string
  global_slug: string | null
  listings: ListingRef
}

/** How many of the newest rows show before the rest fold away. */
const FIRST = 5

/** The newest products or services: 5, and the rest in a fold. */
function RecentRows({
  noun,
  seller,
  base,
  rows,
}: {
  noun: 'Product' | 'Service'
  seller: string
  base: string
  rows: RecentRow[]
}) {
  const id = `${noun.toLowerCase()}s-heading`
  const table = (list: RecentRow[], caption: string) => (
    <AdminTable
      caption={caption}
      showCaption={false}
      rows={list}
      rowKey={(r) => r.id}
      columns={[
        {
          key: 'name',
          head: noun,
          rowHeader: true,
          cell: (r) => <p className={CELL.name}>{r.name}</p>,
        },
        {
          key: 'listing',
          head: seller,
          cell: (r) => <ListingLink listing={r.listings} />,
        },
        {
          key: 'status',
          head: 'Status',
          cell: (r) => <AdminStatusBadge status={r.status} />,
        },
        {
          key: 'view',
          head: 'Public Page',
          align: 'right',
          cell: (r) =>
            r.status === 'active' &&
            r.global_slug && (
              <Link
                href={`${base}/${r.global_slug}`}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`View ${r.name}`}
                className={VIEW_LINK}
              >
                View
              </Link>
            ),
        },
      ]}
    />
  )
  const more = rows.slice(FIRST)
  return (
    <section aria-labelledby={id}>
      <div className="flex items-center justify-between mb-3 flex-wrap gap-x-6 gap-y-1">
        <h2 id={id} className={MK_SECTION}>
          {`Recent ${noun}s`}
        </h2>
        <Link href={base} target="_blank" rel="noopener noreferrer" className={VIEW_LINK}>
          {`Open the Public ${noun}s Page`}
        </Link>
      </div>
      {rows.length === 0 ? (
        <AdminEmpty
          heading="h3"
          compact
          title={`No ${noun}s Yet`}
          body={`New ${noun.toLowerCase()}s show here.`}
        />
      ) : (
        table(rows.slice(0, FIRST), `Recent ${noun}s`)
      )}
      {more.length > 0 && (
        <div className="mt-3">
          <Disclosure label={`Show ${more.length} More`} item={`Recent ${noun}s`}>
            {table(more, `More Recent ${noun}s`)}
          </Disclosure>
        </div>
      )}
    </section>
  )
}

export default async function AdminMarketplacePage() {
  await requireAdmin()
  const serviceClient = createServiceClient()

  const [{ data: products }, { data: services }, reviewCounts, overview] = await Promise.all([
    serviceClient
      .from('marketplace_products')
      .select('id, name, status, global_slug, listing_id, created_at, listings(name, slug)')
      .order('created_at', { ascending: false })
      .limit(20),
    serviceClient
      .from('marketplace_services')
      .select('id, name, status, global_slug, listing_id, created_at, listings(name, slug)')
      .order('created_at', { ascending: false })
      .limit(20),
    // Ticket 223: the Shop's review queue.
    reviewQueueCounts(serviceClient),
    marketplaceOverview(serviceClient),
  ])

  return (
    <div className="space-y-8 max-w-5xl">
      <PageHeader
        title="Marketplace"
        sub="Decide what goes in the Shop, help with orders, and look after brands and stores."
      />

      {/* What each Shop page is for, with its count (tickets 223, 432) */}
      <MarketplaceRows overview={overview} review={reviewCounts} />

      {/* Stats */}
      <div>
        <h2 className={`${MK_SECTION} mb-3`}>In the Shop</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: 'Active Products', count: overview.products.active },
            { label: 'Draft Products', count: overview.products.draft },
            { label: 'Active Services', count: overview.services.active },
            { label: 'Draft Services', count: overview.services.draft },
          ].map(({ label, count }) => (
            <div key={label} className={`${PANEL} p-5`}>
              <p className="font-subhead mb-1 text-sm normal-case tracking-normal text-charcoal">
                {label}
              </p>
              <p className="font-headline text-4xl font-medium tabular-nums text-ink">
                {count === null ? '—' : count.toLocaleString()}
              </p>
            </div>
          ))}
        </div>
      </div>

      <RecentRows
        noun="Product"
        seller="Vendor"
        base="/marketplace/products"
        rows={(products ?? []) as unknown as RecentRow[]}
      />
      <RecentRows
        noun="Service"
        seller="Provider"
        base="/marketplace/services"
        rows={(services ?? []) as unknown as RecentRow[]}
      />
    </div>
  )
}
